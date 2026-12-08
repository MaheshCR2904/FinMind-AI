from datetime import datetime, timezone
from flask import Blueprint, current_app, jsonify
from database.mongodb import ping_db

health_bp = Blueprint('health', __name__)


@health_bp.get('/health')
def health_check():
    """Report Flask application health and live MongoDB Atlas ping status."""
    db_status = ping_db()
    is_db_up = db_status.get('connected', False)
    missing_vars = current_app.config.get('CONFIG_MISSING_VARS', [])
    warnings = current_app.config.get('CONFIG_WARNINGS', [])

    overall_status = 'ok' if (is_db_up and not missing_vars) else 'degraded'
    http_code = 200 if is_db_up else 503

    return jsonify({
        'status': overall_status,
        'application': {
            'name': current_app.config.get('APP_NAME', 'FinMind AI API'),
            'version': current_app.config.get('APP_VERSION', '1.0.0'),
            'environment': current_app.config.get('FLASK_ENV', 'development'),
            'status': 'running',
        },
        'database': db_status,
        'configuration': {
            'valid': len(missing_vars) == 0,
            'missing_env_vars': missing_vars,
            'warnings': warnings,
        },
        'timestamp': datetime.now(timezone.utc).isoformat(),
    }), http_code
