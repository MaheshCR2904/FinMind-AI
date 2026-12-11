import statistics
from datetime import datetime, timezone

from pymongo import DESCENDING
from pymongo.errors import DuplicateKeyError

from database.mongodb import get_db
from middleware.auth_middleware import parse_object_id
from services.ai_analyzer_service import _fmt_money, build_financial_snapshot


def utc_now():
    return datetime.now(timezone.utc)


def serialize_alert(doc):
    return {
        'id': str(doc['_id']),
        'user_id': doc['user_id'],
        'type': doc.get('type', 'budget_alert'),
        'title': doc.get('title', ''),
        'description': doc.get('description', ''),
        'severity': doc.get('severity', 'medium'),
        'is_read': bool(doc.get('is_read', False)),
        'dedupe_key': doc.get('dedupe_key', ''),
        'created_at': doc['created_at'].isoformat() if isinstance(doc.get('created_at'), datetime) else doc.get('created_at'),
        'read_at': doc['read_at'].isoformat() if isinstance(doc.get('read_at'), datetime) else doc.get('read_at'),
    }


def _upsert_alert(db, user_id, dedupe_key, payload, now):
    """Insert or refresh alert by unique (user_id, dedupe_key) without resetting read status."""
    existing = db.financial_alerts.find_one({'user_id': user_id, 'dedupe_key': dedupe_key})
    if existing:
        db.financial_alerts.update_one(
            {'_id': existing['_id'], 'user_id': user_id},
            {
                '$set': {
                    'title': payload['title'],
                    'description': payload['description'],
                    'severity': payload['severity'],
                    'updated_at': now,
                }
            },
        )
        return

    try:
        db.financial_alerts.insert_one({
            'user_id': user_id,
            'dedupe_key': dedupe_key,
            'type': payload['type'],
            'title': payload['title'],
            'description': payload['description'],
            'severity': payload['severity'],
            'is_read': False,
            'read_at': None,
            'created_at': now,
            'updated_at': now,
        })
    except DuplicateKeyError:
        pass


def sync_and_list_alerts(user_id, target_month=None):
    """Generate real-data alerts (respecting notification prefs and deduplication) and list alert history."""
    db = get_db()
    settings_doc = db.user_settings.find_one({'user_id': user_id}) or {}
    notifications_enabled = settings_doc.get('notifications', True)

    if notifications_enabled:
        snapshot = build_financial_snapshot(user_id, target_month=target_month)
        currency = snapshot['currency']
        month = snapshot['month']
        now = utc_now()
        fmt = lambda v: _fmt_money(v, currency)

        # 1. Budget exhausted / exceeded alerts
        util = snapshot['budget_utilization_pct']
        if util is not None:
            if util > 100:
                _upsert_alert(
                    db,
                    user_id,
                    f'budget_exceeded_{month}',
                    {
                        'type': 'budget_exceeded',
                        'title': 'Monthly budget exceeded',
                        'description': (
                            f"Your {month} spending ({fmt(snapshot['monthly_expenses'])}) has exceeded your "
                            f"{fmt(snapshot['monthly_budget'])} budget ({util}% used)."
                        ),
                        'severity': 'high',
                    },
                    now,
                )
            elif util >= 85:
                _upsert_alert(
                    db,
                    user_id,
                    f'budget_near_limit_{month}',
                    {
                        'type': 'budget_near_limit',
                        'title': 'Monthly budget almost exhausted',
                        'description': (
                            f"You have used {util}% of your {fmt(snapshot['monthly_budget'])} monthly budget, "
                            f"leaving {fmt(snapshot['monthly_remaining_budget'])} remaining."
                        ),
                        'severity': 'medium',
                    },
                    now,
                )

        # 2. Significant category spending increases (>= 25% MoM)
        for inc in snapshot['unusual_increases']:
            if inc['mom_change_pct'] >= 25:
                _upsert_alert(
                    db,
                    user_id,
                    f"cat_spike_{month}_{inc['category'].lower().replace(' ', '_')}",
                    {
                        'type': 'spending_increase',
                        'title': f"{inc['category']} spending surged {inc['mom_change_pct']}%",
                        'description': (
                            f"{inc['category']} rose from {fmt(inc['previous'])} in {snapshot['previous_month']} "
                            f"to {fmt(inc['current'])} in {month}."
                        ),
                        'severity': 'high' if inc['mom_change_pct'] >= 50 else 'medium',
                    },
                    now,
                )

        # 3. Unusually high individual expense detection
        month_expenses = [
            t for t in db.transactions.find({'user_id': user_id, 'type': 'expense'})
            if str(t.get('date', '')).startswith(month)
        ]
        if len(month_expenses) >= 3:
            amounts = [float(t.get('amount', 0) or 0) for t in month_expenses]
            avg_amt = statistics.mean(amounts)
            for tx in month_expenses:
                amt = float(tx.get('amount', 0) or 0)
                if amt >= avg_amt * 2.2 and amt >= 2000:
                    _upsert_alert(
                        db,
                        user_id,
                        f"high_tx_{tx.get('_id')}",
                        {
                            'type': 'unusual_expense',
                            'title': f"Unusually high expense: {tx.get('title', 'Expense')}",
                            'description': (
                                f"{tx.get('title')} ({fmt(amt)} in {tx.get('category')}) is more than 2x your "
                                f"average {month} transaction size ({fmt(avg_amt)})."
                            ),
                            'severity': 'medium',
                        },
                        now,
                    )

        # 4. Savings goal deadlines approaching & completed goals
        goal_docs = list(db.savings_goals.find({'user_id': user_id}))
        today_date = now.date()
        for g in goal_docs:
            gid = str(g['_id'])
            name = g.get('name', 'Savings Goal')
            status = g.get('status', 'active')
            target = float(g.get('target_amount', 0) or 0)
            saved = float(g.get('saved_amount', 0) or 0)
            if status == 'completed' or (target > 0 and saved >= target):
                _upsert_alert(
                    db,
                    user_id,
                    f'goal_achieved_{gid}',
                    {
                        'type': 'goal_achieved',
                        'title': f'Savings goal achieved: {name}',
                        'description': f'Congratulations! You reached your {fmt(target)} target for "{name}".',
                        'severity': 'low',
                    },
                    now,
                )
            elif g.get('deadline'):
                try:
                    due = datetime.strptime(str(g['deadline']), '%Y-%m-%d').date()
                    days_left = (due - today_date).days
                    if 0 <= days_left <= 30 and target > saved:
                        _upsert_alert(
                            db,
                            user_id,
                            f'goal_deadline_{gid}_{due.isoformat()}',
                            {
                                'type': 'goal_deadline',
                                'title': f'Goal deadline approaching: {name}',
                                'description': (
                                    f'"{name}" is due in {days_left} day(s) ({due.isoformat()}) with '
                                    f'{fmt(target - saved)} remaining.'
                                ),
                                'severity': 'medium' if days_left > 7 else 'high',
                            },
                            now,
                        )
                except ValueError:
                    pass

    docs = list(db.financial_alerts.find({'user_id': user_id}).sort([('created_at', DESCENDING)]).limit(30))
    alerts = [serialize_alert(d) for d in docs]
    unread_count = sum(1 for a in alerts if not a['is_read'])
    return {
        'alerts': alerts,
        'unread_count': unread_count,
        'notifications_enabled': bool(notifications_enabled),
    }


def mark_alert_read(user_id, alert_id):
    """Mark a specific alert owned by the authenticated user as read."""
    oid, _ = parse_object_id(alert_id)
    if not oid:
        return None, 'Invalid alert ID.', 400

    db = get_db()
    updated = db.financial_alerts.find_one_and_update(
        {'_id': oid, 'user_id': user_id},
        {'$set': {'is_read': True, 'read_at': utc_now()}},
        return_document=True,
    )
    if not updated:
        return None, 'Alert not found.', 404
    return serialize_alert(updated), None, 200
