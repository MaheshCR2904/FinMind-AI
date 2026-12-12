"""Normalize and idempotently synchronize Account Aggregator FI transactions into MongoDB."""

from database.mongodb import get_db
from services.statement_import.duplicate_detector import find_duplicate_transaction
from services.statement_import.statement_normalizer import normalize_transaction_row
from services.transaction_service import create_transaction


def sync_provider_transactions(user_id, account_doc, fi_payload):
    """
    Validate, normalize, deduplicate, categorize, and store AA transactions into db.transactions.
    Never creates duplicates on repeated syncs and never overwrites user-edited categories.
    """
    db = get_db()
    account_id = str(account_doc['_id'])
    raw_items = fi_payload.get('transactions') or []
    existing_docs = list(db.transactions.find({'user_id': user_id}))

    inserted = []
    skipped_duplicates = 0
    failed = 0

    for item in raw_items:
        norm, err = normalize_transaction_row(
            user_id=user_id,
            raw_date=item.get('transaction_date'),
            description=item.get('description'),
            amount=item.get('amount'),
            tx_type=item.get('type'),
            source='account_aggregator',
            source_account_id=account_id,
            external_transaction_id=item.get('external_transaction_id', ''),
            transaction_reference=item.get('transaction_reference', ''),
            merchant_name=item.get('merchant_name', ''),
            payment_method=item.get('mode') or 'Account Aggregator',
        )
        if err:
            failed += 1
            continue

        dup = find_duplicate_transaction(user_id, norm, existing_docs=existing_docs)
        if dup['is_duplicate']:
            skipped_duplicates += 1
            continue

        created, tx_err, _ = create_transaction(user_id, norm)
        if tx_err:
            failed += 1
            continue
        inserted.append(created)
        existing_docs.append({**norm, '_id': created['id']})

    return {
        'fetched_count': len(raw_items),
        'imported_count': len(inserted),
        'skipped_duplicates': skipped_duplicates,
        'failed_count': failed,
        'transactions': inserted,
    }
