from flask import Blueprint, g, jsonify, request

from extensions import limiter
from middleware.auth_middleware import require_auth
from services.analytics_intelligence_service import (
    analyze_spending_patterns,
    compare_financial_periods,
    detect_recurring_expenses,
    explain_financial_report,
    run_financial_simulation,
    set_recurring_pattern_status,
)
from services.analytics_service import (
    VALID_GRANULARITIES,
    get_analytics_overview,
    get_category_breakdown,
    get_income_expenses_series,
    get_spending_trends,
    validate_date_range,
)

analytics_bp = Blueprint('analytics', __name__)


def _parse_analytics_filters():
    start_date = request.args.get('start_date') or None
    end_date = request.args.get('end_date') or None
    category = request.args.get('category') or None
    granularity = (request.args.get('granularity') or 'monthly').strip().lower()

    if granularity not in VALID_GRANULARITIES:
        return None, (jsonify({'success': False, 'message': 'granularity must be weekly, monthly, or yearly.'}), 400)

    clean_start, clean_end, err = validate_date_range(start_date, end_date)
    if err:
        return None, (jsonify({'success': False, 'message': err}), 400)

    return {
        'start_date': clean_start,
        'end_date': clean_end,
        'category': category,
        'granularity': granularity,
    }, None


@analytics_bp.get('/overview')
@require_auth
def analytics_overview():
    filters, err_resp = _parse_analytics_filters()
    if err_resp:
        return err_resp
    overview = get_analytics_overview(g.current_user_id, **filters)
    return jsonify({'success': True, 'overview': overview}), 200


@analytics_bp.get('/income-expenses')
@require_auth
def analytics_income_expenses():
    filters, err_resp = _parse_analytics_filters()
    if err_resp:
        return err_resp
    data = get_income_expenses_series(g.current_user_id, **filters)
    return jsonify({'success': True, **data}), 200


@analytics_bp.get('/categories')
@require_auth
def analytics_categories():
    filters, err_resp = _parse_analytics_filters()
    if err_resp:
        return err_resp
    data = get_category_breakdown(
        g.current_user_id,
        start_date=filters['start_date'],
        end_date=filters['end_date'],
        category=filters['category'],
    )
    return jsonify({'success': True, **data}), 200


@analytics_bp.get('/trends')
@require_auth
def analytics_trends():
    filters, err_resp = _parse_analytics_filters()
    if err_resp:
        return err_resp
    data = get_spending_trends(g.current_user_id, **filters)
    return jsonify({'success': True, **data}), 200


@analytics_bp.get('/spending-patterns')
@require_auth
def analytics_spending_patterns():
    filters, err_resp = _parse_analytics_filters()
    if err_resp:
        return err_resp
    patterns = analyze_spending_patterns(
        g.current_user_id,
        start_date=filters['start_date'],
        end_date=filters['end_date'],
        category=filters['category'],
    )
    return jsonify({'success': True, 'patterns': patterns}), 200


@analytics_bp.post('/simulate')
@require_auth
def analytics_simulate():
    data = request.get_json(silent=True)
    if data is None or not isinstance(data, dict):
        data = {}

    for key in ('monthly_income', 'monthly_expenses', 'major_purchase_amount'):
        if key in data and data[key] is not None:
            val = data[key]
            if isinstance(val, bool) or not isinstance(val, (int, float)) or val < 0:
                return jsonify({'success': False, 'message': f'{key} must be a non-negative number.'}), 400

    simulation = run_financial_simulation(g.current_user_id, payload=data)
    return jsonify({'success': True, 'simulation': simulation}), 200


@analytics_bp.get('/comparisons')
@require_auth
def analytics_comparisons():
    options = {
        'mode': request.args.get('mode', 'month'),
        'reference_date': request.args.get('reference_date'),
        'current_start': request.args.get('current_start'),
        'current_end': request.args.get('current_end'),
        'previous_start': request.args.get('previous_start'),
        'previous_end': request.args.get('previous_end'),
    }
    comp, err, status = compare_financial_periods(g.current_user_id, options=options)
    if err:
        return jsonify({'success': False, 'message': err}), status
    return jsonify({'success': True, 'comparison': comp}), 200


@analytics_bp.get('/recurring-expenses')
@require_auth
def analytics_recurring_expenses():
    recurring = detect_recurring_expenses(g.current_user_id)
    return jsonify({'success': True, 'recurring': recurring}), 200


@analytics_bp.put('/recurring-expenses/<pattern_key>/status')
@require_auth
def analytics_recurring_status(pattern_key):
    data = request.get_json(silent=True) or {}
    res, err, status = set_recurring_pattern_status(g.current_user_id, pattern_key, data.get('status'))
    if err:
        return jsonify({'success': False, 'message': err}), status
    return jsonify({'success': True, 'pattern': res}), 200


@analytics_bp.post('/ai-explanation')
@require_auth
@limiter.limit('20 per minute')
def analytics_ai_explanation():
    data = request.get_json(silent=True)
    if data is None or not isinstance(data, dict):
        data = {}
    explanation, err, status = explain_financial_report(g.current_user_id, payload=data)
    if err:
        return jsonify({'success': False, 'message': err}), status
    return jsonify({'success': True, 'ai_explanation': explanation}), 200
