from flask import Blueprint, g, jsonify, request

from extensions import limiter
from middleware.auth_middleware import require_auth
from services.statement_import import (
    confirm_statement_import,
    delete_import_batch,
    get_import_batch,
    list_import_batches,
    upload_and_parse_statement,
)

imports_bp = Blueprint('imports', __name__)


@imports_bp.post('/statements')
@require_auth
@limiter.limit('20 per minute')
def upload_statement():
    file_storage = request.files.get('file')
    bank_format = request.form.get('bank_format', 'auto')
    batch, err, status = upload_and_parse_statement(
        g.current_user_id,
        file_storage=file_storage,
        bank_format=bank_format,
    )
    if err:
        return jsonify({'success': False, 'message': err}), status
    return jsonify({
        'success': True,
        'message': 'Statement parsed successfully for review.',
        'batch': batch,
    }), 201


@imports_bp.get('')
@require_auth
def get_imports():
    batches = list_import_batches(g.current_user_id)
    return jsonify({'success': True, 'batches': batches}), 200


@imports_bp.get('/<import_id>')
@require_auth
def get_single_import(import_id):
    batch, err, status = get_import_batch(g.current_user_id, import_id)
    if err:
        return jsonify({'success': False, 'message': err}), status
    return jsonify({'success': True, 'batch': batch}), 200


@imports_bp.post('/<import_id>/confirm')
@require_auth
@limiter.limit('20 per minute')
def confirm_import(import_id):
    data = request.get_json(silent=True)
    rows = data.get('rows') if isinstance(data, dict) else None
    res, err, status = confirm_statement_import(g.current_user_id, import_id, reviewed_rows=rows)
    if err:
        return jsonify({'success': False, 'message': err}), status
    return jsonify({'success': True, **res}), status


@imports_bp.delete('/<import_id>')
@require_auth
def remove_import(import_id):
    purge = request.args.get('purge_transactions', '').strip().lower() in ('1', 'true', 'yes')
    ok, purged, err, status = delete_import_batch(g.current_user_id, import_id, purge_transactions=purge)
    if not ok:
        return jsonify({'success': False, 'message': err}), status
    return jsonify({
        'success': True,
        'message': 'Statement import batch deleted.',
        'deleted_id': import_id,
        'purged_transactions': purged,
    }), 200
