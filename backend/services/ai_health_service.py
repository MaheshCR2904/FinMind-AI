import statistics

from services.ai_analyzer_service import _fmt_money, _round_num, build_financial_snapshot
from services.ai_provider import generate_structured_json, get_ai_provider_status

HEALTH_SYSTEM_PROMPT = (
    'You are FinMind AI, a financial wellness coach. '
    'Given an already-computed Financial Health Score breakdown (0-100), '
    'provide clear, honest, supportive commentary grounded ONLY in the supplied metrics. '
    'Never invent debt or penalize missing data. '
    'Return valid JSON with keys: '
    '"explanation" (string, 2-3 sentences), '
    '"positive_habits" (array of 1-3 strings), '
    '"improvement_areas" (array of 1-3 strings), and '
    '"recommended_next_steps" (array of 2-4 concise action strings).'
)


def _score_label(score):
    if score >= 80:
        return 'Excellent'
    if score >= 65:
        return 'Good'
    if score >= 45:
        return 'Fair'
    return 'Needs Attention'


def calculate_financial_health(user_id, target_month=None):
    """
    Calculate an explainable 0-100 Financial Health Score from verified MongoDB data.
    Missing optional factors (e.g., debt info or unset budget) do not penalize the user;
    weights normalize dynamically across the dimensions that have real observations.
    """
    snapshot = build_financial_snapshot(user_id, target_month=target_month)
    provider_status = get_ai_provider_status()
    currency = snapshot['currency']

    if not snapshot['has_data']:
        return {
            'has_data': False,
            'score': None,
            'category': 'Insufficient Data',
            'month': snapshot['month'],
            'breakdown': [],
            'positive_habits': [],
            'improvement_areas': ['No financial activity or profile data recorded yet.'],
            'recommended_next_steps': [
                'Set your monthly income and budget in Settings.',
                'Log income and expense transactions to compute your health score.',
            ],
            'explanation': 'We need at least your monthly income, budget, or transaction history to calculate an accurate Financial Health Score.',
            'ai_source': 'statistical_engine',
            'provider': provider_status,
        }

    factors = []
    positive_habits = []
    improvement_areas = []
    next_steps = []

    # 1. Income-to-Expense & Savings Rate (nominal weight 35)
    income = snapshot['effective_income']
    expenses = snapshot['monthly_expenses']
    if income > 0:
        s_rate = ((income - expenses) / income) * 100.0
        if s_rate >= 30:
            raw_ratio = 1.0
        elif s_rate >= 20:
            raw_ratio = 0.85 + ((s_rate - 20) / 10.0) * 0.15
        elif s_rate >= 10:
            raw_ratio = 0.60 + ((s_rate - 10) / 10.0) * 0.25
        elif s_rate >= 0:
            raw_ratio = 0.30 + (s_rate / 10.0) * 0.30
        else:
            raw_ratio = max(0.0, 0.25 + (s_rate / 100.0))
        factors.append({
            'factor': 'Savings Rate & Cash-Flow Balance',
            'weight': 35,
            'ratio': raw_ratio,
            'detail': f"{round(s_rate, 1)}% savings rate ({_fmt_money(income - expenses, currency)} balance on {_fmt_money(income, currency)} income).",
        })
        if s_rate >= 20:
            positive_habits.append(f'Strong {round(s_rate, 1)}% monthly savings rate.')
        elif s_rate < 10:
            improvement_areas.append(f'Low savings rate ({round(s_rate, 1)}%); aim for at least 15-20%.')
            next_steps.append('Reduce discretionary categories (Shopping/Entertainment) to lift monthly retained cash.')
    elif expenses > 0:
        factors.append({
            'factor': 'Income-to-Expense Balance',
            'weight': 35,
            'ratio': 0.35,
            'detail': f"{_fmt_money(expenses, currency)} logged in expenses; monthly income not set yet.",
        })
        improvement_areas.append('Monthly income is not recorded yet, limiting cash-flow ratio precision.')
        next_steps.append('Add your monthly income in Settings or log an income transaction.')

    # 2. Budget Management (nominal weight 25, only evaluated if monthly_budget > 0)
    if snapshot['monthly_budget'] > 0:
        util = (expenses / snapshot['monthly_budget']) * 100.0
        if util <= 80:
            b_ratio = 1.0
        elif util <= 100:
            b_ratio = 0.78 + ((100 - util) / 20.0) * 0.22
        else:
            b_ratio = max(0.1, 0.75 - ((util - 100) / 100.0))
        factors.append({
            'factor': 'Budget Management',
            'weight': 25,
            'ratio': b_ratio,
            'detail': f"{round(util, 1)}% of your {_fmt_money(snapshot['monthly_budget'], currency)} monthly budget utilized.",
        })
        if util <= 90:
            positive_habits.append(f'Spending stays cleanly within your {_fmt_money(snapshot["monthly_budget"], currency)} budget.')
        elif util > 100:
            improvement_areas.append(f'Exceeded monthly budget by {_fmt_money(expenses - snapshot["monthly_budget"], currency)}.')
            next_steps.append('Pause non-essential expenses until next month or adjust category limits in AI Budget Studio.')

    # 3. Expense Consistency (nominal weight 20)
    hist_expenses = [m['expenses'] for m in snapshot['monthly_history'] if m['expenses'] > 0]
    if len(hist_expenses) >= 2:
        mean_exp = statistics.mean(hist_expenses)
        stdev_exp = statistics.stdev(hist_expenses)
        cv = (stdev_exp / mean_exp) if mean_exp > 0 else 0.0
        c_ratio = max(0.25, min(1.0, 1.0 - (cv * 1.1)))
        factors.append({
            'factor': 'Expense Consistency',
            'weight': 20,
            'ratio': c_ratio,
            'detail': f"Analyzed across {len(hist_expenses)} active months (variation {round(cv * 100, 1)}%).",
        })
        if cv <= 0.18:
            positive_habits.append('Consistent month-to-month spending pattern without sharp volatility.')
        else:
            improvement_areas.append(f'Monthly spending fluctuates ({round(cv * 100, 1)}% variation across active months).')
    elif expenses > 0:
        factors.append({
            'factor': 'Expense Consistency',
            'weight': 15,
            'ratio': 0.75,
            'detail': 'Single active month observed so far; multi-month consistency improves as history grows.',
        })

    # 4. Savings Goal Progress (nominal weight 20, only evaluated if user created goals)
    goals = snapshot['goals_summary']
    if goals['total_target'] > 0:
        pct = float(goals['overall_progress_pct'])
        g_ratio = max(0.2, min(1.0, 0.25 + (pct / 100.0) * 0.75))
        factors.append({
            'factor': 'Savings Goal Progress',
            'weight': 20,
            'ratio': g_ratio,
            'detail': f"{pct}% funded across {goals['active_count'] + goals['completed_count']} goal(s) ({_fmt_money(goals['total_saved'], currency)} / {_fmt_money(goals['total_target'], currency)}).",
        })
        if pct >= 50 or goals['completed_count'] > 0:
            positive_habits.append(f"Steady momentum on savings goals ({pct}% overall funded).")
        else:
            next_steps.append('Schedule regular top-ups toward your active savings goal.')
    else:
        next_steps.append('Create a target savings goal on the Overview dashboard to track long-term progress.')

    # Normalize score cleanly to 0..100 across evaluated weights
    total_weight = sum(f['weight'] for f in factors) or 1
    weighted_sum = sum(f['weight'] * f['ratio'] for f in factors)
    overall_score = int(round((weighted_sum / total_weight) * 100))
    overall_score = max(0, min(100, overall_score))
    category = _score_label(overall_score)

    breakdown = [
        {
            'factor': f['factor'],
            'weight': round((f['weight'] / total_weight) * 100, 1),
            'score': round(f['ratio'] * (f['weight'] / total_weight) * 100, 1),
            'max_score': round((f['weight'] / total_weight) * 100, 1),
            'detail': f['detail'],
        }
        for f in factors
    ]

    if not positive_habits:
        positive_habits.append('Maintaining tracked financial records in FinMind AI.')
    if not improvement_areas:
        improvement_areas.append('Keep building multi-month history for sharper trend diagnostics.')
    if not next_steps:
        next_steps.append('Continue tracking weekly expenses and review AI Budget Studio allocations monthly.')

    explanation = (
        f"Your Financial Health Score is {overall_score}/100 ({category}), computed from "
        f"{len(breakdown)} observed metric(s): {', '.join(b['factor'] for b in breakdown)}. "
        'Unconfigured optional metrics (such as debt or uncreated goals) do not incur penalties.'
    )

    ai_source = 'statistical_engine'
    if provider_status['configured']:
        llm_json, _, _ = generate_structured_json(
            HEALTH_SYSTEM_PROMPT,
            {
                'currency': currency,
                'score': overall_score,
                'category': category,
                'breakdown': breakdown,
                'positive_habits': positive_habits,
                'improvement_areas': improvement_areas,
            },
        )
        if llm_json:
            ai_source = 'llm'
            if isinstance(llm_json.get('explanation'), str) and llm_json['explanation'].strip():
                explanation = llm_json['explanation'].strip()[:700]
            if isinstance(llm_json.get('positive_habits'), list):
                cleaned = [str(x).strip()[:200] for x in llm_json['positive_habits'] if str(x).strip()]
                if cleaned:
                    positive_habits = cleaned[:4]
            if isinstance(llm_json.get('improvement_areas'), list):
                cleaned = [str(x).strip()[:200] for x in llm_json['improvement_areas'] if str(x).strip()]
                if cleaned:
                    improvement_areas = cleaned[:4]
            if isinstance(llm_json.get('recommended_next_steps'), list):
                cleaned = [str(x).strip()[:240] for x in llm_json['recommended_next_steps'] if str(x).strip()]
                if cleaned:
                    next_steps = cleaned[:4]

    return {
        'has_data': True,
        'score': _round_num(overall_score),
        'category': category,
        'month': snapshot['month'],
        'breakdown': breakdown,
        'positive_habits': positive_habits,
        'improvement_areas': improvement_areas,
        'recommended_next_steps': next_steps,
        'explanation': explanation,
        'ai_source': ai_source,
        'provider': provider_status,
    }
