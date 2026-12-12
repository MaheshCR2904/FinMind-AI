"""Account Aggregator consent lifecycle, connected accounts, and sync orchestration."""

from datetime import datetime, timedelta, timezone
import logging

from pymongo import DESCENDING

from database.mongodb import get_db
from middleware.auth_middleware import parse_object_id
from services.ai_alerts_service import sync_and_list_alerts
from services.ai_analyzer_service import analyze_user_finances

from .base_provider import AAProviderError
from .provider_factory import get_aa_provider, get_aa_readiness_status
from .transaction_mapper import sync_provider_transactions

logger = logging.getLogger('finmind.connect')

DEFAULT_DATA_CATEGORIES = ['PROFILE', 'SUMMARY', 'TRANSACTIONS']
DEFAULT_FREQUENCY = 'DAILY'


def utc_now():
    return datetime.now(timezone.utc)


def serialize_consent(doc):
    # Check dynamic expiry without modifying persisted state silently
    status = doc.get('status', 'PENDING')
    exp_val = doc.get('consent_expiry')
    if status == 'ACTIVE' and exp_val:
        try:
            exp_dt = datetime.fromisoformat(str(exp_val).replace('Z', '+00:00'))
            if exp_dt.date() < utc_now().date():
                status = 'EXPIRED'
        except ValueError:
            pass

    return {
        'id': str(doc['_id']),
        'user_id': doc['user_id'],
        'provider_id': doc.get('provider_id', 'aa_sandbox'),
        'provider_consent_id': doc.get('provider_consent_id', ''),
        'institution_id': doc.get('institution_id', ''),
        'institution_name': doc.get('institution_name', ''),
        'institution_code': doc.get('institution_code', ''),
        'purpose': doc.get('purpose', ''),
        'data_categories': doc.get('data_categories', DEFAULT_DATA_CATEGORIES),
        'frequency': doc.get('frequency', DEFAULT_FREQUENCY),
        'consent_start': doc.get('consent_start', ''),
        'consent_expiry': doc.get('consent_expiry', ''),
        'status': status,
        'is_simulated': bool(doc.get('is_simulated', True)),
        'revoked_at': doc['revoked_at'].isoformat() if isinstance(doc.get('revoked_at'), datetime) else doc.get('revoked_at'),
        'created_at': doc['created_at'].isoformat() if isinstance(doc.get('created_at'), datetime) else doc.get('created_at'),
        'updated_at': doc['updated_at'].isoformat() if isinstance(doc.get('updated_at'), datetime) else doc.get('updated_at'),
    }


def serialize_account(doc, consent_doc=None):
    return {
        'id': str(doc['_id']),
        'user_id': doc['user_id'],
        'provider_id': doc.get('provider_id', 'aa_sandbox'),
        'institution_id': doc.get('institution_id', ''),
        'institution_name': doc.get('institution_name', ''),
        'institution_code': doc.get('institution_code', ''),
        'masked_account_number': doc.get('masked_account_number', ''),
        'account_type': doc.get('account_type', 'SAVINGS'),
        'consent_id': doc.get('consent_id', ''),
        'status': doc.get('status', 'CONNECTED'),
        'is_simulated': bool(doc.get('is_simulated', True)),
        'last_synced_at': doc['last_synced_at'].isoformat() if isinstance(doc.get('last_synced_at'), datetime) else doc.get('last_synced_at'),
        'total_synced_transactions': doc.get('total_synced_transactions', 0),
        'consent': serialize_consent(consent_doc) if consent_doc else None,
        'created_at': doc['created_at'].isoformat() if isinstance(doc.get('created_at'), datetime) else doc.get('created_at'),
    }


def serialize_sync_log(doc):
    return {
        'id': str(doc['_id']),
        'account_id': doc.get('account_id', ''),
        'institution_name': doc.get('institution_name', ''),
        'status': doc.get('status', 'completed'),
        'is_simulated': bool(doc.get('is_simulated', True)),
        'fetched_count': doc.get('fetched_count', 0),
        'imported_count': doc.get('imported_count', 0),
        'skipped_duplicates': doc.get('skipped_duplicates', 0),
        'error_message': doc.get('error_message', ''),
        'started_at': doc['started_at'].isoformat() if isinstance(doc.get('started_at'), datetime) else doc.get('started_at'),
        'completed_at': doc['completed_at'].isoformat() if isinstance(doc.get('completed_at'), datetime) else doc.get('completed_at'),
    }


def initialize_connection(user_id, payload=None):
    """Initialize an AA consent request; account is NOT connected until callback confirmation."""
    payload = payload or {}
    provider = get_aa_provider()
    institution_id = str(payload.get('institution_id') or '').strip()
    if not institution_id:
        return None, 'institution_id is required.', 400

    purpose = str(payload.get('purpose') or 'Personal expense tracking, budgeting, and financial insights').strip()[:240]
    data_categories = payload.get('data_categories') or DEFAULT_DATA_CATEGORIES
    if not isinstance(data_categories, list) or not data_categories:
        data_categories = DEFAULT_DATA_CATEGORIES
    data_categories = [str(c).upper() for c in data_categories if str(c).upper() in {'PROFILE', 'SUMMARY', 'TRANSACTIONS'}] or DEFAULT_DATA_CATEGORIES

    frequency = str(payload.get('frequency') or DEFAULT_FREQUENCY).strip().upper()
    if frequency not in {'DAILY', 'WEEKLY', 'MONTHLY', 'ONETIME'}:
        frequency = DEFAULT_FREQUENCY

    today = utc_now().date()
    consent_start = str(payload.get('consent_start') or today.isoformat())
    default_expiry = (today + timedelta(days=int(payload.get('duration_days', 90) or 90))).isoformat()
    consent_expiry = str(payload.get('consent_expiry') or default_expiry)

    try:
        init_res = provider.initialize_consent(
            user_id=user_id,
            institution_id=institution_id,
            purpose=purpose,
            data_categories=data_categories,
            consent_start=consent_start,
            consent_expiry=consent_expiry,
            frequency=frequency,
        )
    except AAProviderError as exc:
        return None, exc.message, exc.status_code

    now = utc_now()
    consent_doc = {
        'user_id': user_id,
        'provider_id': provider.provider_id,
        'provider_consent_id': init_res['provider_consent_id'],
        'institution_id': init_res['institution_id'],
        'institution_name': init_res['institution_name'],
        'institution_code': init_res['institution_code'],
        'purpose': purpose,
        'data_categories': data_categories,
        'frequency': frequency,
        'consent_start': consent_start,
        'consent_expiry': consent_expiry,
        'status': 'PENDING',
        'is_simulated': bool(init_res.get('is_simulated', provider.is_simulated)),
        'revoked_at': None,
        'created_at': now,
        'updated_at': now,
    }
    db = get_db()
    ins = db.account_consents.insert_one(consent_doc)
    consent_doc['_id'] = ins.inserted_id

    return {
        'consent': serialize_consent(consent_doc),
        'consent_url': init_res['consent_url'],
        'is_simulated': consent_doc['is_simulated'],
    }, None, 201


def complete_connection_callback(user_id, payload, headers):
    """Confirm consent decision from AA provider callback and link connected account ONLY if approved."""
    provider = get_aa_provider()
    try:
        decision = provider.verify_callback(payload, headers)
    except AAProviderError as exc:
        return None, exc.message, exc.status_code

    db = get_db()
    consent_doc = db.account_consents.find_one({
        'user_id': user_id,
        'provider_consent_id': decision['provider_consent_id'],
    })
    if not consent_doc:
        return None, 'Pending consent artefact not found for this user.', 404

    now = utc_now()
    new_status = 'ACTIVE' if decision['approved'] else 'REJECTED'
    consent_doc = db.account_consents.find_one_and_update(
        {'_id': consent_doc['_id'], 'user_id': user_id},
        {'$set': {'status': new_status, 'updated_at': now}},
        return_document=True,
    )

    if not decision['approved']:
        return {
            'connected': False,
            'consent': serialize_consent(consent_doc),
            'account': None,
        }, None, 200

    # Upsert connected account record tied strictly to this user & consent
    existing_acct = db.connected_accounts.find_one({
        'user_id': user_id,
        'institution_id': consent_doc['institution_id'],
        'masked_account_number': decision['masked_account_number'],
    })
    acct_fields = {
        'user_id': user_id,
        'provider_id': consent_doc['provider_id'],
        'institution_id': consent_doc['institution_id'],
        'institution_name': consent_doc['institution_name'],
        'institution_code': consent_doc['institution_code'],
        'masked_account_number': decision['masked_account_number'],
        'account_type': decision.get('account_type', 'SAVINGS'),
        'fip_account_ref': decision.get('fip_account_ref', ''),
        'consent_id': str(consent_doc['_id']),
        'status': 'CONNECTED',
        'is_simulated': bool(decision.get('is_simulated', True)),
        'updated_at': now,
    }
    if existing_acct:
        acct_doc = db.connected_accounts.find_one_and_update(
            {'_id': existing_acct['_id'], 'user_id': user_id},
            {'$set': acct_fields},
            return_document=True,
        )
    else:
        acct_fields.update({'last_synced_at': None, 'total_synced_transactions': 0, 'created_at': now})
        ins = db.connected_accounts.insert_one(acct_fields)
        acct_fields['_id'] = ins.inserted_id
        acct_doc = acct_fields

    return {
        'connected': True,
        'consent': serialize_consent(consent_doc),
        'account': serialize_account(acct_doc, consent_doc),
    }, None, 200


def list_connections(user_id):
    db = get_db()
    accounts = list(db.connected_accounts.find({'user_id': user_id}).sort([('created_at', DESCENDING)]))
    consents = {str(c['_id']): c for c in db.account_consents.find({'user_id': user_id})}

    serialized_accounts = []
    for acct in accounts:
        c_doc = consents.get(acct.get('consent_id', ''))
        # Reflect expired/revoked consent directly in account status view
        acct_view = dict(acct)
        if c_doc:
            c_ser = serialize_consent(c_doc)
            if c_ser['status'] in ('EXPIRED', 'REVOKED', 'REJECTED') and acct_view.get('status') == 'CONNECTED':
                acct_view['status'] = c_ser['status']
        serialized_accounts.append(serialize_account(acct_view, c_doc))

    readiness = get_aa_readiness_status()
    return {
        'accounts': serialized_accounts,
        'readiness': readiness,
    }


def get_connection_status(user_id):
    data = list_connections(user_id)
    accounts = data['accounts']
    active_count = sum(1 for a in accounts if a['status'] == 'CONNECTED')
    last_sync_dates = [a['last_synced_at'] for a in accounts if a.get('last_synced_at')]
    last_synced_at = max(last_sync_dates) if last_sync_dates else None

    db = get_db()
    imported_count = db.transactions.count_documents({
        'user_id': user_id,
        'source': {'$in': ['account_aggregator', 'statement_import']},
    })
    return {
        'total_accounts': len(accounts),
        'active_accounts': active_count,
        'total_imported_transactions': imported_count,
        'last_synced_at': last_synced_at,
        'readiness': data['readiness'],
    }


def list_consents(user_id):
    db = get_db()
    docs = list(db.account_consents.find({'user_id': user_id}).sort([('created_at', DESCENDING)]).limit(30))
    return [serialize_consent(d) for d in docs]


def get_consent_detail(user_id, consent_id):
    oid, _ = parse_object_id(consent_id)
    if not oid:
        return None, 'Invalid consent ID.', 400
    db = get_db()
    doc = db.account_consents.find_one({'_id': oid, 'user_id': user_id})
    if not doc:
        return None, 'Consent record not found.', 404
    return serialize_consent(doc), None, 200


def revoke_consent(user_id, consent_id):
    oid, _ = parse_object_id(consent_id)
    if not oid:
        return None, 'Invalid consent ID.', 400
    db = get_db()
    doc = db.account_consents.find_one({'_id': oid, 'user_id': user_id})
    if not doc:
        return None, 'Consent record not found.', 404

    provider = get_aa_provider('production' if doc.get('provider_id') == 'aa_production' else 'sandbox')
    try:
        provider.revoke_consent(doc.get('provider_consent_id'))
    except AAProviderError as exc:
        return None, exc.message, exc.status_code

    now = utc_now()
    updated = db.account_consents.find_one_and_update(
        {'_id': oid, 'user_id': user_id},
        {'$set': {'status': 'REVOKED', 'revoked_at': now, 'updated_at': now}},
        return_document=True,
    )
    # Mark any linked connected account as REVOKED
    db.connected_accounts.update_one(
        {'user_id': user_id, 'consent_id': str(oid)},
        {'$set': {'status': 'REVOKED', 'updated_at': now}},
    )
    return serialize_consent(updated), None, 200


def disconnect_account(user_id, account_id, purge_transactions=False):
    oid, _ = parse_object_id(account_id)
    if not oid:
        return False, 0, 'Invalid account ID.', 400
    db = get_db()
    acct = db.connected_accounts.find_one({'_id': oid, 'user_id': user_id})
    if not acct:
        return False, 0, 'Connected account not found.', 404

    now = utc_now()
    if acct.get('consent_id'):
        c_oid, _ = parse_object_id(acct['consent_id'])
        if c_oid:
            db.account_consents.update_one(
                {'_id': c_oid, 'user_id': user_id},
                {'$set': {'status': 'REVOKED', 'revoked_at': now, 'updated_at': now}},
            )

    db.connected_accounts.delete_one({'_id': oid, 'user_id': user_id})
    purged = 0
    if purge_transactions:
        del_res = db.transactions.delete_many({'user_id': user_id, 'source_account_id': str(oid)})
        purged = del_res.deleted_count

    return True, purged, None, 200


def sync_connected_accounts(user_id, account_id=None, from_date=None, to_date=None):
    """Fetch & normalize authorized FI transactions for one or all active connected accounts."""
    db = get_db()
    query = {'user_id': user_id}
    if account_id:
        oid, _ = parse_object_id(account_id)
        if not oid:
            return None, 'Invalid account ID.', 400
        query['_id'] = oid

    accounts = list(db.connected_accounts.find(query))
    if account_id and not accounts:
        return None, 'Connected account not found.', 404
    if not accounts:
        return None, 'No connected accounts found to synchronize.', 404

    results = []
    total_imported = 0
    for acct in accounts:
        acct_id = str(acct['_id'])
        c_oid, _ = parse_object_id(acct.get('consent_id'))
        consent_doc = db.account_consents.find_one({'_id': c_oid, 'user_id': user_id}) if c_oid else None
        started_at = utc_now()

        if not consent_doc:
            err_msg = 'Linked consent record not found.'
            db.account_sync_logs.insert_one({
                'user_id': user_id,
                'account_id': acct_id,
                'institution_name': acct.get('institution_name', ''),
                'status': 'failed',
                'is_simulated': bool(acct.get('is_simulated', True)),
                'fetched_count': 0,
                'imported_count': 0,
                'skipped_duplicates': 0,
                'error_message': err_msg,
                'started_at': started_at,
                'completed_at': utc_now(),
            })
            results.append({'account_id': acct_id, 'status': 'failed', 'error': err_msg})
            continue

        c_ser = serialize_consent(consent_doc)
        if c_ser['status'] != 'ACTIVE':
            err_msg = f"Consent is {c_ser['status']}; sync blocked."
            db.account_sync_logs.insert_one({
                'user_id': user_id,
                'account_id': acct_id,
                'institution_name': acct.get('institution_name', ''),
                'status': 'blocked',
                'is_simulated': bool(acct.get('is_simulated', True)),
                'fetched_count': 0,
                'imported_count': 0,
                'skipped_duplicates': 0,
                'error_message': err_msg,
                'started_at': started_at,
                'completed_at': utc_now(),
            })
            results.append({'account_id': acct_id, 'status': 'blocked', 'error': err_msg})
            continue

        provider = get_aa_provider('production' if acct.get('provider_id') == 'aa_production' else 'sandbox')
        try:
            fi_payload = provider.fetch_financial_information(consent_doc, acct, from_date=from_date, to_date=to_date)
            sync_stats = sync_provider_transactions(user_id, acct, fi_payload)
            completed_at = utc_now()
            total_imported += sync_stats['imported_count']

            new_total = int(acct.get('total_synced_transactions', 0) or 0) + sync_stats['imported_count']
            db.connected_accounts.update_one(
                {'_id': acct['_id'], 'user_id': user_id},
                {'$set': {'last_synced_at': completed_at, 'total_synced_transactions': new_total, 'updated_at': completed_at}},
            )
            db.account_sync_logs.insert_one({
                'user_id': user_id,
                'account_id': acct_id,
                'institution_name': acct.get('institution_name', ''),
                'status': 'completed',
                'is_simulated': bool(fi_payload.get('is_simulated', provider.is_simulated)),
                'fetched_count': sync_stats['fetched_count'],
                'imported_count': sync_stats['imported_count'],
                'skipped_duplicates': sync_stats['skipped_duplicates'],
                'error_message': '',
                'started_at': started_at,
                'completed_at': completed_at,
            })
            results.append({
                'account_id': acct_id,
                'institution_name': acct.get('institution_name', ''),
                'status': 'completed',
                'is_simulated': bool(fi_payload.get('is_simulated', provider.is_simulated)),
                'fetched_count': sync_stats['fetched_count'],
                'imported_count': sync_stats['imported_count'],
                'skipped_duplicates': sync_stats['skipped_duplicates'],
            })
        except AAProviderError as exc:
            logger.warning('AA sync rejected for account %s: %s', acct_id, exc.code)
            db.account_sync_logs.insert_one({
                'user_id': user_id,
                'account_id': acct_id,
                'institution_name': acct.get('institution_name', ''),
                'status': 'failed',
                'is_simulated': bool(acct.get('is_simulated', True)),
                'fetched_count': 0,
                'imported_count': 0,
                'skipped_duplicates': 0,
                'error_message': exc.message,
                'started_at': started_at,
                'completed_at': utc_now(),
            })
            results.append({'account_id': acct_id, 'status': 'failed', 'error': exc.message})

    if total_imported > 0:
        try:
            analyze_user_finances(user_id)
            sync_and_list_alerts(user_id)
        except Exception:
            pass

    return {
        'results': results,
        'total_imported': total_imported,
    }, None, 200


def get_sync_history(user_id):
    db = get_db()
    docs = list(db.account_sync_logs.find({'user_id': user_id}).sort([('started_at', DESCENDING)]).limit(30))
    return [serialize_sync_log(d) for d in docs]


def get_sync_status(user_id):
    history = get_sync_history(user_id)
    conn_status = get_connection_status(user_id)
    return {
        **conn_status,
        'latest_sync': history[0] if history else None,
    }
