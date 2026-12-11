import calendar
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
import hashlib
import math
import re

from database.mongodb import get_db
from services.ai_analyzer_service import _fmt_money, _round_num, build_financial_snapshot
from services.ai_provider import generate_structured_json, get_ai_provider_status, strip_pii
from services.analytics_service import (
    _get_user_meta,
    fetch_filtered_transactions,
    get_analytics_overview,
    get_category_breakdown,
    validate_date_range,
)
from services.report_service import get_report_by_id


def utc_now():
    return datetime.now(timezone.utc)


def _safe_pct(diff, previous):
    if previous is None or previous <= 0:
        return None
    return round((diff / previous) * 100, 1)


# ---------------------------------------------------------------------------
# Module 3: Spending Pattern Intelligence
# ---------------------------------------------------------------------------

def analyze_spending_patterns(user_id, start_date=None, end_date=None, category=None):
    """Identify data-backed spending behavior patterns without fabricating insights."""
    txs = fetch_filtered_transactions(user_id, start_date=start_date, end_date=end_date, category=category)
    profile, _, currency = _get_user_meta(user_id)
    fmt = lambda v: _fmt_money(v, currency)

    expenses = [t for t in txs if t.get('type') == 'expense']
    if not expenses:
        return {
            'has_data': False,
            'currency': currency,
            'expense_count': 0,
            'highest_categories': [],
            'most_frequent_categories': [],
            'highest_spending_days': [],
            'weekday_vs_weekend': {'weekday_total': 0, 'weekend_total': 0, 'weekday_count': 0, 'weekend_count': 0, 'weekday_avg': 0, 'weekend_avg': 0},
            'day_of_week_breakdown': [],
            'observations': ['Insufficient expense data to detect spending patterns. Log transactions to unlock pattern intelligence.'],
        }

    cat_sum = defaultdict(float)
    cat_count = defaultdict(int)
    day_sum = defaultdict(float)
    dow_sum = defaultdict(float)
    dow_count = defaultdict(int)
    weekday_total = 0.0
    weekday_count = 0
    weekend_total = 0.0
    weekend_count = 0

    for t in expenses:
        amt = float(t.get('amount', 0) or 0)
        cat = t.get('category') or 'Other Expenses'
        d_str = str(t.get('date', ''))[:10]
        cat_sum[cat] += amt
        cat_count[cat] += 1
        if d_str:
            day_sum[d_str] += amt
            try:
                dt = datetime.strptime(d_str, '%Y-%m-%d').date()
                dow_name = dt.strftime('%a')
                dow_sum[dow_name] += amt
                dow_count[dow_name] += 1
                if dt.weekday() >= 5:
                    weekend_total += amt
                    weekend_count += 1
                else:
                    weekday_total += amt
                    weekday_count += 1
            except ValueError:
                pass

    total_exp = sum(cat_sum.values())
    highest_categories = [
        {
            'category': k,
            'amount': _round_num(v),
            'share_pct': round((v / total_exp) * 100, 1) if total_exp > 0 else 0.0,
        }
        for k, v in sorted(cat_sum.items(), key=lambda x: -x[1])[:5]
    ]
    most_frequent_categories = [
        {
            'category': k,
            'count': cnt,
            'amount': _round_num(cat_sum[k]),
        }
        for k, cnt in sorted(cat_count.items(), key=lambda x: (-x[1], -cat_sum[x[0]]))[:5]
    ]
    highest_spending_days = [
        {'date': d, 'amount': _round_num(v)}
        for d, v in sorted(day_sum.items(), key=lambda x: -x[1])[:5]
    ]

    ordered_days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
    day_of_week_breakdown = [
        {'day': d, 'amount': _round_num(dow_sum.get(d, 0.0)), 'count': dow_count.get(d, 0)}
        for d in ordered_days
    ]

    weekday_avg = round(weekday_total / weekday_count, 2) if weekday_count > 0 else 0.0
    weekend_avg = round(weekend_total / weekend_count, 2) if weekend_count > 0 else 0.0

    # Category changes comparing latest vs previous active month in snapshot
    snapshot = build_financial_snapshot(user_id)
    category_changes = [
        c for c in snapshot['category_comparisons']
        if c['current'] > 0 or c['previous'] > 0
    ]

    observations = []
    if highest_categories:
        top = highest_categories[0]
        budget = float(profile.get('monthly_budget', 0) or 0)
        if budget > 0 and top['amount'] >= budget * 0.25:
            observations.append(
                f"Your {top['category']} expenses ({fmt(top['amount'])}) account for "
                f"{round((top['amount'] / budget) * 100, 1)}% of your monthly budget."
            )
        else:
            observations.append(
                f"{top['category']} is your highest spending category at {fmt(top['amount'])} ({top['share_pct']}% of expenses)."
            )

    if weekend_count > 0 and weekday_count > 0:
        if weekend_avg > weekday_avg * 1.1:
            observations.append(
                f"Your average weekend transaction ({fmt(weekend_avg)}) is higher than your weekday average ({fmt(weekday_avg)})."
            )
        elif weekday_avg > weekend_avg * 1.1:
            observations.append(
                f"Your weekday spending average ({fmt(weekday_avg)}) exceeds your weekend average ({fmt(weekend_avg)})."
            )

    for inc in snapshot['unusual_increases'][:2]:
        observations.append(
            f"Your {inc['category']} expenses increased by {inc['mom_change_pct']}% compared to {snapshot['previous_month']}."
        )

    if most_frequent_categories and len(expenses) >= 3:
        freq_top = most_frequent_categories[0]
        observations.append(
            f"{freq_top['category']} appears most frequently with {freq_top['count']} recorded transactions."
        )

    return {
        'has_data': True,
        'currency': currency,
        'expense_count': len(expenses),
        'total_expenses': _round_num(total_exp),
        'highest_categories': highest_categories,
        'most_frequent_categories': most_frequent_categories,
        'highest_spending_days': highest_spending_days,
        'weekday_vs_weekend': {
            'weekday_total': _round_num(weekday_total),
            'weekend_total': _round_num(weekend_total),
            'weekday_count': weekday_count,
            'weekend_count': weekend_count,
            'weekday_avg': _round_num(weekday_avg),
            'weekend_avg': _round_num(weekend_avg),
        },
        'day_of_week_breakdown': day_of_week_breakdown,
        'category_changes': category_changes[:8],
        'observations': observations,
    }


# ---------------------------------------------------------------------------
# Module 4: Financial What-If Simulator (strictly non-mutating)
# ---------------------------------------------------------------------------

def run_financial_simulation(user_id, payload=None):
    """Simulate hypothetical income, expense, goal, and purchase changes without altering DB records."""
    payload = payload or {}
    snapshot = build_financial_snapshot(user_id, target_month=payload.get('month'))
    currency = snapshot['currency']

    base_income = float(snapshot['effective_income'] or 0)
    base_expenses = float(snapshot['monthly_expenses'] or 0)
    base_savings = base_income - base_expenses
    base_budget = float(snapshot['monthly_budget'] or 0)
    base_cats = dict(snapshot['category_totals'])

    # Apply income adjustments
    if payload.get('monthly_income') is not None:
        sim_income = max(0.0, float(payload['monthly_income']))
    else:
        sim_income = max(0.0, base_income + float(payload.get('income_delta', 0) or 0))

    # Apply category reductions / category budgets or overall expense delta
    expense_reductions = payload.get('expense_reductions') or {}
    category_budgets = payload.get('category_budgets') or {}

    sim_cats = dict(base_cats)
    for cat, reduction in expense_reductions.items():
        curr = float(sim_cats.get(cat, 0) or 0)
        sim_cats[cat] = max(0.0, curr - max(0.0, float(reduction or 0)))

    for cat, override in category_budgets.items():
        sim_cats[cat] = max(0.0, float(override or 0))

    if payload.get('monthly_expenses') is not None:
        sim_expenses = max(0.0, float(payload['monthly_expenses']))
    elif expense_reductions or category_budgets:
        sim_expenses = sum(sim_cats.values())
        sim_expenses = max(0.0, sim_expenses - max(0.0, float(payload.get('expense_delta_reduction', 0) or 0)))
    else:
        sim_expenses = max(0.0, base_expenses + float(payload.get('expense_delta', 0) or 0))

    major_purchase = max(0.0, float(payload.get('major_purchase_amount', 0) or 0))
    purchase_months = max(1, int(payload.get('major_purchase_months', 12) or 12))
    monthly_purchase_drag = round(major_purchase / purchase_months, 2) if major_purchase > 0 else 0.0

    extra_savings_contrib = max(0.0, float(payload.get('savings_contribution_delta', 0) or 0))
    sim_monthly_savings = (sim_income - sim_expenses) - monthly_purchase_drag
    additional_monthly_savings = sim_monthly_savings - base_savings

    # Savings goal impact
    goals_remaining = float(snapshot['goals_summary'].get('total_remaining', 0) or 0)
    custom_goal_target = payload.get('goal_target_override')
    effective_goal_remaining = max(0.0, float(custom_goal_target)) if custom_goal_target is not None else goals_remaining

    allocated_savings_monthly = max(0.0, sim_monthly_savings + extra_savings_contrib if sim_monthly_savings > 0 else 0.0)
    base_months_to_goal = math.ceil(effective_goal_remaining / base_savings) if effective_goal_remaining > 0 and base_savings > 0 else None
    sim_months_to_goal = math.ceil(effective_goal_remaining / allocated_savings_monthly) if effective_goal_remaining > 0 and allocated_savings_monthly > 0 else None
    months_saved = (
        (base_months_to_goal - sim_months_to_goal)
        if base_months_to_goal is not None and sim_months_to_goal is not None
        else None
    )

    projection_series = [
        {
            'month': f'M{m}',
            'baseline_cumulative': _round_num(base_savings * m),
            'simulated_cumulative': _round_num((sim_income - sim_expenses) * m - (major_purchase if m >= 1 else 0)),
        }
        for m in range(1, 13)
    ]

    return {
        'hypothetical': True,
        'disclaimer': 'Hypothetical simulation only. Real MongoDB transactions and savings goals have not been modified.',
        'currency': currency,
        'current': {
            'monthly_income': _round_num(base_income),
            'monthly_expenses': _round_num(base_expenses),
            'monthly_savings': _round_num(base_savings),
            'monthly_budget': _round_num(base_budget),
            'budget_utilization_pct': round((base_expenses / base_budget) * 100, 1) if base_budget > 0 else None,
            'six_month_projection': _round_num(base_savings * 6),
            'twelve_month_projection': _round_num(base_savings * 12),
            'months_to_goal': base_months_to_goal,
        },
        'simulated': {
            'monthly_income': _round_num(sim_income),
            'monthly_expenses': _round_num(sim_expenses),
            'monthly_purchase_impact': _round_num(monthly_purchase_drag),
            'monthly_savings': _round_num(sim_monthly_savings),
            'additional_monthly_savings': _round_num(additional_monthly_savings),
            'budget_utilization_pct': round((sim_expenses / base_budget) * 100, 1) if base_budget > 0 else None,
            'six_month_projection': _round_num(sim_monthly_savings * 6),
            'twelve_month_projection': _round_num(sim_monthly_savings * 12),
            'months_to_goal': sim_months_to_goal,
            'months_saved_on_goal': months_saved,
            'category_breakdown': {k: _round_num(v) for k, v in sim_cats.items()},
        },
        'projection_series': projection_series,
    }


# ---------------------------------------------------------------------------
# Module 5: Financial Comparison Engine
# ---------------------------------------------------------------------------

def _resolve_comparison_windows(mode, reference_date=None, current_start=None, current_end=None, previous_start=None, previous_end=None):
    mode = (mode or 'month').strip().lower()
    if mode not in ('month', 'quarter', 'year', 'custom'):
        return None, 'mode must be month, quarter, year, or custom.'

    if mode == 'custom':
        if not (current_start and current_end and previous_start and previous_end):
            return None, 'Custom comparison requires current_start, current_end, previous_start, and previous_end.'
        cs, ce, err1 = validate_date_range(current_start, current_end)
        if err1:
            return None, err1
        ps, pe, err2 = validate_date_range(previous_start, previous_end)
        if err2:
            return None, err2
        return {
            'mode': mode,
            'current': {'start': cs, 'end': ce, 'label': f'{cs} to {ce}'},
            'previous': {'start': ps, 'end': pe, 'label': f'{ps} to {pe}'},
        }, None

    anchor = utc_now().date()
    if reference_date:
        s, _, err = validate_date_range(reference_date, None)
        if err:
            return None, err
        anchor = datetime.strptime(s, '%Y-%m-%d').date()

    if mode == 'month':
        c_last = calendar.monthrange(anchor.year, anchor.month)[1]
        c_start = date(anchor.year, anchor.month, 1)
        c_end = date(anchor.year, anchor.month, c_last)
        py, pm = (anchor.year - 1, 12) if anchor.month == 1 else (anchor.year, anchor.month - 1)
        p_last = calendar.monthrange(py, pm)[1]
        p_start = date(py, pm, 1)
        p_end = date(py, pm, p_last)
        return {
            'mode': mode,
            'current': {'start': c_start.isoformat(), 'end': c_end.isoformat(), 'label': c_start.strftime('%b %Y')},
            'previous': {'start': p_start.isoformat(), 'end': p_end.isoformat(), 'label': p_start.strftime('%b %Y')},
        }, None

    if mode == 'quarter':
        cq = (anchor.month - 1) // 3 + 1
        c_sm = (cq - 1) * 3 + 1
        c_em = c_sm + 2
        c_start = date(anchor.year, c_sm, 1)
        c_end = date(anchor.year, c_em, calendar.monthrange(anchor.year, c_em)[1])

        pq, py = (4, anchor.year - 1) if cq == 1 else (cq - 1, anchor.year)
        p_sm = (pq - 1) * 3 + 1
        p_em = p_sm + 2
        p_start = date(py, p_sm, 1)
        p_end = date(py, p_em, calendar.monthrange(py, p_em)[1])
        return {
            'mode': mode,
            'current': {'start': c_start.isoformat(), 'end': c_end.isoformat(), 'label': f'Q{cq} {anchor.year}'},
            'previous': {'start': p_start.isoformat(), 'end': p_end.isoformat(), 'label': f'Q{pq} {py}'},
        }, None

    # year
    c_start, c_end = date(anchor.year, 1, 1), date(anchor.year, 12, 31)
    p_start, p_end = date(anchor.year - 1, 1, 1), date(anchor.year - 1, 12, 31)
    return {
        'mode': mode,
        'current': {'start': c_start.isoformat(), 'end': c_end.isoformat(), 'label': str(anchor.year)},
        'previous': {'start': p_start.isoformat(), 'end': p_end.isoformat(), 'label': str(anchor.year - 1)},
    }, None


def compare_financial_periods(user_id, options=None):
    """Compare income, expenses, savings, budget utilization, and categories across two periods."""
    options = options or {}
    windows, err = _resolve_comparison_windows(
        options.get('mode', 'month'),
        reference_date=options.get('reference_date'),
        current_start=options.get('current_start'),
        current_end=options.get('current_end'),
        previous_start=options.get('previous_start'),
        previous_end=options.get('previous_end'),
    )
    if err:
        return None, err, 400

    curr_ov = get_analytics_overview(user_id, start_date=windows['current']['start'], end_date=windows['current']['end'])
    prev_ov = get_analytics_overview(user_id, start_date=windows['previous']['start'], end_date=windows['previous']['end'])
    curr_cats = get_category_breakdown(user_id, start_date=windows['current']['start'], end_date=windows['current']['end'])
    prev_cats = get_category_breakdown(user_id, start_date=windows['previous']['start'], end_date=windows['previous']['end'])

    def _metric_delta(c_val, p_val):
        c_num = float(c_val or 0)
        p_num = float(p_val or 0)
        diff = c_num - p_num
        return {
            'current': _round_num(c_num),
            'previous': _round_num(p_num),
            'abs_diff': _round_num(diff),
            'pct_change': _safe_pct(diff, p_num),
        }

    curr_map = {c['category']: c['actual'] for c in curr_cats['expense_categories']}
    prev_map = {c['category']: c['actual'] for c in prev_cats['expense_categories']}
    all_cats = sorted(set(curr_map.keys()) | set(prev_map.keys()))

    category_comparisons = []
    increases = []
    decreases = []
    for cat in all_cats:
        c_amt = float(curr_map.get(cat, 0) or 0)
        p_amt = float(prev_map.get(cat, 0) or 0)
        diff = c_amt - p_amt
        pct = _safe_pct(diff, p_amt)
        direction = 'increase' if diff > 0 else 'decrease' if diff < 0 else 'unchanged'
        row = {
            'category': cat,
            'current': _round_num(c_amt),
            'previous': _round_num(p_amt),
            'abs_diff': _round_num(diff),
            'pct_change': pct,
            'direction': direction,
        }
        category_comparisons.append(row)
        if diff > 0:
            increases.append(row)
        elif diff < 0:
            decreases.append(row)

    category_comparisons.sort(key=lambda r: (-abs(r['abs_diff']), r['category']))
    increases.sort(key=lambda r: -r['abs_diff'])
    decreases.sort(key=lambda r: r['abs_diff'])

    today = utc_now().date().isoformat()
    curr_incomplete = windows['current']['end'] >= today and curr_ov['transaction_count'] == 0
    missing_prev = prev_ov['transaction_count'] == 0
    incomplete_notes = []
    if missing_prev:
        incomplete_notes.append(f"No transactions recorded for baseline period ({windows['previous']['label']}).")
    if curr_incomplete:
        incomplete_notes.append(f"Current period ({windows['current']['label']}) has no transactions recorded yet.")

    budget_util_change = None
    if curr_ov['budget_utilization_pct'] is not None and prev_ov['budget_utilization_pct'] is not None:
        budget_util_change = round(curr_ov['budget_utilization_pct'] - prev_ov['budget_utilization_pct'], 1)

    return {
        'currency': curr_ov['currency'],
        'mode': windows['mode'],
        'current_period': windows['current'],
        'previous_period': windows['previous'],
        'incomplete_period': bool(missing_prev or curr_incomplete),
        'incomplete_notes': incomplete_notes,
        'metrics': {
            'income': _metric_delta(curr_ov['total_income'], prev_ov['total_income']),
            'expenses': _metric_delta(curr_ov['total_expenses'], prev_ov['total_expenses']),
            'net_savings': _metric_delta(curr_ov['net_savings'], prev_ov['net_savings']),
            'savings_rate_diff_pts': round(curr_ov['savings_rate_pct'] - prev_ov['savings_rate_pct'], 1),
            'budget_utilization_curr_pct': curr_ov['budget_utilization_pct'],
            'budget_utilization_prev_pct': prev_ov['budget_utilization_pct'],
            'budget_utilization_diff_pts': budget_util_change,
        },
        'category_comparisons': category_comparisons,
        'spending_increases': increases,
        'spending_decreases': decreases,
    }, None, 200


# ---------------------------------------------------------------------------
# Module 6: AI Financial Report Explanations (reusing Phase 4 AI Gateway)
# ---------------------------------------------------------------------------

REPORT_EXPLAIN_SYSTEM_PROMPT = (
    'You are FinMind AI, a financial data analyst explaining a verified personal financial report. '
    'Use ONLY the exact verified metrics and comparison data supplied in JSON. '
    'NEVER invent transactions, categories, or numbers not present in the context. '
    'Explicitly separate factual observations from recommendations. '
    'Return valid JSON with keys: '
    '"explanation" (string, 2-4 sentences directly answering the user question), '
    '"actual_facts" (array of 2-4 concise factual bullet strings with real numbers), and '
    '"recommendations" (array of 2-3 practical recommendation strings).'
)


def explain_financial_report(user_id, payload=None):
    """Answer report questions using real MongoDB report/comparison metrics and Phase 4 AI provider."""
    payload = payload or {}
    question = str(payload.get('question') or 'Summarize my financial report.').strip()
    if len(question) > 600:
        return None, 'Question must be 600 characters or fewer.', 400

    report_id = payload.get('report_id')
    if report_id:
        doc, err, status = get_report_by_id(user_id, report_id)
        if err:
            return None, err, status
        start_date, end_date = doc['start_date'], doc['end_date']
        period_label = doc['period_label']
    else:
        start_date = payload.get('start_date')
        end_date = payload.get('end_date')
        s, e, err = validate_date_range(start_date, end_date)
        if err:
            return None, err, 400
        start_date, end_date = s, e
        period_label = f'{start_date} to {end_date}' if start_date and end_date else 'All Recorded Periods'

    overview = get_analytics_overview(user_id, start_date=start_date, end_date=end_date)
    categories = get_category_breakdown(user_id, start_date=start_date, end_date=end_date)
    patterns = analyze_spending_patterns(user_id, start_date=start_date, end_date=end_date)
    comp, _, _ = compare_financial_periods(user_id, {'mode': 'month'})
    provider_status = get_ai_provider_status()
    currency = overview['currency']
    fmt = lambda v: _fmt_money(v, currency)

    if not overview['has_data']:
        return {
            'has_data': False,
            'question': question,
            'period_label': period_label,
            'explanation': 'No financial records are available yet to explain. Log income or expenses first.',
            'actual_facts': [],
            'recommendations': ['Add transactions or configure your monthly income and budget in Settings.'],
            'ai_source': 'statistical_engine',
            'provider': provider_status,
        }, None, 200

    actual_facts = [
        f"Total Income: {fmt(overview['total_income'])}; Total Expenses: {fmt(overview['total_expenses'])}; Net Savings: {fmt(overview['net_savings'])} ({overview['savings_rate_pct']}% savings rate).",
    ]
    if overview['highest_spending_category']:
        top = overview['highest_spending_category']
        actual_facts.append(f"Highest spending category: {top['category']} at {fmt(top['amount'])} ({top['share_pct']}% of total expenses).")
    if comp and comp['metrics']['expenses']['pct_change'] is not None:
        exp_m = comp['metrics']['expenses']
        actual_facts.append(
            f"Month-over-month expense change ({comp['previous_period']['label']} to {comp['current_period']['label']}): "
            f"{exp_m['abs_diff']:+} ({exp_m['pct_change']:+}%)."
        )
    if overview['budget_utilization_pct'] is not None:
        actual_facts.append(f"Monthly budget utilization: {overview['budget_utilization_pct']}% of {fmt(overview['monthly_budget'])}.")

    q_lower = question.lower()
    if any(k in q_lower for k in ('increase', 'why', 'spike', 'more')) and comp and comp['spending_increases']:
        inc_top = comp['spending_increases'][0]
        explanation = (
            f"Expenses rose primarily because {inc_top['category']} increased from {fmt(inc_top['previous'])} to "
            f"{fmt(inc_top['current'])} (+{fmt(inc_top['abs_diff'])}"
            + (f", +{inc_top['pct_change']}%" if inc_top['pct_change'] is not None else '')
            + f"). Total recorded spending in this period is {fmt(overview['total_expenses'])}."
        )
    elif any(k in q_lower for k in ('improve', 'better', 'reduced', 'decreased')) and comp and comp['spending_decreases']:
        dec_top = comp['spending_decreases'][0]
        explanation = (
            f"Your strongest reduction came from {dec_top['category']}, which fell from {fmt(dec_top['previous'])} to "
            f"{fmt(dec_top['current'])} ({fmt(dec_top['abs_diff'])}). "
            f"Net savings for the period stand at {fmt(overview['net_savings'])} ({overview['savings_rate_pct']}%)."
        )
    elif any(k in q_lower for k in ('attention', 'category', 'most')):
        top = overview['highest_spending_category']
        explanation = (
            f"{top['category']} needs the closest attention at {fmt(top['amount'])} ({top['share_pct']}% of expenses)."
            if top
            else 'No expense categories require attention yet.'
        )
    else:
        explanation = (
            f"For {period_label}, verified income was {fmt(overview['total_income'])} and expenses were "
            f"{fmt(overview['total_expenses'])}, yielding {fmt(overview['net_savings'])} in net savings "
            f"({overview['savings_rate_pct']}% savings rate)."
        )

    recommendations = []
    if overview['budget_utilization_pct'] and overview['budget_utilization_pct'] > 90:
        recommendations.append('Trim variable categories such as Shopping or Entertainment to keep utilization under 85%.')
    if overview['savings_rate_pct'] < 20:
        recommendations.append('Aim to shift at least 15-20% of monthly income into an automated savings goal transfer.')
    if not recommendations:
        recommendations.append('Maintain current category caps and direct unspent monthly surplus toward your active savings goals.')

    ai_source = 'statistical_engine'
    if provider_status['configured']:
        llm_ctx = strip_pii({
            'question': question,
            'period_label': period_label,
            'overview': overview,
            'expense_categories': categories['expense_categories'][:8],
            'patterns': patterns['observations'],
            'comparison': comp['metrics'] if comp else None,
            'spending_increases': comp['spending_increases'][:4] if comp else [],
            'spending_decreases': comp['spending_decreases'][:4] if comp else [],
        })
        llm_json, _, _ = generate_structured_json(REPORT_EXPLAIN_SYSTEM_PROMPT, llm_ctx)
        if llm_json and isinstance(llm_json.get('explanation'), str) and llm_json['explanation'].strip():
            ai_source = 'llm'
            explanation = llm_json['explanation'].strip()[:900]
            if isinstance(llm_json.get('actual_facts'), list):
                cleaned = [str(f).strip()[:260] for f in llm_json['actual_facts'] if str(f).strip()]
                if cleaned:
                    actual_facts = cleaned[:5]
            if isinstance(llm_json.get('recommendations'), list):
                cleaned_r = [str(r).strip()[:260] for r in llm_json['recommendations'] if str(r).strip()]
                if cleaned_r:
                    recommendations = cleaned_r[:4]

    return {
        'has_data': True,
        'question': question,
        'period_label': period_label,
        'explanation': explanation,
        'actual_facts': actual_facts,
        'recommendations': recommendations,
        'ai_source': ai_source,
        'provider': provider_status,
    }, None, 200


# ---------------------------------------------------------------------------
# Module 7: Recurring Expense Intelligence
# ---------------------------------------------------------------------------

def _normalize_merchant_key(title, category):
    clean = re.sub(r'[^a-z\s]', ' ', str(title or '').lower())
    clean = re.sub(r'\s+', ' ', clean).strip()
    raw = f'{clean}::{str(category or "").strip().lower()}'
    return hashlib.sha1(raw.encode('utf-8')).hexdigest()[:16]


def detect_recurring_expenses(user_id):
    """
    Conservatively detect recurring expenses (requiring >=2 occurrences across >=2 distinct months
    or consistent cadence >= 6 days apart), estimate monthly cost, flag amount changes,
    and merge user confirm/dismiss states from MongoDB recurring_patterns.
    Never creates transactions automatically.
    """
    db = get_db()
    _, _, currency = _get_user_meta(user_id)
    expenses = list(db.transactions.find({'user_id': user_id, 'type': 'expense'}))
    expenses.sort(key=lambda t: str(t.get('date', '')))

    saved_states = {
        doc['pattern_key']: doc.get('status', 'detected')
        for doc in db.recurring_patterns.find({'user_id': user_id})
    }

    groups = defaultdict(list)
    for tx in expenses:
        title = str(tx.get('title', '')).strip()
        category = str(tx.get('category', 'Other Expenses')).strip()
        if not title:
            continue
        key = _normalize_merchant_key(title, category)
        groups[key].append(tx)

    patterns = []
    for pkey, items in groups.items():
        if len(items) < 2:
            continue

        parsed_dates = []
        for item in items:
            try:
                parsed_dates.append(datetime.strptime(str(item.get('date', ''))[:10], '%Y-%m-%d').date())
            except ValueError:
                pass
        if len(parsed_dates) < 2:
            continue

        distinct_months = {(d.year, d.month) for d in parsed_dates}
        intervals = [(parsed_dates[i] - parsed_dates[i - 1]).days for i in range(1, len(parsed_dates))]
        avg_interval = sum(intervals) / len(intervals) if intervals else 0

        # Avoid falsely tagging same-day or random back-to-back coffee purchases as recurring bills
        if len(distinct_months) < 2 and avg_interval < 6:
            continue

        if 25 <= avg_interval <= 35 or len(distinct_months) >= 2:
            cadence = 'monthly'
        elif 12 <= avg_interval <= 17:
            cadence = 'biweekly'
        elif 5 <= avg_interval <= 9:
            cadence = 'weekly'
        else:
            cadence = 'periodic'

        amounts = [float(i.get('amount', 0) or 0) for i in items]
        latest_amt = amounts[-1]
        prev_amt = amounts[-2]
        amount_changed = abs(latest_amt - prev_amt) >= 1
        amount_diff = latest_amt - prev_amt

        if cadence == 'weekly':
            est_monthly = latest_amt * 4.33
            next_due = parsed_dates[-1] + timedelta(days=7)
        elif cadence == 'biweekly':
            est_monthly = latest_amt * 2.0
            next_due = parsed_dates[-1] + timedelta(days=14)
        else:
            est_monthly = latest_amt
            next_due = parsed_dates[-1] + timedelta(days=30)

        confidence = 'high' if len(items) >= 3 or (25 <= avg_interval <= 35) else 'medium'
        user_status = saved_states.get(pkey, 'detected')

        patterns.append({
            'pattern_key': pkey,
            'title': items[-1].get('title', ''),
            'category': items[-1].get('category', 'Other Expenses'),
            'cadence': cadence,
            'occurrences': len(items),
            'average_interval_days': round(avg_interval, 1),
            'latest_amount': _round_num(latest_amt),
            'previous_amount': _round_num(prev_amt),
            'amount_changed': amount_changed,
            'amount_change_diff': _round_num(amount_diff),
            'estimated_monthly_cost': _round_num(round(est_monthly)),
            'last_date': parsed_dates[-1].isoformat(),
            'next_expected_date': next_due.isoformat(),
            'confidence': confidence,
            'status': user_status,
        })

    patterns.sort(key=lambda p: (p['status'] == 'dismissed', -p['estimated_monthly_cost']))
    active_patterns = [p for p in patterns if p['status'] != 'dismissed']
    total_estimated_monthly = sum(p['estimated_monthly_cost'] for p in active_patterns)

    return {
        'currency': currency,
        'total_estimated_monthly': _round_num(total_estimated_monthly),
        'active_count': len(active_patterns),
        'patterns': patterns,
    }


def set_recurring_pattern_status(user_id, pattern_key, status):
    """Persist user confirmation or dismissal for a detected recurring expense pattern."""
    clean_status = str(status or '').strip().lower()
    if clean_status not in ('detected', 'confirmed', 'dismissed'):
        return None, 'status must be detected, confirmed, or dismissed.', 400
    if not pattern_key or len(pattern_key) > 64:
        return None, 'Invalid pattern key.', 400

    db = get_db()
    now = utc_now()
    db.recurring_patterns.update_one(
        {'user_id': user_id, 'pattern_key': pattern_key},
        {
            '$set': {
                'user_id': user_id,
                'pattern_key': pattern_key,
                'status': clean_status,
                'updated_at': now,
            },
            '$setOnInsert': {'created_at': now},
        },
        upsert=True,
    )
    return {'pattern_key': pattern_key, 'status': clean_status}, None, 200
