from collections import defaultdict
from datetime import datetime, timezone

from pymongo import DESCENDING

from database.mongodb import get_db
from services.ai_provider import generate_structured_json, get_ai_provider_status
from services.savings_service import list_savings_goals

DISCRETIONARY_CATEGORIES = {'Shopping', 'Entertainment', 'Food'}
ESSENTIAL_CATEGORIES = {'Rent', 'Bills', 'Healthcare', 'Education', 'Transportation'}

ANALYZER_SYSTEM_PROMPT = (
    'You are FinMind AI, a careful personal finance analyst. '
    'Analyze ONLY the verified financial metrics provided in JSON. '
    'NEVER invent transactions, balances, categories, or debt values that are not in the input. '
    'Return valid JSON with keys: '
    '"executive_summary" (string, concise 2-3 sentences referencing actual numbers/currency) and '
    '"insights" (array of 2 to 4 objects, each with keys '
    '"type" (string), "title" (string), "description" (string), '
    '"severity" ("low"|"medium"|"high"), "recommendation" (string)).'
)


def utc_now():
    return datetime.now(timezone.utc)


def _prev_month(month_key):
    year, month = map(int, month_key.split('-'))
    if month == 1:
        return f'{year - 1:04d}-12'
    return f'{year:04d}-{month - 1:02d}'


def _round_num(val):
    num = float(val or 0)
    return round(num, 2) if not num.is_integer() else int(num)


def _fmt_money(amount, currency='INR'):
    val = _round_num(amount)
    symbols = {'INR': '₹', 'USD': '$', 'EUR': '€', 'GBP': '£'}
    sym = symbols.get(currency, f'{currency} ')
    return f'{sym}{val:,}'


def build_financial_snapshot(user_id, target_month=None):
    """
    Build an accurate, PII-free financial snapshot for the authenticated user
    directly from MongoDB collections (transactions, financial_profiles,
    savings_goals, user_settings).
    """
    db = get_db()
    all_tx = list(db.transactions.find({'user_id': user_id}))
    all_tx.sort(key=lambda t: str(t.get('date', '')), reverse=True)

    profile = db.financial_profiles.find_one({'user_id': user_id}) or {}
    settings = db.user_settings.find_one({'user_id': user_id}) or {}
    goals_data = list_savings_goals(user_id)

    currency = settings.get('currency') or profile.get('currency') or 'INR'
    month = (target_month or utc_now().strftime('%Y-%m')).strip()
    prev_month = _prev_month(month)

    month_tx = [t for t in all_tx if str(t.get('date', '')).startswith(month)]
    prev_tx = [t for t in all_tx if str(t.get('date', '')).startswith(prev_month)]

    # If target_month wasn't forced and current month has 0 entries but older months exist,
    # also expose latest_active_month so callers know where history sits without hiding current month.
    available_months = sorted({str(t.get('date', ''))[:7] for t in all_tx if len(str(t.get('date', ''))) >= 7})
    latest_active_month = available_months[-1] if available_months else None

    monthly_income_actual = sum(float(t.get('amount', 0) or 0) for t in month_tx if t.get('type') == 'income')
    monthly_expenses = sum(float(t.get('amount', 0) or 0) for t in month_tx if t.get('type') == 'expense')
    prev_monthly_income = sum(float(t.get('amount', 0) or 0) for t in prev_tx if t.get('type') == 'income')
    prev_monthly_expenses = sum(float(t.get('amount', 0) or 0) for t in prev_tx if t.get('type') == 'expense')

    profile_monthly_income = float(profile.get('monthly_income', 0) or 0)
    monthly_budget = float(profile.get('monthly_budget', 0) or 0)
    effective_income = monthly_income_actual if monthly_income_actual > 0 else profile_monthly_income

    cat_curr = defaultdict(float)
    for t in month_tx:
        if t.get('type') == 'expense':
            cat_curr[t.get('category') or 'Other Expenses'] += float(t.get('amount', 0) or 0)

    cat_prev = defaultdict(float)
    for t in prev_tx:
        if t.get('type') == 'expense':
            cat_prev[t.get('category') or 'Other Expenses'] += float(t.get('amount', 0) or 0)

    all_cats = set(cat_curr.keys()) | set(cat_prev.keys())
    category_comparisons = []
    for cat in all_cats:
        curr_amt = cat_curr.get(cat, 0.0)
        prev_amt = cat_prev.get(cat, 0.0)
        share_pct = round((curr_amt / monthly_expenses) * 100, 1) if monthly_expenses > 0 else 0.0
        if prev_amt > 0:
            mom_pct = round(((curr_amt - prev_amt) / prev_amt) * 100, 1)
        elif curr_amt > 0:
            mom_pct = None
        else:
            mom_pct = 0.0
        category_comparisons.append({
            'category': cat,
            'current': _round_num(curr_amt),
            'previous': _round_num(prev_amt),
            'share_pct': share_pct,
            'mom_change_pct': mom_pct,
        })
    category_comparisons.sort(key=lambda item: (-item['current'], -item['previous'], item['category']))

    # Historical 6-month aggregates
    month_buckets = defaultdict(lambda: {'income': 0.0, 'expenses': 0.0, 'categories': defaultdict(float)})
    for t in all_tx:
        date_str = str(t.get('date', ''))
        if len(date_str) < 7:
            continue
        m_key = date_str[:7]
        amt = float(t.get('amount', 0) or 0)
        if t.get('type') == 'income':
            month_buckets[m_key]['income'] += amt
        elif t.get('type') == 'expense':
            month_buckets[m_key]['expenses'] += amt
            month_buckets[m_key]['categories'][t.get('category') or 'Other Expenses'] += amt

    monthly_history = []
    for m_key in sorted(month_buckets.keys())[-6:]:
        bucket = month_buckets[m_key]
        monthly_history.append({
            'month': m_key,
            'income': _round_num(bucket['income']),
            'expenses': _round_num(bucket['expenses']),
            'net_savings': _round_num(bucket['income'] - bucket['expenses']),
            'categories': {k: _round_num(v) for k, v in bucket['categories'].items()},
        })

    expense_mom_change_pct = (
        round(((monthly_expenses - prev_monthly_expenses) / prev_monthly_expenses) * 100, 1)
        if prev_monthly_expenses > 0
        else None
    )
    budget_utilization_pct = (
        round((monthly_expenses / monthly_budget) * 100, 1)
        if monthly_budget > 0
        else None
    )
    savings_rate_pct = (
        round(((effective_income - monthly_expenses) / effective_income) * 100, 1)
        if effective_income > 0
        else None
    )

    unusual_increases = [
        item for item in category_comparisons
        if item['mom_change_pct'] is not None and item['mom_change_pct'] >= 20 and item['current'] >= 500
    ]
    discretionary_total = sum(cat_curr.get(c, 0.0) for c in DISCRETIONARY_CATEGORIES)
    essential_total = sum(cat_curr.get(c, 0.0) for c in ESSENTIAL_CATEGORIES)

    all_time_income = sum(float(t.get('amount', 0) or 0) for t in all_tx if t.get('type') == 'income')
    all_time_expenses = sum(float(t.get('amount', 0) or 0) for t in all_tx if t.get('type') == 'expense')

    sanitized_goals = [
        {
            'name': g['name'],
            'target_amount': g['target_amount'],
            'saved_amount': g['saved_amount'],
            'remaining_amount': g['remaining_amount'],
            'progress_pct': g['progress_pct'],
            'deadline': g['deadline'],
            'status': g['status'],
        }
        for g in goals_data['goals']
    ]

    recent_transactions = [
        {
            'type': t.get('type'),
            'title': t.get('title'),
            'amount': t.get('amount'),
            'category': t.get('category'),
            'date': t.get('date'),
        }
        for t in all_tx[:15]
    ]

    has_data = bool(
        len(all_tx) > 0
        or profile_monthly_income > 0
        or monthly_budget > 0
        or len(sanitized_goals) > 0
    )

    return {
        'has_data': has_data,
        'currency': currency,
        'month': month,
        'previous_month': prev_month,
        'latest_active_month': latest_active_month,
        'transaction_count': len(all_tx),
        'month_transaction_count': len(month_tx),
        'monthly_income_actual': _round_num(monthly_income_actual),
        'profile_monthly_income': _round_num(profile_monthly_income),
        'effective_income': _round_num(effective_income),
        'monthly_expenses': _round_num(monthly_expenses),
        'prev_monthly_income': _round_num(prev_monthly_income),
        'prev_monthly_expenses': _round_num(prev_monthly_expenses),
        'expense_mom_change_pct': expense_mom_change_pct,
        'available_balance': _round_num(effective_income - monthly_expenses),
        'monthly_budget': _round_num(monthly_budget),
        'monthly_remaining_budget': _round_num(monthly_budget - monthly_expenses) if monthly_budget > 0 else None,
        'budget_utilization_pct': budget_utilization_pct,
        'savings_rate_pct': savings_rate_pct,
        'all_time_income': _round_num(all_time_income),
        'all_time_expenses': _round_num(all_time_expenses),
        'discretionary_expenses': _round_num(discretionary_total),
        'essential_expenses': _round_num(essential_total),
        'category_totals': {k: _round_num(v) for k, v in cat_curr.items()},
        'category_comparisons': category_comparisons,
        'unusual_increases': unusual_increases,
        'monthly_history': monthly_history,
        'goals_summary': goals_data['summary'],
        'goals': sanitized_goals,
        'recent_transactions': recent_transactions,
    }


def _deterministic_insights(snapshot):
    """Build explainable insights strictly from observed snapshot metrics."""
    currency = snapshot['currency']
    insights = []
    comparisons = [c for c in snapshot['category_comparisons'] if c['current'] > 0]

    if comparisons:
        top = comparisons[0]
        insights.append({
            'type': 'highest_spending_category',
            'title': f"Top Spending: {top['category']}",
            'description': (
                f"{top['category']} is your highest expense category in {snapshot['month']} at "
                f"{_fmt_money(top['current'], currency)} ({top['share_pct']}% of monthly spending)."
            ),
            'severity': 'medium' if top['share_pct'] >= 35 else 'low',
            'recommendation': f"Review recurring {top['category']} entries and set a weekly cap if discretionary.",
        })

    for spike in snapshot['unusual_increases'][:2]:
        insights.append({
            'type': 'spending_spike',
            'title': f"{spike['category']} spending rose {spike['mom_change_pct']}%",
            'description': (
                f"You spent {spike['mom_change_pct']}% more on {spike['category']} in {snapshot['month']} "
                f"({_fmt_money(spike['current'], currency)}) compared to {snapshot['previous_month']} "
                f"({_fmt_money(spike['previous'], currency)})."
            ),
            'severity': 'high' if spike['mom_change_pct'] >= 40 else 'medium',
            'recommendation': f"Consider setting a weekly {spike['category']} limit to bring spend back near {_fmt_money(spike['previous'], currency)}.",
        })

    util = snapshot['budget_utilization_pct']
    if util is not None:
        if util > 100:
            over = snapshot['monthly_expenses'] - snapshot['monthly_budget']
            insights.append({
                'type': 'budget_utilization',
                'title': 'Monthly budget exceeded',
                'description': (
                    f"Spending of {_fmt_money(snapshot['monthly_expenses'], currency)} has reached {util}% "
                    f"of your {_fmt_money(snapshot['monthly_budget'], currency)} budget (over by {_fmt_money(over, currency)})."
                ),
                'severity': 'high',
                'recommendation': 'Pause non-essential purchases and shift variable categories down for the remainder of the month.',
            })
        elif util >= 80:
            insights.append({
                'type': 'budget_utilization',
                'title': f"Budget {util}% utilized",
                'description': (
                    f"You have used {util}% of your {_fmt_money(snapshot['monthly_budget'], currency)} monthly budget, "
                    f"leaving {_fmt_money(snapshot['monthly_remaining_budget'], currency)} remaining."
                ),
                'severity': 'medium',
                'recommendation': 'Monitor discretionary transactions closely until month-end.',
            })
        else:
            insights.append({
                'type': 'budget_utilization',
                'title': 'Budget utilization on track',
                'description': (
                    f"You have used {util}% of your {_fmt_money(snapshot['monthly_budget'], currency)} monthly budget "
                    f"with {_fmt_money(snapshot['monthly_remaining_budget'], currency)} remaining."
                ),
                'severity': 'low',
                'recommendation': 'Consider allocating unspent surplus toward an active savings goal.',
            })

    s_rate = snapshot['savings_rate_pct']
    if s_rate is not None:
        if s_rate < 10:
            insights.append({
                'type': 'savings_performance',
                'title': 'Low monthly savings rate',
                'description': (
                    f"Your savings rate for {snapshot['month']} is {s_rate}% based on "
                    f"{_fmt_money(snapshot['effective_income'], currency)} income and "
                    f"{_fmt_money(snapshot['monthly_expenses'], currency)} expenses."
                ),
                'severity': 'high' if s_rate <= 0 else 'medium',
                'recommendation': (
                    f"Trimming discretionary spend ({_fmt_money(snapshot['discretionary_expenses'], currency)}) "
                    'by 15-20% would directly improve your monthly cash cushion.'
                ),
            })
        else:
            insights.append({
                'type': 'savings_performance',
                'title': f"Healthy {s_rate}% savings rate",
                'description': (
                    f"You retained {_fmt_money(snapshot['available_balance'], currency)} ({s_rate}% of income) "
                    f"in {snapshot['month']}."
                ),
                'severity': 'low',
                'recommendation': 'Automate a recurring transfer to your top active savings goal right after income arrives.',
            })

    if not insights and snapshot['transaction_count'] > 0:
        insights.append({
            'type': 'historical_summary',
            'title': 'Historical activity detected',
            'description': (
                f"No transactions are logged yet for {snapshot['month']}, while your ledger holds "
                f"{snapshot['transaction_count']} transactions across prior months totaling "
                f"{_fmt_money(snapshot['all_time_expenses'], currency)} in expenses."
            ),
            'severity': 'low',
            'recommendation': f"Log {snapshot['month']} entries or analyze {snapshot['latest_active_month']} directly.",
        })

    if snapshot['monthly_expenses'] > 0:
        summary = (
            f"In {snapshot['month']}, verified expenses total {_fmt_money(snapshot['monthly_expenses'], currency)} "
            f"against {_fmt_money(snapshot['effective_income'], currency)} income"
            + (
                f" ({snapshot['expense_mom_change_pct']:+}% vs {snapshot['previous_month']})."
                if snapshot['expense_mom_change_pct'] is not None
                else '.'
            )
        )
    else:
        summary = (
            f"No expenses are recorded yet for {snapshot['month']}. "
            f"Your financial profile lists {_fmt_money(snapshot['effective_income'], currency)} monthly income "
            f"and {snapshot['goals_summary']['active_count']} active savings goal(s)."
        )

    return summary, insights


def _sanitize_llm_insights(raw_insights):
    valid = []
    allowed_sev = {'low', 'medium', 'high'}
    for item in raw_insights or []:
        if not isinstance(item, dict):
            continue
        title = str(item.get('title', '')).strip()
        desc = str(item.get('description', '')).strip()
        if not title or not desc:
            continue
        sev = str(item.get('severity', 'medium')).strip().lower()
        if sev not in allowed_sev:
            sev = 'medium'
        valid.append({
            'type': str(item.get('type', 'spending_analysis')).strip() or 'spending_analysis',
            'title': title[:140],
            'description': desc[:600],
            'severity': sev,
            'recommendation': str(item.get('recommendation', '')).strip()[:400],
        })
    return valid[:5]


def serialize_insight(doc):
    return {
        'id': str(doc['_id']),
        'user_id': doc['user_id'],
        'type': doc.get('type', 'spending_analysis'),
        'title': doc.get('title', ''),
        'description': doc.get('description', ''),
        'severity': doc.get('severity', 'medium'),
        'recommendation': doc.get('recommendation', ''),
        'month': doc.get('month', ''),
        'ai_source': doc.get('ai_source', 'statistical_engine'),
        'created_at': doc['created_at'].isoformat() if isinstance(doc.get('created_at'), datetime) else doc.get('created_at'),
    }


def analyze_user_finances(user_id, target_month=None):
    """Run financial analysis using real MongoDB records + configurable LLM reasoning."""
    snapshot = build_financial_snapshot(user_id, target_month=target_month)
    provider_status = get_ai_provider_status()

    if not snapshot['has_data']:
        return {
            'has_data': False,
            'month': snapshot['month'],
            'executive_summary': 'Add your monthly income, budget, or transactions to unlock personalized AI financial analysis.',
            'insights': [],
            'snapshot': snapshot,
            'ai_source': 'statistical_engine',
            'provider': provider_status,
            'llm_error': None,
        }

    base_summary, base_insights = _deterministic_insights(snapshot)
    executive_summary = base_summary
    final_insights = base_insights
    ai_source = 'statistical_engine'
    llm_error = None

    if provider_status['configured']:
        llm_payload = {
            'currency': snapshot['currency'],
            'month': snapshot['month'],
            'previous_month': snapshot['previous_month'],
            'effective_income': snapshot['effective_income'],
            'monthly_expenses': snapshot['monthly_expenses'],
            'prev_monthly_expenses': snapshot['prev_monthly_expenses'],
            'expense_mom_change_pct': snapshot['expense_mom_change_pct'],
            'monthly_budget': snapshot['monthly_budget'],
            'budget_utilization_pct': snapshot['budget_utilization_pct'],
            'savings_rate_pct': snapshot['savings_rate_pct'],
            'available_balance': snapshot['available_balance'],
            'category_comparisons': snapshot['category_comparisons'][:8],
            'unusual_increases': snapshot['unusual_increases'],
            'goals_summary': snapshot['goals_summary'],
            'monthly_history': snapshot['monthly_history'],
        }
        llm_json, _, llm_error = generate_structured_json(ANALYZER_SYSTEM_PROMPT, llm_payload)
        if llm_json:
            parsed_insights = _sanitize_llm_insights(llm_json.get('insights'))
            if parsed_insights:
                final_insights = parsed_insights
                ai_source = 'llm'
            if isinstance(llm_json.get('executive_summary'), str) and llm_json['executive_summary'].strip():
                executive_summary = llm_json['executive_summary'].strip()[:800]

    # Persist insights for this user & month cleanly (replace prior batch for same month)
    db = get_db()
    now = utc_now()
    db.ai_insights.delete_many({'user_id': user_id, 'month': snapshot['month']})
    stored = []
    for item in final_insights:
        doc = {
            'user_id': user_id,
            'type': item['type'],
            'title': item['title'],
            'description': item['description'],
            'severity': item['severity'],
            'recommendation': item.get('recommendation', ''),
            'month': snapshot['month'],
            'ai_source': ai_source,
            'created_at': now,
        }
        res = db.ai_insights.insert_one(doc)
        doc['_id'] = res.inserted_id
        stored.append(serialize_insight(doc))

    return {
        'has_data': True,
        'month': snapshot['month'],
        'executive_summary': executive_summary,
        'insights': stored,
        'snapshot': snapshot,
        'ai_source': ai_source,
        'provider': provider_status,
        'llm_error': llm_error,
    }


def list_user_insights(user_id, refresh=False, month=None):
    """Retrieve persisted AI insights for the authenticated user (optionally refreshing)."""
    if refresh:
        analysis = analyze_user_finances(user_id, target_month=month)
        return {
            'insights': analysis['insights'],
            'executive_summary': analysis['executive_summary'],
            'ai_source': analysis['ai_source'],
            'provider': analysis['provider'],
            'has_data': analysis['has_data'],
        }

    db = get_db()
    query = {'user_id': user_id}
    if month:
        query['month'] = month
    docs = list(db.ai_insights.find(query).sort([('created_at', DESCENDING)]).limit(20))

    if not docs:
        analysis = analyze_user_finances(user_id, target_month=month)
        return {
            'insights': analysis['insights'],
            'executive_summary': analysis['executive_summary'],
            'ai_source': analysis['ai_source'],
            'provider': analysis['provider'],
            'has_data': analysis['has_data'],
        }

    return {
        'insights': [serialize_insight(d) for d in docs],
        'executive_summary': '',
        'ai_source': docs[0].get('ai_source', 'statistical_engine'),
        'provider': get_ai_provider_status(),
        'has_data': True,
    }
