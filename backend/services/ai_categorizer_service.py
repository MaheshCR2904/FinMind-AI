import re

from database.mongodb import get_db
from services.ai_provider import generate_structured_json, get_ai_provider_status
from services.transaction_service import EXPENSE_CATEGORIES, INCOME_CATEGORIES

EXPENSE_RULES = [
    ('Food', ['swiggy', 'zomato', 'food', 'dinner', 'lunch', 'breakfast', 'coffee', 'cafe', 'restaurant', 'grocery', 'groceries', 'blinkit', 'zepto', 'bigbasket', 'fresh basket', 'milk', 'bakery', 'pizza', 'burger', 'tea']),
    ('Transportation', ['petrol', 'diesel', 'fuel', 'uber', 'ola', 'rapido', 'metro', 'bus', 'train', 'flight', 'cab', 'auto', 'parking', 'toll', 'commute', 'travel', 'fastag']),
    ('Shopping', ['amazon', 'flipkart', 'myntra', 'ajio', 'shopping', 'mall', 'apparel', 'clothes', 'shoes', 'footwear', 'electronics', 'gadget', 'store']),
    ('Bills', ['electricity', 'bill', 'internet', 'wifi', 'broadband', 'jio', 'airtel', 'water', 'gas', 'recharge', 'mobile', 'utility', 'dth', 'subscription']),
    ('Rent', ['rent', 'lease', 'landlord', 'hostel', 'pg ', 'apartment', 'housing', 'maintenance']),
    ('Education', ['course', 'udemy', 'coursera', 'tuition', 'college', 'school', 'book', 'exam', 'upskill', 'certification', 'workshop']),
    ('Healthcare', ['pharmacy', 'medical', 'medicine', 'hospital', 'doctor', 'clinic', 'apollo', '1mg', 'pharmeasy', 'health', 'dental', 'lab test']),
    ('Entertainment', ['movie', 'netflix', 'prime video', 'spotify', 'hotstar', 'pvr', 'inox', 'game', 'concert', 'outing', 'cinema']),
]

INCOME_RULES = [
    ('Salary', ['salary', 'payroll', 'stipend', 'wages', 'paycheck', 'bonus']),
    ('Freelancing', ['freelance', 'consulting', 'client', 'contract', 'gig', 'invoice']),
    ('Business', ['business', 'sales', 'revenue', 'shop', 'merchant', 'store payout']),
    ('Investments', ['dividend', 'interest', 'mutual fund', 'sip', 'stock', 'profit', 'fd', 'redemption']),
]


def _rule_based_suggest(description, tx_type='expense', user_id=None):
    text = str(description or '').strip().lower()
    allowed = sorted(INCOME_CATEGORIES if tx_type == 'income' else EXPENSE_CATEGORIES)
    default_cat = 'Other Income' if tx_type == 'income' else 'Other Expenses'

    # 1. Check user's own historical transactions for an exact/partial match
    if user_id and text:
        db = get_db()
        past = list(db.transactions.find({'user_id': user_id, 'type': tx_type}))
        for item in past:
            past_title = str(item.get('title', '')).strip().lower()
            if past_title and (past_title in text or text in past_title):
                cat = item.get('category')
                if cat in allowed:
                    return {
                        'suggested_category': cat,
                        'confidence': 0.9,
                        'reason': f'Matched your previous "{item.get("title")}" transaction.',
                    }

    # 2. Keyword matching against common Indian & global merchants/descriptions
    rules = INCOME_RULES if tx_type == 'income' else EXPENSE_RULES
    for category, keywords in rules:
        for kw in keywords:
            if re.search(rf'\b{re.escape(kw.strip())}', text):
                return {
                    'suggested_category': category,
                    'confidence': 0.88,
                    'reason': f'Detected "{kw.strip()}" keyword in description.',
                }

    return {
        'suggested_category': default_cat,
        'confidence': 0.45,
        'reason': f'No specific merchant keyword found; defaulted to {default_cat}.',
    }


def categorize_expense_text(user_id, description, tx_type='expense', amount=None):
    """Suggest an existing FinMind category for a transaction description without mutating data."""
    clean_desc = str(description or '').strip()
    if not clean_desc:
        return None, 'Description is required for categorization.', 400
    if tx_type not in ('expense', 'income'):
        return None, 'Transaction type must be expense or income.', 400

    allowed = sorted(INCOME_CATEGORIES if tx_type == 'income' else EXPENSE_CATEGORIES)
    provider_status = get_ai_provider_status()

    # Deterministic baseline first
    baseline = _rule_based_suggest(clean_desc, tx_type=tx_type, user_id=user_id)
    ai_source = 'statistical_engine'

    if provider_status['configured']:
        system_prompt = (
            'You are a financial transaction classifier. '
            f'Choose EXACTLY one category from this allowed list: {allowed}. '
            'Return valid JSON with keys: "category" (exact string from allowed list), '
            '"confidence" (float 0..1), and "reason" (short 1-sentence explanation).'
        )
        llm_json, _, _ = generate_structured_json(
            system_prompt,
            {'description': clean_desc, 'type': tx_type, 'amount': amount},
            temperature=0.1,
        )
        if llm_json and llm_json.get('category') in allowed:
            conf = llm_json.get('confidence', 0.85)
            try:
                conf = max(0.0, min(1.0, round(float(conf), 2)))
            except (TypeError, ValueError):
                conf = 0.85
            baseline = {
                'suggested_category': llm_json['category'],
                'confidence': conf,
                'reason': str(llm_json.get('reason', 'Classified by AI model.')).strip()[:200],
            }
            ai_source = 'llm'

    return {
        'description': clean_desc,
        'type': tx_type,
        'suggested_category': baseline['suggested_category'],
        'confidence': baseline['confidence'],
        'reason': baseline['reason'],
        'allowed_categories': allowed,
        'ai_source': ai_source,
        'provider': provider_status,
    }, None, 200
