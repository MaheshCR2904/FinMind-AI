"""Bank statement upload, preview, error reporting, and confirmed import service."""

from datetime import datetime, timezone
import os
import re

from flask import current_app, has_app_context
from pymongo import DESCENDING

from config import Config
from database.mongodb import get_db
from middleware.auth_middleware import parse_object_id
from services.ai_alerts_service import sync_and_list_alerts
from services.ai_analyzer_service import analyze_user_finances
from services.transaction_service import create_transaction

from .csv_parser import parse_csv_statement
from .duplicate_detector import find_duplicate_transaction
from .pdf_parser import parse_pdf_statement
from .statement_normalizer import normalize_transaction_row

ALLOWED_EXTENSIONS = {'csv', 'pdf'}


def utc_now():
    return datetime.now(timezone.utc)


def _max_file_bytes():
    if has_app_context():
        return int(current_app.config.get('STATEMENT_MAX_FILE_BYTES', 5 * 1024 * 1024))
    return int(getattr(Config, 'STATEMENT_MAX_FILE_BYTES', 5 * 1024 * 1024))


def _sanitize_filename(filename):
    base = os.path.basename(str(filename or 'statement'))
    return re.sub(r'[^A-Za-z0-9._-]', '_', base)[:120]


def serialize_import_batch(doc, include_rows=True):
    payload = {
        'id': str(doc['_id']),
        'user_id': doc['user_id'],
        'filename': doc.get('filename', ''),
        'file_type': doc.get('file_type', ''),
        'bank_format': doc.get('bank_format', 'auto'),
        'status': doc.get('status', 'pending_review'),
        'summary': doc.get('summary', {}),
        'error_report': doc.get('error_report', []),
        'imported_count': doc.get('imported_count', 0),
        'created_at': doc['created_at'].isoformat() if isinstance(doc.get('created_at'), datetime) else doc.get('created_at'),
        'confirmed_at': doc['confirmed_at'].isoformat() if isinstance(doc.get('confirmed_at'), datetime) else doc.get('confirmed_at'),
    }
    if include_rows:
        payload['rows'] = doc.get('rows', [])
    return payload


def upload_and_parse_statement(user_id, file_storage, bank_format='auto'):
    """
    Validate uploaded CSV/PDF in memory (never storing raw statement files on disk),
    extract & normalize transactions, detect duplicates, and store preview batch.
    """
    if not file_storage or not file_storage.filename:
        return None, 'Please upload a CSV or PDF bank statement.', 400

    clean_name = _sanitize_filename(file_storage.filename)
    ext = clean_name.rsplit('.', 1)[-1].lower() if '.' in clean_name else ''
    if ext not in ALLOWED_EXTENSIONS:
        return None, 'Unsupported file type. Only CSV and PDF statements are accepted.', 400

    file_bytes = file_storage.read()
    if not file_bytes:
        return None, 'Uploaded statement file is empty.', 400
    if len(file_bytes) > _max_file_bytes():
        return None, f'File exceeds maximum allowed size ({_max_file_bytes() // (1024 * 1024)} MB).', 400

    if ext == 'csv':
        raw_rows, parse_errors, parse_meta = parse_csv_statement(file_bytes, bank_format=bank_format)
    else:
        raw_rows, parse_errors, parse_meta = parse_pdf_statement(file_bytes, bank_format=bank_format)

    if not raw_rows and parse_errors:
        return None, parse_errors[0].get('error', 'Could not extract any valid transactions from file.'), 400
    if not raw_rows:
        return None, 'No transaction lines were detected in the uploaded statement.', 400

    db = get_db()
    existing_docs = list(db.transactions.find({'user_id': user_id}))

    preview_rows = []
    dup_count = 0
    review_count = 0
    for idx, raw in enumerate(raw_rows):
        norm, norm_err = normalize_transaction_row(
            user_id=user_id,
            raw_date=raw['date'],
            description=raw['description'],
            amount=raw['amount'],
            tx_type=raw['type'],
            source='statement_import',
            transaction_reference=raw.get('transaction_reference', ''),
            explicit_category=raw.get('explicit_category'),
            confidence_override=raw.get('parse_confidence'),
            payment_method='Bank Statement',
        )
        if norm_err:
            parse_errors.append({'row_number': raw.get('row_number', idx + 1), 'raw': str(raw.get('description', ''))[:120], 'error': norm_err})
            continue

        dup = find_duplicate_transaction(user_id, norm, existing_docs=existing_docs)
        if dup['is_duplicate']:
            dup_count += 1
        if norm['verification_status'] == 'needs_review':
            review_count += 1

        preview_rows.append({
            'row_id': f'row_{idx + 1}',
            'row_number': raw.get('row_number', idx + 1),
            'selected': not dup['is_duplicate'],
            'is_duplicate': dup['is_duplicate'],
            'duplicate_reason': dup['reason'],
            'requires_review': norm['verification_status'] == 'needs_review',
            'balance': raw.get('balance'),
            **norm,
        })

    ready_count = sum(1 for r in preview_rows if not r['is_duplicate'])
    now = utc_now()
    batch_doc = {
        'user_id': user_id,
        'filename': clean_name,
        'file_type': ext.upper(),
        'bank_format': str(bank_format or 'auto').lower(),
        'status': 'pending_review',
        'summary': {
            'total_detected': len(preview_rows),
            'ready_count': ready_count,
            'duplicate_count': dup_count,
            'needs_review_count': review_count,
            'failed_rows_count': len(parse_errors),
            **parse_meta,
        },
        'error_report': parse_errors[:100],
        'rows': preview_rows,
        'imported_count': 0,
        'created_at': now,
        'confirmed_at': None,
    }
    ins = db.statement_import_batches.insert_one(batch_doc)
    batch_doc['_id'] = ins.inserted_id
    return serialize_import_batch(batch_doc, include_rows=True), None, 201


def list_import_batches(user_id):
    db = get_db()
    docs = list(db.statement_import_batches.find({'user_id': user_id}).sort([('created_at', DESCENDING)]).limit(25))
    return [serialize_import_batch(d, include_rows=False) for d in docs]


def get_import_batch(user_id, import_id):
    oid, _ = parse_object_id(import_id)
    if not oid:
        return None, 'Invalid import batch ID.', 400
    db = get_db()
    doc = db.statement_import_batches.find_one({'_id': oid, 'user_id': user_id})
    if not doc:
        return None, 'Statement import batch not found.', 404
    return serialize_import_batch(doc, include_rows=True), None, 200


def confirm_statement_import(user_id, import_id, reviewed_rows=None):
    """Save user-confirmed/edited preview rows into MongoDB transactions and refresh AI analytics."""
    oid, _ = parse_object_id(import_id)
    if not oid:
        return None, 'Invalid import batch ID.', 400

    db = get_db()
    batch = db.statement_import_batches.find_one({'_id': oid, 'user_id': user_id})
    if not batch:
        return None, 'Statement import batch not found.', 404
    if batch.get('status') == 'imported':
        return None, 'This statement batch has already been confirmed and imported.', 409

    stored_rows = batch.get('rows', [])
    override_by_id = {}
    if isinstance(reviewed_rows, list):
        for r in reviewed_rows:
            if isinstance(r, dict) and r.get('row_id'):
                override_by_id[r['row_id']] = r

    existing_docs = list(db.transactions.find({'user_id': user_id}))
    imported = []
    skipped_duplicates = 0
    failed = []
    now = utc_now()

    for row in stored_rows:
        ov = override_by_id.get(row['row_id'], {})
        is_selected = ov.get('selected', row.get('selected', True))
        if not is_selected:
            continue

        edited_cat = ov.get('category') or row['category']
        user_edited = bool(ov.get('category') and ov.get('category') != row['category'])
        tx_payload = {
            'date': ov.get('date') or row['date'],
            'title': ov.get('title') or row['title'],
            'amount': ov.get('amount') if ov.get('amount') is not None else row['amount'],
            'type': ov.get('type') or row['type'],
            'category': edited_cat,
            'description': row.get('description', ''),
            'payment_method': row.get('payment_method', 'Bank Statement'),
            'source': 'statement_import',
            'source_account_id': '',
            'external_transaction_id': '',
            'transaction_reference': row.get('transaction_reference', ''),
            'merchant_name': row.get('merchant_name', ''),
            'original_description': row.get('original_description', ''),
            'confidence_score': 1.0 if user_edited else row.get('confidence_score', 0.8),
            'import_batch_id': str(oid),
            'verification_status': 'verified',
            'user_modified_category': user_edited,
        }

        dup = find_duplicate_transaction(user_id, tx_payload, existing_docs=existing_docs)
        if dup['is_duplicate']:
            skipped_duplicates += 1
            continue

        created, err, _status = create_transaction(user_id, tx_payload)
        if err:
            failed.append({'row_id': row['row_id'], 'error': err})
            continue
        imported.append(created)
        existing_docs.append({**tx_payload, '_id': created['id']})

        # Learn user-approved category override for future imports/syncs
        if user_edited and created.get('title'):
            mkey = re.sub(r'[^a-z0-9]+', ' ', created['title'].lower()).strip()[:80]
            if mkey:
                db.category_rules.update_one(
                    {'user_id': user_id, 'merchant_key': mkey},
                    {
                        '$set': {
                            'user_id': user_id,
                            'merchant_key': mkey,
                            'category': edited_cat,
                            'tx_type': created['type'],
                            'updated_at': now,
                        },
                        '$setOnInsert': {'created_at': now},
                    },
                    upsert=True,
                )

    updated_batch = db.statement_import_batches.find_one_and_update(
        {'_id': oid, 'user_id': user_id},
        {
            '$set': {
                'status': 'imported',
                'imported_count': len(imported),
                'confirmed_at': now,
            }
        },
        return_document=True,
    )

    if imported:
        try:
            analyze_user_finances(user_id)
            sync_and_list_alerts(user_id)
        except Exception:
            pass

    return {
        'batch': serialize_import_batch(updated_batch, include_rows=False),
        'imported_count': len(imported),
        'skipped_duplicates': skipped_duplicates,
        'failed': failed,
        'transactions': imported,
    }, None, 200


def delete_import_batch(user_id, import_id, purge_transactions=False):
    oid, _ = parse_object_id(import_id)
    if not oid:
        return False, 0, 'Invalid import batch ID.', 400
    db = get_db()
    res = db.statement_import_batches.delete_one({'_id': oid, 'user_id': user_id})
    if res.deleted_count == 0:
        return False, 0, 'Statement import batch not found.', 404

    purged = 0
    if purge_transactions:
        del_tx = db.transactions.delete_many({'user_id': user_id, 'import_batch_id': str(oid)})
        purged = del_tx.deleted_count
    return True, purged, None, 200
