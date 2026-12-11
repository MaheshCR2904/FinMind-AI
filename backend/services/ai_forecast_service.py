import statistics
from datetime import datetime, timezone

from database.mongodb import get_db
from services.ai_analyzer_service import _fmt_money, _round_num, build_financial_snapshot
from services.ai_provider import generate_structured_json, get_ai_provider_status

FORECAST_SYSTEM_PROMPT = (
    'You are FinMind AI, a quantitative financial forecasting assistant. '
    'Explain the provided statistical forecast clearly in 2-3 sentences. '
    'Explicitly separate historical facts from estimated predictions, never claim predictions are guaranteed, '
    'and highlight any projected budget overrun risk if present. '
    'Return valid JSON with key: "explanation" (string).'
)


def utc_now():
    return datetime.now(timezone.utc)


def _next_month(month_key):
    year, month = map(int, month_key.split('-'))
    if month == 12:
        return f'{year + 1:04d}-01'
    return f'{year:04d}-{month + 1:02d}'


def _weighted_forecast(values):
    """Compute weighted trend prediction and spread from chronological monthly totals."""
    n = len(values)
    if n == 0:
        return 0.0, 0.0, 0.0
    if n == 1:
        val = float(values[0])
        spread = max(val * 0.12, 200.0)
        return val, max(0.0, val - spread), val + spread

    weights = list(range(1, n + 1))
    w_sum = sum(weights)
    w_avg = sum(v * w for v, w in zip(values, weights)) / w_sum

    # Simple linear slope adjustment damped by 0.5 to avoid overreacting to single spikes
    x_mean = (n - 1) / 2.0
    y_mean = sum(values) / n
    denom = sum((i - x_mean) ** 2 for i in range(n)) or 1.0
    slope = sum((i - x_mean) * (values[i] - y_mean) for i in range(n)) / denom
    predicted = max(0.0, w_avg + slope * 0.5)

    stdev = statistics.stdev(values) if n >= 2 else predicted * 0.1
    band = max(predicted * 0.07, stdev * 0.75)
    return predicted, max(0.0, predicted - band), predicted + band


def generate_financial_forecast(user_id, target_month=None):
    """
    Produce statistical expense & savings forecasts from verified MongoDB history,
    distinguishing historical facts from estimated projections and persisting snapshot metadata.
    """
    snapshot = build_financial_snapshot(user_id, target_month=target_month)
    provider_status = get_ai_provider_status()
    currency = snapshot['currency']
    fmt = lambda v: _fmt_money(v, currency)

    history = [m for m in snapshot['monthly_history'] if m['expenses'] > 0 or m['income'] > 0]
    anchor_month = history[-1]['month'] if history else snapshot['month']
    forecast_month = _next_month(target_month or anchor_month)

    if not history:
        return {
            'has_data': False,
            'currency': currency,
            'forecast_month': forecast_month,
            'data_sufficiency': 'none',
            'historical_series': [],
            'predicted_next_month_expenses': 0,
            'prediction_range': {'low': 0, 'high': 0},
            'predicted_next_month_income': _round_num(snapshot['effective_income']),
            'estimated_next_month_savings': _round_num(snapshot['effective_income']),
            'monthly_budget': snapshot['monthly_budget'],
            'overrun_risk': False,
            'projected_overrun_amount': 0,
            'category_forecasts': [],
            'explanation': 'Log at least one month of expense transactions to generate statistical spending forecasts.',
            'disclaimer': 'Predictions are estimates based on historical transactions and are not guaranteed outcomes.',
            'ai_source': 'statistical_engine',
            'provider': provider_status,
        }

    exp_series = [float(m['expenses']) for m in history]
    inc_series = [float(m['income']) for m in history if m['income'] > 0]

    predicted_exp, low_exp, high_exp = _weighted_forecast(exp_series)
    predicted_inc = (
        sum(inc_series) / len(inc_series)
        if inc_series
        else float(snapshot['profile_monthly_income'] or 0)
    )
    estimated_savings = predicted_inc - predicted_exp

    monthly_budget = float(snapshot['monthly_budget'] or 0)
    overrun_risk = bool(monthly_budget > 0 and predicted_exp > monthly_budget)
    overrun_amt = max(0.0, predicted_exp - monthly_budget) if overrun_risk else 0.0

    # Category forecasts grounded in historical category observations
    all_cats = set()
    for m in history:
        all_cats.update(m.get('categories', {}).keys())

    latest_cats = history[-1].get('categories', {}) if history else {}
    category_forecasts = []
    for cat in sorted(all_cats):
        cat_vals = [float(m.get('categories', {}).get(cat, 0.0)) for m in history]
        c_pred, c_low, c_high = _weighted_forecast(cat_vals)
        curr_cat = float(latest_cats.get(cat, 0.0))
        shift_pct = round(((c_pred - curr_cat) / curr_cat) * 100, 1) if curr_cat > 0 else None
        category_forecasts.append({
            'category': cat,
            'latest_actual': _round_num(curr_cat),
            'predicted': _round_num(round(c_pred)),
            'range_low': _round_num(round(c_low)),
            'range_high': _round_num(round(c_high)),
            'expected_shift_pct': shift_pct,
        })
    category_forecasts.sort(key=lambda r: (-r['predicted'], -r['latest_actual']))

    historical_series = [
        {
            'month': m['month'],
            'actual_expenses': m['expenses'],
            'actual_income': m['income'],
            'is_forecast': False,
        }
        for m in history
    ]

    data_sufficiency = 'strong' if len(history) >= 3 else 'moderate' if len(history) == 2 else 'limited'
    top_cat = category_forecasts[0] if category_forecasts else None
    explanation = (
        f"Based on {len(history)} month(s) of verified transaction history ({history[0]['month']}"
        + (f" to {history[-1]['month']}" if len(history) > 1 else '')
        + f"), estimated {forecast_month} expenses are {fmt(round(predicted_exp))} "
        f"(estimated range: {fmt(round(low_exp))} – {fmt(round(high_exp))}). "
        + (f"{top_cat['category']} is projected as the largest category (~{fmt(top_cat['predicted'])}). " if top_cat else '')
        + (
            f"This projects a potential budget overrun of {fmt(round(overrun_amt))} above your {fmt(monthly_budget)} budget."
            if overrun_risk
            else f"Estimated potential savings stand at {fmt(round(estimated_savings))}."
        )
    )

    ai_source = 'statistical_engine'
    if provider_status['configured']:
        llm_json, _, _ = generate_structured_json(
            FORECAST_SYSTEM_PROMPT,
            {
                'currency': currency,
                'historical_months_count': len(history),
                'historical_series': historical_series,
                'forecast_month': forecast_month,
                'predicted_expenses': round(predicted_exp),
                'prediction_range': {'low': round(low_exp), 'high': round(high_exp)},
                'predicted_income': round(predicted_inc),
                'estimated_savings': round(estimated_savings),
                'monthly_budget': monthly_budget,
                'overrun_risk': overrun_risk,
                'projected_overrun_amount': round(overrun_amt),
                'top_categories': category_forecasts[:5],
            },
        )
        if llm_json and isinstance(llm_json.get('explanation'), str) and llm_json['explanation'].strip():
            explanation = llm_json['explanation'].strip()[:750]
            ai_source = 'llm'

    result = {
        'has_data': True,
        'currency': currency,
        'forecast_month': forecast_month,
        'data_sufficiency': data_sufficiency,
        'historical_series': historical_series,
        'predicted_next_month_expenses': _round_num(round(predicted_exp)),
        'prediction_range': {
            'low': _round_num(round(low_exp)),
            'high': _round_num(round(high_exp)),
        },
        'predicted_next_month_income': _round_num(round(predicted_inc)),
        'estimated_next_month_savings': _round_num(round(estimated_savings)),
        'monthly_budget': _round_num(monthly_budget),
        'overrun_risk': overrun_risk,
        'projected_overrun_amount': _round_num(round(overrun_amt)),
        'category_forecasts': category_forecasts,
        'explanation': explanation,
        'disclaimer': 'Historical values reflect recorded transactions; forecast figures are statistical estimates and not guaranteed outcomes.',
        'ai_source': ai_source,
        'provider': provider_status,
    }

    # Persist latest forecast snapshot in MongoDB forecasts collection
    db = get_db()
    now = utc_now()
    db.forecasts.update_one(
        {'user_id': user_id, 'forecast_month': forecast_month},
        {
            '$set': {
                'user_id': user_id,
                'forecast_month': forecast_month,
                'predicted_next_month_expenses': result['predicted_next_month_expenses'],
                'prediction_range': result['prediction_range'],
                'estimated_next_month_savings': result['estimated_next_month_savings'],
                'overrun_risk': overrun_risk,
                'data_sufficiency': data_sufficiency,
                'ai_source': ai_source,
                'updated_at': now,
            },
            '$setOnInsert': {'created_at': now},
        },
        upsert=True,
    )

    return result
