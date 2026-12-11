from flask import Blueprint, g, jsonify, request

from extensions import limiter
from middleware.auth_middleware import require_auth
from services.ai_alerts_service import mark_alert_read, sync_and_list_alerts
from services.ai_analyzer_service import analyze_user_finances, list_user_insights
from services.ai_budget_service import recommend_budget
from services.ai_categorizer_service import categorize_expense_text
from services.ai_chat_service import delete_chat_session, get_chat_history, process_chat_message
from services.ai_forecast_service import generate_financial_forecast
from services.ai_health_service import calculate_financial_health
from services.ai_provider import get_ai_provider_status

ai_bp = Blueprint('ai', __name__)


def _json_payload():
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else {}


@ai_bp.get('/status')
@require_auth
def ai_status():
    return jsonify({'success': True, 'provider': get_ai_provider_status()}), 200


@ai_bp.post('/analyze-finances')
@require_auth
@limiter.limit('15 per minute')
def analyze_finances():
    data = _json_payload()
    month = data.get('month')
    if month is not None and (not isinstance(month, str) or len(month) != 7 or month[4] != '-'):
        return jsonify({'success': False, 'message': 'Month must be in YYYY-MM format.'}), 400

    analysis = analyze_user_finances(g.current_user_id, target_month=month)
    return jsonify({'success': True, 'analysis': analysis}), 200


@ai_bp.get('/insights')
@require_auth
def get_insights():
    refresh = request.args.get('refresh', '').strip().lower() in ('1', 'true', 'yes')
    month = request.args.get('month')
    if month is not None and (len(month) != 7 or month[4] != '-'):
        return jsonify({'success': False, 'message': 'Month must be in YYYY-MM format.'}), 400

    result = list_user_insights(g.current_user_id, refresh=refresh, month=month)
    return jsonify({'success': True, **result}), 200


@ai_bp.post('/budget-recommendations')
@require_auth
@limiter.limit('15 per minute')
def budget_recommendations():
    data = _json_payload()
    for num_field in ('monthly_income', 'savings_target'):
        if num_field in data and data[num_field] is not None:
            val = data[num_field]
            if isinstance(val, bool) or not isinstance(val, (int, float)) or val < 0:
                return jsonify({'success': False, 'message': f'{num_field} must be a non-negative number.'}), 400

    month = data.get('month')
    if month is not None and (not isinstance(month, str) or len(month) != 7 or month[4] != '-'):
        return jsonify({'success': False, 'message': 'Month must be in YYYY-MM format.'}), 400

    priorities = data.get('priorities')
    if priorities is not None and not isinstance(priorities, list):
        return jsonify({'success': False, 'message': 'priorities must be an array.'}), 400

    plan = recommend_budget(g.current_user_id, options=data)
    return jsonify({'success': True, 'budget_plan': plan}), 200


@ai_bp.post('/chat')
@require_auth
@limiter.limit('30 per minute')
def chat_assistant():
    data = _json_payload()
    prompt = data.get('prompt', '')
    session_id = data.get('session_id')
    month = data.get('month')
    if month is not None and (not isinstance(month, str) or len(month) != 7 or month[4] != '-'):
        return jsonify({'success': False, 'message': 'Month must be in YYYY-MM format.'}), 400

    result, err, status = process_chat_message(
        g.current_user_id,
        prompt=prompt,
        session_id=session_id,
        target_month=month,
    )
    if err:
        return jsonify({'success': False, 'message': err}), status
    return jsonify({'success': True, **result}), 200


@ai_bp.get('/chat/history')
@require_auth
def chat_history():
    session_id = request.args.get('session_id')
    result, err, status = get_chat_history(g.current_user_id, session_id=session_id)
    if err:
        return jsonify({'success': False, 'message': err}), status
    return jsonify({'success': True, **result}), 200


@ai_bp.delete('/chat/history/<session_id>')
@require_auth
def remove_chat_session(session_id):
    ok, err, status = delete_chat_session(g.current_user_id, session_id)
    if not ok:
        return jsonify({'success': False, 'message': err}), status
    return jsonify({'success': True, 'message': 'Chat session deleted.', 'deleted_id': session_id}), 200


@ai_bp.post('/categorize-expense')
@require_auth
@limiter.limit('30 per minute')
def categorize_expense():
    data = _json_payload()
    description = data.get('description', '')
    tx_type = data.get('type', 'expense')
    amount = data.get('amount')

    result, err, status = categorize_expense_text(
        g.current_user_id,
        description=description,
        tx_type=tx_type,
        amount=amount,
    )
    if err:
        return jsonify({'success': False, 'message': err}), status
    return jsonify({'success': True, **result}), 200


@ai_bp.get('/financial-health')
@require_auth
def financial_health():
    month = request.args.get('month')
    if month is not None and (len(month) != 7 or month[4] != '-'):
        return jsonify({'success': False, 'message': 'Month must be in YYYY-MM format.'}), 400

    health = calculate_financial_health(g.current_user_id, target_month=month)
    return jsonify({'success': True, 'financial_health': health}), 200


@ai_bp.get('/alerts')
@require_auth
def get_alerts():
    month = request.args.get('month')
    if month is not None and (len(month) != 7 or month[4] != '-'):
        return jsonify({'success': False, 'message': 'Month must be in YYYY-MM format.'}), 400

    result = sync_and_list_alerts(g.current_user_id, target_month=month)
    return jsonify({'success': True, **result}), 200


@ai_bp.put('/alerts/<alert_id>/read')
@require_auth
def read_alert(alert_id):
    alert, err, status = mark_alert_read(g.current_user_id, alert_id)
    if err:
        return jsonify({'success': False, 'message': err}), status
    return jsonify({'success': True, 'alert': alert}), 200


@ai_bp.get('/forecasts')
@require_auth
def get_forecasts():
    month = request.args.get('month')
    if month is not None and (len(month) != 7 or month[4] != '-'):
        return jsonify({'success': False, 'message': 'Month must be in YYYY-MM format.'}), 400

    forecast = generate_financial_forecast(g.current_user_id, target_month=month)
    return jsonify({'success': True, 'forecast': forecast}), 200
