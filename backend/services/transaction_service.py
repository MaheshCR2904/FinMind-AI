import re
from datetime import datetime, timezone
from pymongo import ASCENDING, DESCENDING
from database.mongodb import get_db
from middleware.auth_middleware import parse_object_id

INCOME_CATEGORIES = [
    'Salary',
    'Freelancing',
    'Business',
    'Investments',
    'Other Income',
    'Other',
]

EXPENSE_CATEGORIES = [
    'Food',
    'Transportation',
    'Travel',
    'Shopping',
    'Education',
    'Healthcare',
    'Entertainment',
    'Bills',
    'Rent',
    'Savings',
    'Other Expenses',
    'Other',
]

VALID_TYPES = {'income', 'expense'}


def utc_now():
    return datetime.now(timezone.utc)


def serialize_transaction(doc):
    return {
        'id': str(doc['_id']),
        'user_id': doc['user_id'],
        'type': doc['type'],
        'title': doc['title'],
        'amount': doc['amount'],
        'category': doc['category'],
        'description': doc.get('description', ''),
        'notes': doc.get('description', ''),
        'paymentMethod': doc.get('payment_method', 'UPI'),
        'date': doc['date'],
        'created_at': doc['created_at'].isoformat() if isinstance(doc.get('created_at'), datetime) else doc.get('created_at'),
        'updated_at': doc['updated_at'].isoformat() if isinstance(doc.get('updated_at'), datetime) else doc.get('updated_at'),
    }


def _validate_date(date_str):
    if not isinstance(date_str, str) or not re.match(r'^\d{4}-\d{2}-\d{2}$', date_str.strip()):
        return None, 'Date must be in YYYY-MM-DD format.'
    try:
        datetime.strptime(date_str.strip(), '%Y-%m-%d')
        return date_str.strip(), None
    except ValueError:
        return None, 'Please provide a valid calendar date.'


def _validate_amount(raw_amount):
    if isinstance(raw_amount, bool):
        return None, 'Amount must be a positive number.'
    try:
        amount = float(raw_amount)
    except (TypeError, ValueError):
        return None, 'Amount must be a valid number.'
    if amount <= 0 or amount > 100_000_000:
        return None, 'Amount must be greater than 0.'
    return round(amount, 2) if not amount.is_integer() else int(amount), None


def _validate_transaction_payload(data, partial=False):
    cleaned = {}

    if not partial or 'type' in data:
        tx_type = str(data.get('type', '')).strip().lower()
        if tx_type not in VALID_TYPES:
            return None, "Transaction type must be 'income' or 'expense'."
        cleaned['type'] = tx_type

    if not partial or 'title' in data:
        title = data.get('title')
        if not isinstance(title, str) or not title.strip():
            return None, 'Transaction title is required.'
        if len(title.strip()) > 120:
            return None, 'Transaction title must be 120 characters or fewer.'
        cleaned['title'] = title.strip()

    if not partial or 'amount' in data:
        amount, amt_err = _validate_amount(data.get('amount'))
        if amt_err:
            return None, amt_err
        cleaned['amount'] = amount

    if not partial or 'category' in data:
        category = data.get('category')
        if not isinstance(category, str) or not category.strip():
            return None, 'Transaction category is required.'
        cleaned['category'] = category.strip()[:60]

    if not partial or 'date' in data:
        valid_date, date_err = _validate_date(data.get('date'))
        if date_err:
            return None, date_err
        cleaned['date'] = valid_date

    if 'description' in data or 'notes' in data or not partial:
        desc = data.get('description') if 'description' in data else data.get('notes', '')
        cleaned['description'] = str(desc or '').strip()[:400]

    if 'payment_method' in data or 'paymentMethod' in data or not partial:
        pm = data.get('payment_method') or data.get('paymentMethod') or 'UPI'
        cleaned['payment_method'] = str(pm).strip()[:50]

    return cleaned, None


def list_transactions(user_id, filters=None):
    filters = filters or {}
    db = get_db()
    query = {'user_id': user_id}

    tx_type = str(filters.get('type', '')).strip().lower()
    if tx_type in VALID_TYPES:
        query['type'] = tx_type

    category = str(filters.get('category', '')).strip()
    if category and category.lower() != 'all':
        query['category'] = category

    date_from = str(filters.get('date_from', '')).strip()
    date_to = str(filters.get('date_to', '')).strip()
    if date_from or date_to:
        date_range = {}
        if date_from:
            date_range['$gte'] = date_from
        if date_to:
            date_range['$lte'] = date_to
        query['date'] = date_range

    search = str(filters.get('search', '')).strip()
    if search:
        safe_pattern = re.escape(search)
        query['$or'] = [
            {'title': {'$regex': safe_pattern, '$options': 'i'}},
            {'category': {'$regex': safe_pattern, '$options': 'i'}},
            {'description': {'$regex': safe_pattern, '$options': 'i'}},
        ]

    sort_by = filters.get('sort_by', 'date')
    if sort_by not in {'date', 'amount', 'created_at'}:
        sort_by = 'date'
    sort_dir = ASCENDING if str(filters.get('sort_order', 'desc')).lower() == 'asc' else DESCENDING

    try:
        page = max(1, int(filters.get('page', 1)))
    except (TypeError, ValueError):
        page = 1
    try:
        limit = min(500, max(1, int(filters.get('limit', 200))))
    except (TypeError, ValueError):
        limit = 200

    skip = (page - 1) * limit
    total = db.transactions.count_documents(query)
    cursor = (
        db.transactions.find(query)
        .sort([(sort_by, sort_dir), ('created_at', DESCENDING)])
        .skip(skip)
        .limit(limit)
    )
    items = [serialize_transaction(doc) for doc in cursor]

    return {
        'transactions': items,
        'total': total,
        'page': page,
        'limit': limit,
    }


def create_transaction(user_id, data):
    cleaned, err = _validate_transaction_payload(data, partial=False)
    if err:
        return None, err, 400

    now = utc_now()
    doc = {
        'user_id': user_id,
        **cleaned,
        'created_at': now,
        'updated_at': now,
    }
    db = get_db()
    result = db.transactions.insert_one(doc)
    doc['_id'] = result.inserted_id
    return serialize_transaction(doc), None, 201


def get_transaction_by_id(user_id, tx_id):
    oid, err_resp = parse_object_id(tx_id)
    if err_resp:
        return None, err_resp[0].get_json()['message'], err_resp[1]

    db = get_db()
    doc = db.transactions.find_one({'_id': oid, 'user_id': user_id})
    if not doc:
        return None, 'Transaction not found.', 404
    return serialize_transaction(doc), None, 200


def update_transaction(user_id, tx_id, data):
    oid, err_resp = parse_object_id(tx_id)
    if err_resp:
        return None, err_resp[0].get_json()['message'], err_resp[1]

    cleaned, err = _validate_transaction_payload(data, partial=True)
    if err:
        return None, err, 400
    if not cleaned:
        return None, 'No valid fields provided for update.', 400

    cleaned['updated_at'] = utc_now()
    db = get_db()
    updated = db.transactions.find_one_and_update(
        {'_id': oid, 'user_id': user_id},
        {'$set': cleaned},
        return_document=True,
    )
    if not updated:
        return None, 'Transaction not found.', 404
    return serialize_transaction(updated), None, 200


def delete_transaction(user_id, tx_id):
    oid, err_resp = parse_object_id(tx_id)
    if err_resp:
        return False, err_resp[0].get_json()['message'], err_resp[1]

    db = get_db()
    res = db.transactions.delete_one({'_id': oid, 'user_id': user_id})
    if res.deleted_count == 0:
        return False, 'Transaction not found.', 404
    return True, None, 200
