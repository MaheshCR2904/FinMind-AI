from datetime import datetime, timezone
from database.mongodb import get_db
from services.savings_service import list_savings_goals

SUPPORTED_CURRENCIES = {'INR', 'USD', 'EUR', 'GBP'}
SUPPORTED_THEMES = {'light', 'dark'}


def utc_now():
    return datetime.now(timezone.utc)


def _non_negative_num(val, field_name):
    if isinstance(val, bool):
        return None, f'{field_name} must be a valid non-negative number.'
    try:
        n = float(val)
    except (TypeError, ValueError):
        return None, f'{field_name} must be a valid number.'
    if n < 0:
        return None, f'{field_name} cannot be negative.'
    return round(n, 2) if not n.is_integer() else int(n), None


def serialize_profile(doc, metrics=None):
    monthly_income = doc.get('monthly_income', 0)
    monthly_budget = doc.get('monthly_budget', 0)
    available_budget = monthly_income - monthly_budget

    payload = {
        'id': str(doc['_id']),
        'user_id': doc['user_id'],
        'monthly_income': monthly_income,
        'monthly_budget': monthly_budget,
        'available_budget': available_budget,
        'currency': doc.get('currency', 'INR'),
        'essential_expenses': doc.get('essential_expenses', 0),
        'discretionary_expenses': doc.get('discretionary_expenses', 0),
        'financial_commitments': doc.get('financial_commitments', 0),
        'monthly_savings_allocation': doc.get('monthly_savings_allocation', 0),
        'existing_savings': doc.get('existing_savings', 0),
        'created_at': doc['created_at'].isoformat() if isinstance(doc.get('created_at'), datetime) else doc.get('created_at'),
        'updated_at': doc['updated_at'].isoformat() if isinstance(doc.get('updated_at'), datetime) else doc.get('updated_at'),
    }
    if metrics is not None:
        payload['summary'] = metrics
    return payload


def compute_user_financial_summary(user_id, profile_doc, month_prefix=None):
    """Compute real MongoDB-backed income, expenses, available balance, and remaining budget."""
    db = get_db()
    all_tx = list(db.transactions.find({'user_id': user_id}))

    total_income = sum(t.get('amount', 0) for t in all_tx if t.get('type') == 'income')
    total_expenses = sum(t.get('amount', 0) for t in all_tx if t.get('type') == 'expense')
    available_balance = total_income - total_expenses

    target_month = month_prefix or utc_now().strftime('%Y-%m')
    month_tx = [t for t in all_tx if str(t.get('date', '')).startswith(target_month)]
    monthly_income_actual = sum(t.get('amount', 0) for t in month_tx if t.get('type') == 'income')
    monthly_expenses = sum(t.get('amount', 0) for t in month_tx if t.get('type') == 'expense')

    monthly_budget = profile_doc.get('monthly_budget', 0) if profile_doc else 0
    monthly_remaining_budget = monthly_budget - monthly_expenses

    goals_data = list_savings_goals(user_id)

    return {
        'month': target_month,
        'total_income': total_income,
        'total_expenses': total_expenses,
        'available_balance': available_balance,
        'monthly_income_actual': monthly_income_actual,
        'monthly_expenses': monthly_expenses,
        'monthly_budget': monthly_budget,
        'monthly_remaining_budget': monthly_remaining_budget,
        'savings': goals_data['summary'],
    }


def get_or_create_profile(user_id, month_prefix=None):
    db = get_db()
    doc = db.financial_profiles.find_one({'user_id': user_id})
    if not doc:
        now = utc_now()
        doc = {
            'user_id': user_id,
            'monthly_income': 0,
            'monthly_budget': 0,
            'currency': 'INR',
            'essential_expenses': 0,
            'discretionary_expenses': 0,
            'financial_commitments': 0,
            'monthly_savings_allocation': 0,
            'existing_savings': 0,
            'created_at': now,
            'updated_at': now,
        }
        res = db.financial_profiles.insert_one(doc)
        doc['_id'] = res.inserted_id

    metrics = compute_user_financial_summary(user_id, doc, month_prefix=month_prefix)
    return serialize_profile(doc, metrics=metrics)


def upsert_financial_profile(user_id, data):
    updates = {}
    numeric_fields = {
        'monthly_income': 'Monthly income',
        'monthly_budget': 'Monthly budget',
        'essential_expenses': 'Essential expenses',
        'discretionary_expenses': 'Discretionary expenses',
        'financial_commitments': 'Financial commitments',
        'monthly_savings_allocation': 'Monthly savings allocation',
        'existing_savings': 'Existing savings',
    }

    for field, label in numeric_fields.items():
        if field in data:
            val, err = _non_negative_num(data[field], label)
            if err:
                return None, err, 400
            updates[field] = val

    if 'currency' in data:
        curr = str(data['currency']).strip().upper()
        if curr not in SUPPORTED_CURRENCIES:
            return None, 'Unsupported currency. Choose INR, USD, EUR, or GBP.', 400
        updates['currency'] = curr

    now = utc_now()
    updates['updated_at'] = now

    db = get_db()
    existing = db.financial_profiles.find_one({'user_id': user_id})
    if not existing:
        base_doc = {
            'user_id': user_id,
            'monthly_income': 0,
            'monthly_budget': 0,
            'currency': 'INR',
            'essential_expenses': 0,
            'discretionary_expenses': 0,
            'financial_commitments': 0,
            'monthly_savings_allocation': 0,
            'existing_savings': 0,
            'created_at': now,
            **updates,
        }
        res = db.financial_profiles.insert_one(base_doc)
        base_doc['_id'] = res.inserted_id
        doc = base_doc
    else:
        doc = db.financial_profiles.find_one_and_update(
            {'user_id': user_id},
            {'$set': updates},
            return_document=True,
        )

    metrics = compute_user_financial_summary(user_id, doc)
    return serialize_profile(doc, metrics=metrics), None, 200


def serialize_settings(doc):
    return {
        'id': str(doc['_id']),
        'user_id': doc['user_id'],
        'theme': doc.get('theme', 'light'),
        'notifications': bool(doc.get('notifications', True)),
        'currency': doc.get('currency', 'INR'),
        'language': doc.get('language', 'en'),
        'aiTone': doc.get('aiTone', 'Analytical & Concise'),
        'aiProactiveInsights': bool(doc.get('aiProactiveInsights', True)),
        'aiVoiceEnabled': bool(doc.get('aiVoiceEnabled', True)),
        'twoFactorEnabled': bool(doc.get('twoFactorEnabled', True)),
        'dataSharingAnalytics': bool(doc.get('dataSharingAnalytics', False)),
        'budgetThresholdAlert': doc.get('budgetThresholdAlert', 85),
        'updated_at': doc['updated_at'].isoformat() if isinstance(doc.get('updated_at'), datetime) else doc.get('updated_at'),
    }


def get_or_create_settings(user_id):
    db = get_db()
    doc = db.user_settings.find_one({'user_id': user_id})
    if not doc:
        now = utc_now()
        doc = {
            'user_id': user_id,
            'theme': 'light',
            'notifications': True,
            'currency': 'INR',
            'language': 'English (India)',
            'aiTone': 'Analytical & Concise',
            'aiProactiveInsights': True,
            'aiVoiceEnabled': True,
            'twoFactorEnabled': True,
            'dataSharingAnalytics': False,
            'budgetThresholdAlert': 85,
            'updated_at': now,
        }
        res = db.user_settings.insert_one(doc)
        doc['_id'] = res.inserted_id
    return serialize_settings(doc)


def upsert_user_settings(user_id, data):
    updates = {}

    if 'theme' in data:
        theme = str(data['theme']).strip().lower()
        if theme not in SUPPORTED_THEMES:
            return None, "Theme must be 'light' or 'dark'.", 400
        updates['theme'] = theme

    if 'currency' in data:
        curr = str(data['currency']).strip().upper()
        if curr not in SUPPORTED_CURRENCIES:
            return None, 'Unsupported currency.', 400
        updates['currency'] = curr

    if 'notifications' in data:
        updates['notifications'] = bool(data['notifications'])

    if 'language' in data:
        lang = str(data['language']).strip()
        if not lang or len(lang) > 50:
            return None, 'Invalid language value.', 400
        updates['language'] = lang

    for bool_key in ('aiProactiveInsights', 'aiVoiceEnabled', 'twoFactorEnabled', 'dataSharingAnalytics'):
        if bool_key in data:
            updates[bool_key] = bool(data[bool_key])

    if 'aiTone' in data:
        updates['aiTone'] = str(data['aiTone']).strip()[:80]

    if 'budgetThresholdAlert' in data:
        val, err = _non_negative_num(data['budgetThresholdAlert'], 'Budget threshold alert')
        if err:
            return None, err, 400
        updates['budgetThresholdAlert'] = min(100, val)

    updates['updated_at'] = utc_now()
    db = get_db()
    existing = db.user_settings.find_one({'user_id': user_id})
    if not existing:
        base_doc = {
            'user_id': user_id,
            'theme': 'light',
            'notifications': True,
            'currency': 'INR',
            'language': 'English (India)',
            'aiTone': 'Analytical & Concise',
            'aiProactiveInsights': True,
            'aiVoiceEnabled': True,
            'twoFactorEnabled': True,
            'dataSharingAnalytics': False,
            'budgetThresholdAlert': 85,
            **updates,
        }
        res = db.user_settings.insert_one(base_doc)
        base_doc['_id'] = res.inserted_id
        doc = base_doc
    else:
        doc = db.user_settings.find_one_and_update(
            {'user_id': user_id},
            {'$set': updates},
            return_document=True,
        )
    return serialize_settings(doc), None, 200
