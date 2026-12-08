from flask import Blueprint, g, jsonify, request
from middleware.auth_middleware import require_auth
from services.transaction_service import (
    create_transaction,
    delete_transaction,
    get_transaction_by_id,
    list_transactions,
    update_transaction,
)

transactions_bp = Blueprint('transactions', __name__)


def _json_payload():
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else None


@transactions_bp.get('')
@require_auth
def get_transactions():
    result = list_transactions(g.current_user_id, request.args)
    return jsonify({
        'success': True,
        **result,
    }), 200


@transactions_bp.post('')
@require_auth
def add_transaction():
    data = _json_payload()
    if not data:
        return jsonify({'success': False, 'message': 'Invalid or missing JSON payload.'}), 400

    tx, err, status = create_transaction(g.current_user_id, data)
    if err:
        return jsonify({'success': False, 'message': err}), status

    return jsonify({
        'success': True,
        'message': 'Transaction created successfully.',
        'transaction': tx,
    }), 201


@transactions_bp.get('/<tx_id>')
@require_auth
def get_single_transaction(tx_id):
    tx, err, status = get_transaction_by_id(g.current_user_id, tx_id)
    if err:
        return jsonify({'success': False, 'message': err}), status
    return jsonify({'success': True, 'transaction': tx}), 200


@transactions_bp.put('/<tx_id>')
@require_auth
def edit_transaction(tx_id):
    data = _json_payload()
    if not data:
        return jsonify({'success': False, 'message': 'Invalid or missing JSON payload.'}), 400

    tx, err, status = update_transaction(g.current_user_id, tx_id, data)
    if err:
        return jsonify({'success': False, 'message': err}), status

    return jsonify({
        'success': True,
        'message': 'Transaction updated successfully.',
        'transaction': tx,
    }), 200


@transactions_bp.delete('/<tx_id>')
@require_auth
def remove_transaction(tx_id):
    ok, err, status = delete_transaction(g.current_user_id, tx_id)
    if not ok:
        return jsonify({'success': False, 'message': err}), status

    return jsonify({
        'success': True,
        'message': 'Transaction deleted successfully.',
        'deleted_id': tx_id,
    }), 200
