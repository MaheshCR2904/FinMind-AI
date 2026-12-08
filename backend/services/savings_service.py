import re
from datetime import datetime, timezone
from pymongo import DESCENDING
from database.mongodb import get_db
from middleware.auth_middleware import parse_object_id


def utc_now():
    return datetime.now(timezone.utc)


def _num(val):
    if isinstance(val, bool):
        raise ValueError('Boolean is not a valid amount')
    n = float(val)
    return round(n, 2) if not n.is_integer() else int(n)


def serialize_goal(doc):
    target = float(doc.get('target_amount', 0) or 0)
    saved = float(doc.get('saved_amount', 0) or 0)
    remaining = max(0, target - saved)
    progress_pct = round((saved / target) * 100, 1) if target > 0 else 0
    return {
        'id': str(doc['_id']),
        'user_id': doc['user_id'],
        'name': doc['name'],
        'description': doc.get('description', ''),
        'target_amount': doc['target_amount'],
        'saved_amount': doc['saved_amount'],
        'remaining_amount': round(remaining, 2) if not remaining.is_integer() else int(remaining),
        'progress_pct': min(100, progress_pct),
        'deadline': doc.get('deadline', ''),
        'status': doc.get('status', 'active'),
        'created_at': doc['created_at'].isoformat() if isinstance(doc.get('created_at'), datetime) else doc.get('created_at'),
        'updated_at': doc['updated_at'].isoformat() if isinstance(doc.get('updated_at'), datetime) else doc.get('updated_at'),
    }


def _validate_deadline(deadline):
    if not deadline:
        return '', None
    if not isinstance(deadline, str) or not re.match(r'^\d{4}-\d{2}-\d{2}$', deadline.strip()):
        return None, 'Deadline must be in YYYY-MM-DD format.'
    try:
        datetime.strptime(deadline.strip(), '%Y-%m-%d')
        return deadline.strip(), None
    except ValueError:
        return None, 'Please provide a valid calendar deadline date.'


def list_savings_goals(user_id):
    db = get_db()
    docs = list(db.savings_goals.find({'user_id': user_id}).sort([('created_at', DESCENDING)]))
    goals = [serialize_goal(d) for d in docs]

    total_target = sum(g['target_amount'] for g in goals)
    total_saved = sum(g['saved_amount'] for g in goals)
    overall_pct = round((total_saved / total_target) * 100, 1) if total_target > 0 else 0

    return {
        'goals': goals,
        'summary': {
            'total_target': total_target,
            'total_saved': total_saved,
            'remaining_amount': max(0, total_target - total_saved),
            'overall_progress_pct': min(100, overall_pct),
            'active_count': sum(1 for g in goals if g['status'] == 'active'),
            'completed_count': sum(1 for g in goals if g['status'] == 'completed'),
        },
    }


def create_savings_goal(user_id, data):
    name = data.get('name')
    if not isinstance(name, str) or not name.strip():
        return None, 'Goal name is required.', 400
    if len(name.strip()) > 100:
        return None, 'Goal name must be 100 characters or fewer.', 400

    try:
        target_amount = _num(data.get('target_amount'))
    except (TypeError, ValueError):
        return None, 'Target amount must be a valid positive number.', 400
    if target_amount <= 0:
        return None, 'Target amount must be greater than 0.', 400

    raw_saved = data.get('saved_amount', 0)
    try:
        saved_amount = _num(raw_saved if raw_saved is not None else 0)
    except (TypeError, ValueError):
        return None, 'Saved amount must be a valid number.', 400
    if saved_amount < 0:
        return None, 'Saved amount cannot be negative.', 400
    if saved_amount > target_amount:
        return None, 'Saved amount cannot exceed target amount.', 400

    deadline, deadline_err = _validate_deadline(data.get('deadline', ''))
    if deadline_err:
        return None, deadline_err, 400

    status = 'completed' if saved_amount >= target_amount else 'active'
    now = utc_now()
    doc = {
        'user_id': user_id,
        'name': name.strip(),
        'description': str(data.get('description', '') or '').strip()[:300],
        'target_amount': target_amount,
        'saved_amount': saved_amount,
        'deadline': deadline,
        'status': status,
        'created_at': now,
        'updated_at': now,
    }
    db = get_db()
    res = db.savings_goals.insert_one(doc)
    doc['_id'] = res.inserted_id
    return serialize_goal(doc), None, 201


def get_savings_goal_by_id(user_id, goal_id):
    oid, err_resp = parse_object_id(goal_id)
    if err_resp:
        return None, err_resp[0].get_json()['message'], err_resp[1]

    db = get_db()
    doc = db.savings_goals.find_one({'_id': oid, 'user_id': user_id})
    if not doc:
        return None, 'Savings goal not found.', 404
    return serialize_goal(doc), None, 200


def update_savings_goal(user_id, goal_id, data):
    oid, err_resp = parse_object_id(goal_id)
    if err_resp:
        return None, err_resp[0].get_json()['message'], err_resp[1]

    db = get_db()
    existing = db.savings_goals.find_one({'_id': oid, 'user_id': user_id})
    if not existing:
        return None, 'Savings goal not found.', 404

    updates = {}
    if 'name' in data:
        if not isinstance(data['name'], str) or not data['name'].strip():
            return None, 'Goal name cannot be empty.', 400
        updates['name'] = data['name'].strip()[:100]

    if 'description' in data:
        updates['description'] = str(data['description'] or '').strip()[:300]

    target_amount = existing['target_amount']
    if 'target_amount' in data:
        try:
            target_amount = _num(data['target_amount'])
        except (TypeError, ValueError):
            return None, 'Target amount must be a valid positive number.', 400
        if target_amount <= 0:
            return None, 'Target amount must be greater than 0.', 400
        updates['target_amount'] = target_amount

    saved_amount = existing['saved_amount']
    if 'add_amount' in data and data['add_amount'] is not None:
        try:
            add_amt = _num(data['add_amount'])
        except (TypeError, ValueError):
            return None, 'Contribution amount must be a valid positive number.', 400
        if add_amt <= 0:
            return None, 'Contribution amount must be greater than 0.', 400
        saved_amount = saved_amount + add_amt
        updates['saved_amount'] = saved_amount
    elif 'saved_amount' in data:
        try:
            saved_amount = _num(data['saved_amount'])
        except (TypeError, ValueError):
            return None, 'Saved amount must be a valid number.', 400
        if saved_amount < 0:
            return None, 'Saved amount cannot be negative.', 400
        updates['saved_amount'] = saved_amount

    if saved_amount > target_amount:
        return None, 'Saved amount cannot exceed target amount.', 400

    if 'deadline' in data:
        deadline, deadline_err = _validate_deadline(data['deadline'])
        if deadline_err:
            return None, deadline_err, 400
        updates['deadline'] = deadline

    if 'status' in data and data['status'] in ('active', 'completed'):
        updates['status'] = data['status']
    else:
        updates['status'] = 'completed' if saved_amount >= target_amount else 'active'

    updates['updated_at'] = utc_now()
    updated = db.savings_goals.find_one_and_update(
        {'_id': oid, 'user_id': user_id},
        {'$set': updates},
        return_document=True,
    )
    return serialize_goal(updated), None, 200


def delete_savings_goal(user_id, goal_id):
    oid, err_resp = parse_object_id(goal_id)
    if err_resp:
        return False, err_resp[0].get_json()['message'], err_resp[1]

    db = get_db()
    res = db.savings_goals.delete_one({'_id': oid, 'user_id': user_id})
    if res.deleted_count == 0:
        return False, 'Savings goal not found.', 404
    return True, None, 200
