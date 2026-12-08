from flask import Blueprint, g, jsonify, request
from middleware.auth_middleware import require_auth
from services.savings_service import (
    create_savings_goal,
    delete_savings_goal,
    get_savings_goal_by_id,
    list_savings_goals,
    update_savings_goal,
)

savings_goals_bp = Blueprint('savings_goals', __name__)


def _json_payload():
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else None


@savings_goals_bp.get('')
@require_auth
def get_goals():
    result = list_savings_goals(g.current_user_id)
    return jsonify({'success': True, **result}), 200


@savings_goals_bp.post('')
@require_auth
def create_goal():
    data = _json_payload()
    if not data:
        return jsonify({'success': False, 'message': 'Invalid or missing JSON payload.'}), 400

    goal, err, status = create_savings_goal(g.current_user_id, data)
    if err:
        return jsonify({'success': False, 'message': err}), status

    return jsonify({
        'success': True,
        'message': 'Savings goal created successfully.',
        'goal': goal,
    }), 201


@savings_goals_bp.get('/<goal_id>')
@require_auth
def get_goal(goal_id):
    goal, err, status = get_savings_goal_by_id(g.current_user_id, goal_id)
    if err:
        return jsonify({'success': False, 'message': err}), status
    return jsonify({'success': True, 'goal': goal}), 200


@savings_goals_bp.put('/<goal_id>')
@require_auth
def update_goal(goal_id):
    data = _json_payload()
    if not data:
        return jsonify({'success': False, 'message': 'Invalid or missing JSON payload.'}), 400

    goal, err, status = update_savings_goal(g.current_user_id, goal_id, data)
    if err:
        return jsonify({'success': False, 'message': err}), status

    return jsonify({
        'success': True,
        'message': 'Savings goal updated successfully.',
        'goal': goal,
    }), 200


@savings_goals_bp.delete('/<goal_id>')
@require_auth
def delete_goal(goal_id):
    ok, err, status = delete_savings_goal(g.current_user_id, goal_id)
    if not ok:
        return jsonify({'success': False, 'message': err}), status
    return jsonify({
        'success': True,
        'message': 'Savings goal deleted successfully.',
        'deleted_id': goal_id,
    }), 200
