from flask import Blueprint, g, jsonify, request
from middleware.auth_middleware import require_auth
from services.financial_service import get_or_create_settings, upsert_user_settings

settings_bp = Blueprint('settings', __name__)


def _json_payload():
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else None


@settings_bp.get('')
@require_auth
def get_settings():
    settings = get_or_create_settings(g.current_user_id)
    return jsonify({'success': True, 'settings': settings}), 200


@settings_bp.put('')
@require_auth
def update_settings():
    data = _json_payload()
    if not data:
        return jsonify({'success': False, 'message': 'Invalid or missing JSON payload.'}), 400

    settings, err, status = upsert_user_settings(g.current_user_id, data)
    if err:
        return jsonify({'success': False, 'message': err}), status

    return jsonify({
        'success': True,
        'message': 'User settings updated successfully.',
        'settings': settings,
    }), 200
