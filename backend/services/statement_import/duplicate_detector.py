"""Reusable duplicate detection for Account Aggregator syncs and statement imports."""

import re

from database.mongodb import get_db


def _normalize_text(text):
    tokens = re.findall(r'[a-z0-9]+', str(text or '').lower())
    # Drop short noise tokens like 'upi', 'imps', 'neft' when comparing merchant similarity
    stop = {'upi', 'imps', 'neft', 'pos', 'txn', 'ref', 'sandbox'}
    meaningful = {t for t in tokens if len(t) > 2 and t not in stop}
    return meaningful or set(tokens)


def _titles_similar(title_a, title_b):
    set_a = _normalize_text(title_a)
    set_b = _normalize_text(title_b)
    if not set_a or not set_b:
        return False
    overlap = len(set_a & set_b)
    union = len(set_a | set_b)
    if union == 0:
        return False
    return (overlap / union) >= 0.45 or set_a.issubset(set_b) or set_b.issubset(set_a)


def find_duplicate_transaction(user_id, candidate, existing_docs=None):
    """
    Detect whether a candidate normalized transaction already exists for the user.
    Checks external_transaction_id first, then transaction_reference, then
    (date, amount, type) + merchant/title similarity.
    """
    if existing_docs is None:
        db = get_db()
        existing_docs = list(db.transactions.find({'user_id': user_id}))

    ext_id = str(candidate.get('external_transaction_id') or '').strip()
    tx_ref = str(candidate.get('transaction_reference') or '').strip()
    cand_date = str(candidate.get('date') or '').strip()
    cand_type = str(candidate.get('type') or '').strip().lower()
    cand_amt = float(candidate.get('amount') or 0)
    cand_title = str(candidate.get('title') or candidate.get('original_description') or '').strip()

    for existing in existing_docs:
        if ext_id and str(existing.get('external_transaction_id') or '').strip() == ext_id:
            return {
                'is_duplicate': True,
                'reason': f'Duplicate external transaction ID ({ext_id}).',
                'matched_id': str(existing.get('_id', '')),
                'user_modified_category': bool(existing.get('user_modified_category', False)),
            }

        if tx_ref and str(existing.get('transaction_reference') or '').strip() == tx_ref:
            return {
                'is_duplicate': True,
                'reason': f'Matches existing reference {tx_ref}.',
                'matched_id': str(existing.get('_id', '')),
                'user_modified_category': bool(existing.get('user_modified_category', False)),
            }

        ex_date = str(existing.get('date') or '').strip()
        ex_type = str(existing.get('type') or '').strip().lower()
        ex_amt = float(existing.get('amount') or 0)
        if ex_date == cand_date and ex_type == cand_type and abs(ex_amt - cand_amt) < 0.01:
            ex_title = str(existing.get('title') or existing.get('original_description') or '').strip()
            if _titles_similar(cand_title, ex_title):
                return {
                    'is_duplicate': True,
                    'reason': f'Matches "{ex_title}" ({existing.get("category")}) on {ex_date}.',
                    'matched_id': str(existing.get('_id', '')),
                    'user_modified_category': bool(existing.get('user_modified_category', False)),
                }

    return {
        'is_duplicate': False,
        'reason': '',
        'matched_id': None,
        'user_modified_category': False,
    }
