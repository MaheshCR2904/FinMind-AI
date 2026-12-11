import io

from flask import Blueprint, g, jsonify, request, send_file

from extensions import limiter
from middleware.auth_middleware import require_auth
from services.report_service import generate_report, list_reports, render_report_download

reports_bp = Blueprint('reports', __name__)


def _json_payload():
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else {}


@reports_bp.get('')
@require_auth
def get_reports():
    reports = list_reports(g.current_user_id)
    return jsonify({'success': True, 'reports': reports}), 200


@reports_bp.post('/generate')
@require_auth
@limiter.limit('20 per minute')
def create_report():
    data = _json_payload()
    report, err, status = generate_report(g.current_user_id, payload=data)
    if err:
        return jsonify({'success': False, 'message': err}), status
    return jsonify({
        'success': True,
        'message': 'Financial report generated successfully.',
        'report': report,
    }), 201


@reports_bp.get('/<report_id>/download')
@require_auth
def download_report(report_id):
    fmt = request.args.get('format', 'pdf')
    content, mimetype, filename, err, status = render_report_download(
        g.current_user_id,
        report_id,
        fmt=fmt,
    )
    if err:
        return jsonify({'success': False, 'message': err}), status

    return send_file(
        io.BytesIO(content),
        mimetype=mimetype,
        as_attachment=True,
        download_name=filename,
    )
