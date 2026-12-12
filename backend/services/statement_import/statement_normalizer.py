"""Normalization, internal-transfer detection, and intelligent categorization for Connect & Imports."""

from datetime import datetime
import re

from database.mongodb import get_db
from services.ai_provider import generate_structured_json, get_ai_provider_status

SUPPORTED_CONNECT_EXPENSE_CATEGORIES = [
    'Food and Dining',
    'Groceries',
    'Transportation',
    'Shopping',
    'Entertainment',
    'Healthcare',
    'Education',
    'Housing',
    'Bills and Utilities',
    'Subscriptions',
    'Travel',
    'Other',
]

SUPPORTED_CONNECT_INCOME_CATEGORIES = [
    'Salary',
    'Freelance Income',
    'Investments',
    'Other Income',
]

SUPPORTED_TRANSFER_CATEGORIES = ['Transfers']

CATEGORY_RULES = [
    ('Groceries', ['instamart', 'blinkit', 'zepto', 'bigbasket', 'dmart', 'grocery', 'groceries', 'fresh basket', 'supermarket', 'ratnadeep', 'more store']),
    ('Food and Dining', ['swiggy', 'zomato', 'restaurant', 'cafe', 'coffee', 'starbucks', 'pizza', 'burger', 'bakery', 'dining', 'tiffin', 'food']),
    ('Subscriptions', ['netflix', 'spotify', 'prime video', 'hotstar', 'youtube premium', 'icloud', 'apple one', 'chatgpt', 'subscription', 'membership']),
    ('Housing', ['rent', 'landlord', 'housing', 'maintenance', 'apartment', 'lease', 'hostel', 'pg ']),
    ('Bills and Utilities', ['bescom', 'electricity', 'water bill', 'gas bill', 'broadband', 'fiber', 'airtel', 'jio', 'vi ', 'recharge', 'utility', 'dth', 'postpaid', 'wifi']),
    ('Transportation', ['uber', 'ola', 'rapido', 'metro', 'petrol', 'diesel', 'fuel', 'parking', 'fastag', 'toll', 'auto', 'cab', 'commute']),
    ('Travel', ['irctc', 'indigo', 'air india', 'flight', 'makemytrip', 'goibibo', 'hotel', 'train', 'airport', 'railway']),
    ('Shopping', ['amazon', 'flipkart', 'myntra', 'ajio', 'nykaa', 'mall', 'apparel', 'footwear', 'electronics', 'croma', 'store']),
    ('Healthcare', ['pharmacy', 'apollo', 'medplus', '1mg', 'pharmeasy', 'hospital', 'clinic', 'doctor', 'dental', 'lab', 'diagnostic']),
    ('Education', ['udemy', 'coursera', 'tuition', 'college', 'school', 'exam', 'course', 'book', 'certification']),
    ('Entertainment', ['pvr', 'inox', 'bookmyshow', 'movie', 'cinema', 'concert', 'gaming', 'steam']),
]

INCOME_CATEGORY_RULES = [
    ('Salary', ['salary', 'payroll', 'stipend', 'wages', 'bonus']),
    ('Freelance Income', ['freelance', 'consulting', 'client payout', 'invoice', 'upwork', 'fiverr']),
    ('Investments', ['dividend', 'interest', 'mutual fund', 'etf', 'zerodha', 'groww', 'fd credit', 'redemption']),
]

TRANSFER_PATTERNS = [
    'self transfer',
    'own account',
    'to self',
    'internal transfer',
    'cc bill pay',
    'credit card payment',
    'savings sweep',
    'account transfer self',
]


def parse_flexible_date(raw_date):
    """Parse common Indian and ISO bank statement dates into YYYY-MM-DD."""
    text = str(raw_date or '').strip()
    if not text:
        return None
    for fmt in ('%Y-%m-%d', '%d/%m/%Y', '%d-%m-%Y', '%d/%m/%y', '%d-%m-%y', '%d %b %Y', '%d-%b-%Y', '%d %B %Y', '%Y/%m/%d'):
        try:
            return datetime.strptime(text, fmt).date().isoformat()
        except ValueError:
            continue
    return None


def parse_positive_amount(raw_val):
    if raw_val is None or isinstance(raw_val, bool):
        return None
    cleaned = re.sub(r'[₹$,\s]', '', str(raw_val).strip())
    if not cleaned or cleaned in ('-', '--', 'NA', 'N/A'):
        return None
    try:
        val = abs(float(cleaned))
    except ValueError:
        return None
    if val <= 0 or val > 100_000_000:
        return None
    return round(val, 2) if not val.is_integer() else int(val)


def _merchant_key(text):
    return re.sub(r'[^a-z0-9]+', ' ', str(text or '').lower()).strip()[:80]


def _extract_clean_title(description, merchant_name=''):
    if merchant_name and str(merchant_name).strip():
        return str(merchant_name).strip()[:120]
    cleaned = re.sub(r'\[[^\]]+\]', '', str(description or ''))
    cleaned = re.sub(r'^(UPI|IMPS|NEFT|RTGS|POS)[/\-\s]+', '', cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r'\s+', ' ', cleaned).strip(' -/')
    return (cleaned or str(description or 'Bank Transaction'))[:120]


def _is_internal_transfer(description, merchant_name=''):
    combined = f'{description} {merchant_name}'.lower()
    return any(pat in combined for pat in TRANSFER_PATTERNS)


def categorize_with_confidence(user_id, description, tx_type, merchant_name='', explicit_category=None):
    """
    Determine transaction category + confidence_score using:
    1. Internal transfer check (prevents double-counting transfers as expenses)
    2. Explicit valid category if provided in CSV
    3. User's learned category_rules in MongoDB
    4. Merchant/description keyword rules
    5. Configured LLM classification fallback when available and low-rule confidence
    """
    if tx_type == 'transfer' or _is_internal_transfer(description, merchant_name):
        return 'transfer', 'Transfers', 0.94, 'Detected internal/self-account transfer.'

    if explicit_category:
        exp_clean = str(explicit_category).strip()
        if exp_clean:
            return tx_type, exp_clean, 0.96, 'Category read from statement column.'

    db = get_db()
    clean_title = _extract_clean_title(description, merchant_name)
    mkey = _merchant_key(clean_title)
    if user_id and mkey:
        learned = db.category_rules.find_one({'user_id': user_id, 'merchant_key': mkey})
        if learned and learned.get('category'):
            return tx_type, learned['category'], 0.95, 'Applied your previously confirmed category rule.'

    combined = f'{description} {merchant_name}'.lower()
    if tx_type == 'income':
        for cat, keywords in INCOME_CATEGORY_RULES:
            for kw in keywords:
                if kw in combined:
                    return 'income', cat, 0.9, f'Matched income indicator "{kw}".'
        return 'income', 'Other Income', 0.68, 'Defaulted income entry to Other Income.'

    for cat, keywords in CATEGORY_RULES:
        for kw in keywords:
            if kw in combined:
                return 'expense', cat, 0.89, f'Matched merchant/keyword "{kw.strip()}".'

    # Optional LLM fallback for ambiguous descriptions when an API key is configured
    status = get_ai_provider_status()
    if status['configured']:
        llm_json, _, _ = generate_structured_json(
            'Classify the bank transaction description into one allowed category. '
            f'Allowed: {SUPPORTED_CONNECT_EXPENSE_CATEGORIES}. '
            'Return JSON: {"category": string, "confidence": float 0..1, "reason": string}.',
            {'description': clean_title, 'type': tx_type},
            temperature=0.1,
        )
        if llm_json and llm_json.get('category') in SUPPORTED_CONNECT_EXPENSE_CATEGORIES:
            try:
                conf = max(0.5, min(0.95, round(float(llm_json.get('confidence', 0.8)), 2)))
            except (TypeError, ValueError):
                conf = 0.8
            return 'expense', llm_json['category'], conf, str(llm_json.get('reason', 'Classified by AI model.'))[:160]

    return 'expense', 'Other', 0.52, 'Low keyword match; flagged for optional review.'


def normalize_transaction_row(
    user_id,
    raw_date,
    description,
    amount,
    tx_type,
    source,
    source_account_id='',
    external_transaction_id='',
    transaction_reference='',
    merchant_name='',
    explicit_category=None,
    confidence_override=None,
    payment_method='Bank Sync',
    import_batch_id='',
):
    """Normalize a raw AA or parsed statement row into FinMind's extended transaction format."""
    norm_date = parse_flexible_date(raw_date)
    norm_amount = parse_positive_amount(amount)
    raw_desc = str(description or '').strip()
    if not norm_date or not norm_amount or not raw_desc:
        return None, 'Missing or invalid date, description, or positive amount.'

    raw_type = str(tx_type or 'expense').strip().lower()
    if raw_type in ('credit', 'cr', 'income', 'deposit'):
        base_type = 'income'
    elif raw_type in ('transfer', 'self'):
        base_type = 'transfer'
    else:
        base_type = 'expense'

    resolved_type, category, cat_conf, reason = categorize_with_confidence(
        user_id,
        raw_desc,
        base_type,
        merchant_name=merchant_name,
        explicit_category=explicit_category,
    )

    conf = float(confidence_override) if confidence_override is not None else cat_conf
    conf = max(0.0, min(1.0, round(min(conf, cat_conf) if confidence_override is not None else conf, 2)))
    verification_status = 'needs_review' if conf < 0.65 else 'verified'

    title = _extract_clean_title(raw_desc, merchant_name)
    return {
        'type': resolved_type,
        'title': title,
        'amount': norm_amount,
        'category': category,
        'description': raw_desc[:400],
        'payment_method': str(payment_method or 'Bank Sync')[:50],
        'date': norm_date,
        'source': source,
        'source_account_id': str(source_account_id or '')[:80],
        'external_transaction_id': str(external_transaction_id or '')[:120],
        'transaction_reference': str(transaction_reference or '')[:120],
        'merchant_name': str(merchant_name or '')[:120],
        'original_description': raw_desc[:400],
        'confidence_score': conf,
        'categorization_reason': reason,
        'import_batch_id': str(import_batch_id or '')[:80],
        'verification_status': verification_status,
        'user_modified_category': False,
    }, None
