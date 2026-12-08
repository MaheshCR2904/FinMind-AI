from flask import Blueprint, g, jsonify, request
from middleware.auth_middleware import require_auth
from services.financial_service import get_or_create_profile, upsert_financial_profile

profile_bp = Blueprint('profile', __name__)


def _json_payload():
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else None


@profile_bp.get('')
@require_auth
def get_profile():
    month = request.args.get('month')
    profile = get_or_create_profile(g.current_user_id, month_prefix=month)
    return jsonify({'success': True, 'profile': profile}), 200


@profile_bp.put('')
@require_auth
def update_profile():
    data = _json_payload()
    if not data:
        return jsonify({'success': False, 'message': 'Invalid or missing JSON payload.'}), 400

    profile, err, status = upsert_financial_profile(g.current_user_id, data)
    if err:
        return jsonify({'success': False, 'message': err}), status

    return jsonify({
        'success': True,
        'message': 'Financial profile updated successfully.',
        'profile': profile,
    }), 200
