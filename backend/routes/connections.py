from flask import Blueprint, g, jsonify, request

from extensions import limiter
from integrations.account_aggregator.callback_handler import process_aa_callback
from integrations.account_aggregator.consent_service import (
    disconnect_account,
    get_connection_status,
    get_consent_detail,
    get_sync_history,
    get_sync_status,
    initialize_connection,
    list_connections,
    list_consents,
    revoke_consent,
    sync_connected_accounts,
)
from middleware.auth_middleware import require_auth
from services.analytics_service import validate_date_range

connections_bp = Blueprint('connections', __name__)


def _json_payload():
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else {}


@connections_bp.get('')
@require_auth
def get_connections():
    data = list_connections(g.current_user_id)
    return jsonify({'success': True, **data}), 200


@connections_bp.post('/initialize')
@require_auth
@limiter.limit('20 per minute')
def init_connection():
    data = _json_payload()
    result, err, status = initialize_connection(g.current_user_id, payload=data)
    if err:
        return jsonify({'success': False, 'message': err}), status
    return jsonify({'success': True, **result}), status


@connections_bp.get('/status')
@require_auth
def connection_status():
    status_data = get_connection_status(g.current_user_id)
    return jsonify({'success': True, 'status': status_data}), 200


@connections_bp.post('/callback')
@require_auth
@limiter.limit('30 per minute')
def connection_callback():
    data = _json_payload()
    result, err, status = process_aa_callback(
        g.current_user_id,
        payload=data,
        headers=dict(request.headers),
        raw_body=request.get_data() or b'',
    )
    if err:
        return jsonify({'success': False, 'message': err}), status
    return jsonify({'success': True, **result}), status


@connections_bp.delete('/<account_id>')
@require_auth
def remove_connection(account_id):
    purge = request.args.get('purge_transactions', '').strip().lower() in ('1', 'true', 'yes')
    ok, purged, err, status = disconnect_account(g.current_user_id, account_id, purge_transactions=purge)
    if not ok:
        return jsonify({'success': False, 'message': err}), status
    return jsonify({
        'success': True,
        'message': 'Account disconnected and consent revoked.',
        'deleted_id': account_id,
        'purged_transactions': purged,
    }), 200


@connections_bp.get('/consents')
@require_auth
def get_consents():
    consents = list_consents(g.current_user_id)
    return jsonify({'success': True, 'consents': consents}), 200


@connections_bp.get('/consents/<consent_id>')
@require_auth
def get_single_consent(consent_id):
    consent, err, status = get_consent_detail(g.current_user_id, consent_id)
    if err:
        return jsonify({'success': False, 'message': err}), status
    return jsonify({'success': True, 'consent': consent}), 200


@connections_bp.post('/consents/<consent_id>/revoke')
@require_auth
def revoke_user_consent(consent_id):
    consent, err, status = revoke_consent(g.current_user_id, consent_id)
    if err:
        return jsonify({'success': False, 'message': err}), status
    return jsonify({
        'success': True,
        'message': 'Consent revoked successfully.',
        'consent': consent,
    }), 200


@connections_bp.post('/sync')
@require_auth
@limiter.limit('15 per minute')
def trigger_sync():
    data = _json_payload()
    account_id = data.get('account_id')
    from_date, to_date, date_err = validate_date_range(data.get('from_date'), data.get('to_date'))
    if date_err:
        return jsonify({'success': False, 'message': date_err}), 400

    res, err, status = sync_connected_accounts(
        g.current_user_id,
        account_id=account_id,
        from_date=from_date,
        to_date=to_date,
    )
    if err:
        return jsonify({'success': False, 'message': err}), status
    return jsonify({'success': True, **res}), status


@connections_bp.get('/sync-history')
@require_auth
def sync_history():
    history = get_sync_history(g.current_user_id)
    return jsonify({'success': True, 'history': history}), 200


@connections_bp.get('/sync-status')
@require_auth
def sync_status():
    status_data = get_sync_status(g.current_user_id)
    return jsonify({'success': True, 'sync_status': status_data}), 200
