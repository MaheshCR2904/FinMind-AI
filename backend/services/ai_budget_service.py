from services.ai_analyzer_service import (
    ESSENTIAL_CATEGORIES,
    _fmt_money,
    _round_num,
    build_financial_snapshot,
)
from services.ai_provider import generate_structured_json, get_ai_provider_status

BUDGET_CATEGORIES = [
    'Rent',
    'Food',
    'Shopping',
    'Bills',
    'Transportation',
    'Education',
    'Healthcare',
    'Entertainment',
    'Other Expenses',
]

BUDGET_SYSTEM_PROMPT = (
    'You are FinMind AI, an expert personal budget planner. '
    'Customize budget allocations using ONLY the user\'s verified income, category spending, and savings goals. '
    'Do NOT blindly apply 50/30/20 if essential obligations or savings goals require a tailored split. '
    'Return valid JSON with keys: '
    '"explanation" (string, 2-3 clear sentences explaining why this split fits their actual spending), '
    '"recommendations" (array of 2-4 practical action strings), and '
    '"category_limits" (object mapping category names from input to non-negative integer monthly limits).'
)


def _compute_adaptive_split(income, cat_totals, goals_summary, custom_savings_target=None, priorities=None):
    """
    Build a data-adaptive Needs / Wants / Savings split grounded in observed
    essential commitments and savings goal demands rather than rigid 50/30/20.
    """
    priorities = priorities or []
    essential_actual = sum(float(cat_totals.get(c, 0) or 0) for c in ESSENTIAL_CATEGORIES)
    total_actual = sum(float(v or 0) for v in cat_totals.values())
    wants_actual = max(0.0, total_actual - essential_actual)

    if income <= 0:
        return {
            'needs': _round_num(essential_actual),
            'wants': _round_num(wants_actual),
            'savings': _round_num(custom_savings_target or 0),
            'rationale': 'Set your monthly income to generate full income-based allocation targets.',
        }

    # Essential floor comes from actual essential spend (capped reasonably if > income)
    needs_floor = min(income * 0.78, max(essential_actual, income * 0.40 if essential_actual == 0 else essential_actual))

    # Savings target respects explicit input, active goal need, or adaptive 20-30% surplus
    goal_remaining = float(goals_summary.get('total_remaining', 0) or 0)
    if custom_savings_target is not None and custom_savings_target >= 0:
        savings_target = float(custom_savings_target)
    elif goal_remaining > 0:
        # Suggest 25-30% when user has active goals and headroom exists
        headroom = max(0.0, income - needs_floor)
        desired = max(income * 0.22, min(headroom * 0.55, goal_remaining / 6.0))
        savings_target = min(headroom, max(income * 0.15, desired))
    else:
        headroom = max(0.0, income - needs_floor)
        savings_target = min(headroom, income * 0.25 if headroom >= income * 0.35 else headroom * 0.45)

    # Nudge savings upward slightly if user prioritizes minimal shopping / debt reduction
    if any('minimal shopping' in str(p).lower() or 'debt' in str(p).lower() for p in priorities):
        max_s = max(0.0, income - needs_floor)
        savings_target = min(max_s, savings_target * 1.08)

    wants_budget = max(0.0, income - needs_floor - savings_target)
    if needs_floor + savings_target > income:
        savings_target = max(0.0, income - needs_floor)
        wants_budget = 0.0

    needs_pct = round((needs_floor / income) * 100, 1)
    wants_pct = round((wants_budget / income) * 100, 1)
    savings_pct = round((savings_target / income) * 100, 1)

    rationale = (
        f"Tailored {needs_pct}% Needs / {wants_pct}% Wants / {savings_pct}% Savings split "
        f"calibrated from your actual essential spend ({_fmt_money(essential_actual)}) and active savings commitments."
    )
    return {
        'needs': _round_num(needs_floor),
        'wants': _round_num(wants_budget),
        'savings': _round_num(savings_target),
        'needs_pct': needs_pct,
        'wants_pct': wants_pct,
        'savings_pct': savings_pct,
        'rationale': rationale,
    }


def _build_category_limits(income, cat_totals, split, priorities=None):
    """Allocate category caps aligned with Needs and Wants budgets + actual history."""
    priorities = [str(p).lower() for p in (priorities or [])]
    total_expense_budget = float(split['needs'] + split['wants'])
    active_cats = [c for c in BUDGET_CATEGORIES if cat_totals.get(c, 0) > 0]
    if not active_cats:
        active_cats = ['Rent', 'Food', 'Bills', 'Transportation', 'Shopping', 'Healthcare', 'Education', 'Entertainment']

    # Weight essential categories near actual spend; trim bloated discretionary spend toward wants budget
    weights = {}
    for cat in BUDGET_CATEGORIES:
        actual = float(cat_totals.get(cat, 0) or 0)
        if cat in ESSENTIAL_CATEGORIES:
            base = actual if actual > 0 else (total_expense_budget * (0.28 if cat == 'Rent' else 0.07))
            if 'upskilling' in ' '.join(priorities) and cat == 'Education':
                base *= 1.15
            if 'health' in ' '.join(priorities) and cat == 'Healthcare':
                base *= 1.1
        else:
            # Cap discretionary categories tightly when overspending
            base = actual * 0.88 if actual > 0 else total_expense_budget * 0.06
            if 'minimal shopping' in ' '.join(priorities) and cat == 'Shopping':
                base *= 0.85
        weights[cat] = max(0.0, base)

    weight_sum = sum(weights.values()) or 1.0
    scale = (total_expense_budget / weight_sum) if total_expense_budget > 0 else 1.0

    rows = []
    overspending = []
    for cat in BUDGET_CATEGORIES:
        actual = _round_num(cat_totals.get(cat, 0))
        recommended = _round_num(round((weights[cat] * scale) / 50) * 50) if total_expense_budget > 0 else 0
        if cat in ESSENTIAL_CATEGORIES and actual > 0 and recommended < actual and total_expense_budget >= actual:
            # Preserve known fixed essentials where overall budget permits
            recommended = actual
        diff = actual - recommended
        if actual > recommended and actual > 0:
            status = 'over_budget'
            overspending.append({
                'category': cat,
                'actual': actual,
                'recommended': recommended,
                'excess': _round_num(diff),
            })
        elif recommended > 0 and actual >= recommended * 0.85:
            status = 'watch'
        else:
            status = 'on_track'

        rows.append({
            'category': cat,
            'group': 'Needs' if cat in ESSENTIAL_CATEGORIES else 'Wants',
            'actual': actual,
            'recommended': recommended,
            'difference': _round_num(recommended - actual),
            'status': status,
        })

    rows.sort(key=lambda r: (-r['recommended'], -r['actual'], r['category']))
    overspending.sort(key=lambda o: -o['excess'])
    return rows, overspending


def recommend_budget(user_id, options=None):
    """Generate an explainable, customized budget recommendation for the authenticated user."""
    options = options or {}
    month = options.get('month')
    snapshot = build_financial_snapshot(user_id, target_month=month)
    provider_status = get_ai_provider_status()

    income = options.get('monthly_income')
    if income is None or float(income or 0) <= 0:
        income = snapshot['effective_income']
    else:
        income = float(income)

    custom_savings = options.get('savings_target')
    if custom_savings is not None:
        custom_savings = max(0.0, float(custom_savings))
    priorities = options.get('priorities') or []

    cat_totals = dict(snapshot['category_totals'])
    if not cat_totals and snapshot['monthly_history']:
        # Fall back to latest active month's real category distribution if current month has 0 entries
        cat_totals = dict(snapshot['monthly_history'][-1].get('categories', {}))

    if income <= 0 and not cat_totals:
        return {
            'has_data': False,
            'currency': snapshot['currency'],
            'month': snapshot['month'],
            'monthly_income': 0,
            'recommended_allocation': {'needs': 0, 'wants': 0, 'savings': 0},
            'category_limits': [],
            'overspending_categories': [],
            'recommendations': [
                'Set your monthly income in Settings or pass monthly_income to receive tailored budget caps.'
            ],
            'explanation': 'No monthly income or transaction history is available yet to compute a personalized budget.',
            'ai_source': 'statistical_engine',
            'provider': provider_status,
            'llm_error': None,
        }

    split = _compute_adaptive_split(
        income=income,
        cat_totals=cat_totals,
        goals_summary=snapshot['goals_summary'],
        custom_savings_target=custom_savings,
        priorities=priorities,
    )
    category_rows, overspending = _build_category_limits(income, cat_totals, split, priorities=priorities)

    currency = snapshot['currency']
    recommendations = []
    if overspending:
        top_over = overspending[0]
        recommendations.append(
            f"Reduce {top_over['category']} from {_fmt_money(top_over['actual'], currency)} to "
            f"{_fmt_money(top_over['recommended'], currency)} to recover {_fmt_money(top_over['excess'], currency)} monthly."
        )
    if split['savings'] > 0:
        recommendations.append(
            f"Automate a monthly savings allocation of {_fmt_money(split['savings'], currency)} "
            f"({split.get('savings_pct', 0)}% of income) toward your active goals."
        )
    if snapshot['monthly_budget'] > 0 and snapshot['monthly_budget'] < split['needs'] + split['wants']:
        recommendations.append(
            f"Your configured budget cap ({_fmt_money(snapshot['monthly_budget'], currency)}) is tighter than "
            f"the {_fmt_money(split['needs'] + split['wants'], currency)} spend allowance; prioritize Wants trims first."
        )
    if not recommendations:
        recommendations.append(
            f"Maintain your Needs allowance around {_fmt_money(split['needs'], currency)} while capping discretionary Wants at {_fmt_money(split['wants'], currency)}."
        )

    explanation = (
        f"For a monthly income of {_fmt_money(income, currency)}, FinMind recommends allocating "
        f"{_fmt_money(split['needs'], currency)} to Needs, {_fmt_money(split['wants'], currency)} to Wants, "
        f"and {_fmt_money(split['savings'], currency)} to Savings. {split['rationale']}"
    )

    ai_source = 'statistical_engine'
    llm_error = None

    if provider_status['configured']:
        llm_payload = {
            'currency': currency,
            'monthly_income': _round_num(income),
            'actual_category_totals': cat_totals,
            'baseline_split': split,
            'baseline_category_limits': {r['category']: r['recommended'] for r in category_rows},
            'overspending_categories': overspending,
            'goals_summary': snapshot['goals_summary'],
            'priorities': priorities,
        }
        llm_json, _, llm_error = generate_structured_json(BUDGET_SYSTEM_PROMPT, llm_payload)
        if llm_json:
            ai_source = 'llm'
            if isinstance(llm_json.get('explanation'), str) and llm_json['explanation'].strip():
                explanation = llm_json['explanation'].strip()[:900]
            if isinstance(llm_json.get('recommendations'), list):
                cleaned_recs = [str(r).strip()[:300] for r in llm_json['recommendations'] if str(r).strip()]
                if cleaned_recs:
                    recommendations = cleaned_recs[:5]
            if isinstance(llm_json.get('category_limits'), dict):
                limits_map = llm_json['category_limits']
                for row in category_rows:
                    raw_val = limits_map.get(row['category'])
                    if isinstance(raw_val, (int, float)) and not isinstance(raw_val, bool) and raw_val >= 0:
                        row['recommended'] = _round_num(raw_val)
                        row['difference'] = _round_num(row['recommended'] - row['actual'])
                        row['status'] = (
                            'over_budget'
                            if row['actual'] > row['recommended'] and row['actual'] > 0
                            else 'watch'
                            if row['recommended'] > 0 and row['actual'] >= row['recommended'] * 0.85
                            else 'on_track'
                        )
                overspending = [
                    {
                        'category': r['category'],
                        'actual': r['actual'],
                        'recommended': r['recommended'],
                        'excess': _round_num(r['actual'] - r['recommended']),
                    }
                    for r in category_rows
                    if r['actual'] > r['recommended'] and r['actual'] > 0
                ]

    total_recommended_expenses = _round_num(sum(r['recommended'] for r in category_rows))
    return {
        'has_data': True,
        'currency': currency,
        'month': snapshot['month'],
        'monthly_income': _round_num(income),
        'total_recommended_expenses': total_recommended_expenses,
        'recommended_allocation': split,
        'category_limits': category_rows,
        'overspending_categories': overspending,
        'recommendations': recommendations,
        'explanation': explanation,
        'ai_source': ai_source,
        'provider': provider_status,
        'llm_error': llm_error,
    }
