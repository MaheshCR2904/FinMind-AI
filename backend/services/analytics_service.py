from collections import defaultdict
from datetime import datetime, timezone
import re

from database.mongodb import get_db
from services.ai_analyzer_service import _round_num
from services.savings_service import list_savings_goals

VALID_GRANULARITIES = {'weekly', 'monthly', 'yearly'}
DATE_RE = re.compile(r'^\d{4}-\d{2}-\d{2}$')


def validate_date_range(start_date=None, end_date=None):
    """Validate optional YYYY-MM-DD filter bounds and ensure start <= end."""
    parsed_start = None
    parsed_end = None

    if start_date:
        if not isinstance(start_date, str) or not DATE_RE.match(start_date.strip()):
            return None, None, 'start_date must be in YYYY-MM-DD format.'
        try:
            parsed_start = datetime.strptime(start_date.strip(), '%Y-%m-%d').date()
        except ValueError:
            return None, None, 'start_date is not a valid calendar date.'

    if end_date:
        if not isinstance(end_date, str) or not DATE_RE.match(end_date.strip()):
            return None, None, 'end_date must be in YYYY-MM-DD format.'
        try:
            parsed_end = datetime.strptime(end_date.strip(), '%Y-%m-%d').date()
        except ValueError:
            return None, None, 'end_date is not a valid calendar date.'

    if parsed_start and parsed_end and parsed_start > parsed_end:
        return None, None, 'start_date cannot be after end_date.'

    return (
        parsed_start.isoformat() if parsed_start else None,
        parsed_end.isoformat() if parsed_end else None,
        None,
    )


def fetch_filtered_transactions(user_id, start_date=None, end_date=None, category=None):
    """Retrieve authenticated user transactions filtered safely in MongoDB."""
    db = get_db()
    query = {'user_id': user_id}
    if start_date or end_date:
        date_filter = {}
        if start_date:
            date_filter['$gte'] = start_date
        if end_date:
            date_filter['$lte'] = end_date
        query['date'] = date_filter
    if category and str(category).strip().lower() != 'all':
        query['category'] = str(category).strip()

    txs = list(db.transactions.find(query))
    txs.sort(key=lambda t: str(t.get('date', '')))
    return txs


def _period_bucket(date_str, granularity):
    try:
        dt = datetime.strptime(date_str[:10], '%Y-%m-%d').date()
    except (ValueError, TypeError):
        return 'unknown', 'Unknown'

    if granularity == 'weekly':
        iso_year, iso_week, _ = dt.isocalendar()
        key = f'{iso_year:04d}-W{iso_week:02d}'
        return key, f'W{iso_week:02d} {iso_year}'
    if granularity == 'yearly':
        key = f'{dt.year:04d}'
        return key, key
    key = f'{dt.year:04d}-{dt.month:02d}'
    return key, dt.strftime('%b %Y')


def _get_user_meta(user_id):
    db = get_db()
    profile = db.financial_profiles.find_one({'user_id': user_id}) or {}
    settings = db.user_settings.find_one({'user_id': user_id}) or {}
    currency = settings.get('currency') or profile.get('currency') or 'INR'
    return profile, settings, currency


def get_analytics_overview(user_id, start_date=None, end_date=None, category=None, granularity='monthly'):
    """Compute core KPIs, daily/monthly averages, budget utilization, and income distribution."""
    txs = fetch_filtered_transactions(user_id, start_date=start_date, end_date=end_date, category=category)
    profile, _, currency = _get_user_meta(user_id)
    goals_data = list_savings_goals(user_id)

    income_txs = [t for t in txs if t.get('type') == 'income']
    expense_txs = [t for t in txs if t.get('type') == 'expense']

    total_income = sum(float(t.get('amount', 0) or 0) for t in income_txs)
    total_expenses = sum(float(t.get('amount', 0) or 0) for t in expense_txs)
    net_savings = total_income - total_expenses
    savings_rate_pct = round((net_savings / total_income) * 100, 1) if total_income > 0 else 0.0

    # Day and month spans grounded in actual dates (or explicit filter bounds)
    all_dates = sorted(str(t.get('date', ''))[:10] for t in txs if len(str(t.get('date', ''))) >= 10)
    span_start = start_date or (all_dates[0] if all_dates else None)
    span_end = end_date or (all_dates[-1] if all_dates else None)

    day_count = 1
    if span_start and span_end:
        try:
            d1 = datetime.strptime(span_start, '%Y-%m-%d').date()
            d2 = datetime.strptime(span_end, '%Y-%m-%d').date()
            day_count = max(1, (d2 - d1).days + 1)
        except ValueError:
            day_count = max(1, len(set(all_dates)))

    active_months = {str(t.get('date', ''))[:7] for t in txs if len(str(t.get('date', ''))) >= 7}
    month_count = max(1, len(active_months))

    avg_daily_spending = round(total_expenses / day_count, 2) if total_expenses > 0 else 0
    avg_monthly_spending = round(total_expenses / month_count, 2) if total_expenses > 0 else 0

    cat_totals = defaultdict(float)
    for t in expense_txs:
        cat_totals[t.get('category') or 'Other Expenses'] += float(t.get('amount', 0) or 0)

    highest_category = None
    if cat_totals:
        top_cat, top_amt = max(cat_totals.items(), key=lambda item: item[1])
        highest_category = {
            'category': top_cat,
            'amount': _round_num(top_amt),
            'share_pct': round((top_amt / total_expenses) * 100, 1) if total_expenses > 0 else 0.0,
        }

    inc_totals = defaultdict(float)
    for t in income_txs:
        inc_totals[t.get('category') or 'Other Income'] += float(t.get('amount', 0) or 0)
    income_sources = [
        {
            'category': k,
            'amount': _round_num(v),
            'share_pct': round((v / total_income) * 100, 1) if total_income > 0 else 0.0,
        }
        for k, v in sorted(inc_totals.items(), key=lambda item: -item[1])
    ]

    monthly_budget = float(profile.get('monthly_budget', 0) or 0)
    # Budget utilization uses average monthly spend (for multi-month ranges) or single-month spend
    budget_basis = total_expenses if month_count == 1 else avg_monthly_spending
    budget_utilization_pct = round((budget_basis / monthly_budget) * 100, 1) if monthly_budget > 0 else None

    return {
        'has_data': bool(len(txs) > 0 or profile.get('monthly_income', 0) > 0 or goals_data['summary']['total_target'] > 0),
        'currency': currency,
        'granularity': granularity,
        'date_range': {'start_date': span_start, 'end_date': span_end},
        'transaction_count': len(txs),
        'total_income': _round_num(total_income),
        'total_expenses': _round_num(total_expenses),
        'net_savings': _round_num(net_savings),
        'savings_rate_pct': savings_rate_pct,
        'average_daily_spending': _round_num(avg_daily_spending),
        'average_monthly_spending': _round_num(avg_monthly_spending),
        'highest_spending_category': highest_category,
        'monthly_budget': _round_num(monthly_budget),
        'budget_utilization_pct': budget_utilization_pct,
        'savings_goal_completion_pct': goals_data['summary']['overall_progress_pct'],
        'goals_summary': goals_data['summary'],
        'income_sources': income_sources,
    }


def get_income_expenses_series(user_id, start_date=None, end_date=None, category=None, granularity='monthly'):
    """Aggregate income, expenses, monthly savings, and cumulative savings growth by period."""
    txs = fetch_filtered_transactions(user_id, start_date=start_date, end_date=end_date, category=category)
    profile, _, currency = _get_user_meta(user_id)
    monthly_budget = _round_num(profile.get('monthly_budget', 0) or 0)

    buckets = {}
    for t in txs:
        key, label = _period_bucket(str(t.get('date', '')), granularity)
        if key == 'unknown':
            continue
        if key not in buckets:
            buckets[key] = {'period': key, 'label': label, 'income': 0.0, 'expenses': 0.0}
        amt = float(t.get('amount', 0) or 0)
        if t.get('type') == 'income':
            buckets[key]['income'] += amt
        elif t.get('type') == 'expense':
            buckets[key]['expenses'] += amt

    series = []
    cumulative = 0.0
    savings_growth = []
    for key in sorted(buckets.keys()):
        b = buckets[key]
        net = b['income'] - b['expenses']
        cumulative += net
        series.append({
            'period': key,
            'label': b['label'],
            'income': _round_num(b['income']),
            'expenses': _round_num(b['expenses']),
            'net_savings': _round_num(net),
            'budget': monthly_budget if granularity == 'monthly' else None,
        })
        savings_growth.append({
            'period': key,
            'label': b['label'],
            'monthly_savings': _round_num(net),
            'cumulative_savings': _round_num(cumulative),
        })

    return {
        'currency': currency,
        'granularity': granularity,
        'series': series,
        'savings_growth': savings_growth,
    }


def get_category_breakdown(user_id, start_date=None, end_date=None, category=None):
    """Aggregate category-wise expense & income distributions plus budget-vs-actual comparison."""
    txs = fetch_filtered_transactions(user_id, start_date=start_date, end_date=end_date, category=category)
    profile, _, currency = _get_user_meta(user_id)

    expense_map = defaultdict(lambda: {'amount': 0.0, 'count': 0})
    income_map = defaultdict(lambda: {'amount': 0.0, 'count': 0})
    total_exp = 0.0
    total_inc = 0.0

    for t in txs:
        amt = float(t.get('amount', 0) or 0)
        cat = t.get('category') or ('Other Income' if t.get('type') == 'income' else 'Other Expenses')
        if t.get('type') == 'expense':
            expense_map[cat]['amount'] += amt
            expense_map[cat]['count'] += 1
            total_exp += amt
        elif t.get('type') == 'income':
            income_map[cat]['amount'] += amt
            income_map[cat]['count'] += 1
            total_inc += amt

    monthly_budget = float(profile.get('monthly_budget', 0) or 0)
    active_months = max(1, len({str(t.get('date', ''))[:7] for t in txs if len(str(t.get('date', ''))) >= 7}))
    period_budget = monthly_budget * active_months

    expense_categories = []
    for cat, info in sorted(expense_map.items(), key=lambda x: -x[1]['amount']):
        amt = info['amount']
        share = round((amt / total_exp) * 100, 1) if total_exp > 0 else 0.0
        target_cap = round((period_budget * (share / 100.0)), 2) if period_budget > 0 else 0.0
        expense_categories.append({
            'category': cat,
            'actual': _round_num(amt),
            'count': info['count'],
            'share_pct': share,
            'budget': _round_num(target_cap),
        })

    income_categories = [
        {
            'category': cat,
            'amount': _round_num(info['amount']),
            'count': info['count'],
            'share_pct': round((info['amount'] / total_inc) * 100, 1) if total_inc > 0 else 0.0,
        }
        for cat, info in sorted(income_map.items(), key=lambda x: -x[1]['amount'])
    ]

    return {
        'currency': currency,
        'total_expenses': _round_num(total_exp),
        'total_income': _round_num(total_inc),
        'expense_categories': expense_categories,
        'income_categories': income_categories,
    }


def get_spending_trends(user_id, start_date=None, end_date=None, category=None, granularity='monthly'):
    """Return daily expenditure timeline and historical period trend series."""
    txs = fetch_filtered_transactions(user_id, start_date=start_date, end_date=end_date, category=category)
    _, _, currency = _get_user_meta(user_id)

    daily = {}
    for t in txs:
        d_str = str(t.get('date', ''))[:10]
        if not DATE_RE.match(d_str):
            continue
        if d_str not in daily:
            daily[d_str] = {'date': d_str, 'expenses': 0.0, 'income': 0.0}
        amt = float(t.get('amount', 0) or 0)
        if t.get('type') == 'expense':
            daily[d_str]['expenses'] += amt
        elif t.get('type') == 'income':
            daily[d_str]['income'] += amt

    daily_trends = [
        {
            'date': k,
            'expenses': _round_num(daily[k]['expenses']),
            'income': _round_num(daily[k]['income']),
            'net': _round_num(daily[k]['income'] - daily[k]['expenses']),
        }
        for k in sorted(daily.keys())
    ]

    inc_exp = get_income_expenses_series(
        user_id,
        start_date=start_date,
        end_date=end_date,
        category=category,
        granularity=granularity,
    )

    return {
        'currency': currency,
        'granularity': granularity,
        'daily_trends': daily_trends,
        'historical_trends': inc_exp['series'],
    }
