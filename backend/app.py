import logging
import secrets
import time
from flask import Flask, g, jsonify, request
from flask_cors import CORS
from config import Config, validate_environment
from database.mongodb import init_db
from extensions import jwt, limiter
from routes.ai import ai_bp
from routes.analytics import analytics_bp
from routes.auth import auth_bp
from routes.connections import connections_bp
from routes.health import health_bp
from routes.imports import imports_bp
from routes.profile import profile_bp
from routes.reports import reports_bp
from routes.savings_goals import savings_goals_bp
from routes.settings import settings_bp
from routes.transactions import transactions_bp
from services.auth_service import is_token_revoked

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s [%(levelname)s] %(name)s: %(message)s',
)


def create_app(config_class=Config):
    """Flask application factory for the FinMind AI backend."""
    app = Flask(__name__)
    app.config.from_object(config_class)

    # Validate environment variables and record clear diagnostics
    env_check = validate_environment(app)

    # Flask-JWT-Extended requires a non-empty JWT_SECRET_KEY at init time.
    # If missing during initial setup, use an ephemeral in-memory key and keep warning active.
    if not app.config.get('JWT_SECRET_KEY'):
        app.config['JWT_SECRET_KEY'] = secrets.token_hex(32)

    req_logger = logging.getLogger('finmind.http')

    @app.before_request
    def _track_request_start():
        g.request_start_time = time.perf_counter()

    @app.after_request
    def _apply_security_headers_and_log(response):
        # Security headers (never expose internals or cache auth/AI responses)
        response.headers.setdefault('X-Content-Type-Options', 'nosniff')
        response.headers.setdefault('X-Frame-Options', 'DENY')
        response.headers.setdefault('Referrer-Policy', 'strict-origin-when-cross-origin')
        response.headers.setdefault('X-XSS-Protection', '0')
        response.headers.setdefault('Permissions-Policy', 'geolocation=(), microphone=(self), camera=()')
        if request.path.startswith('/api/auth') or request.path.startswith('/api/ai'):
            response.headers.setdefault('Cache-Control', 'no-store')
        if app.config.get('IS_PRODUCTION') or request.headers.get('X-Forwarded-Proto') == 'https':
            response.headers.setdefault('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')

        start = getattr(g, 'request_start_time', None)
        elapsed_ms = round((time.perf_counter() - start) * 1000, 1) if start is not None else 0.0
        if not app.config.get('TESTING'):
            req_logger.info('%s %s -> %s (%.1fms)', request.method, request.path, response.status_code, elapsed_ms)
        return response

    jwt.init_app(app)
    limiter.init_app(app)

    @jwt.token_in_blocklist_loader
    def check_if_token_revoked(_jwt_header, jwt_payload):
        return is_token_revoked(jwt_payload.get('jti'))

    @jwt.revoked_token_loader
    def handle_revoked_token(_jwt_header, _jwt_payload):
        return jsonify({'success': False, 'message': 'Token has been revoked. Please sign in again.'}), 401

    @jwt.expired_token_loader
    def handle_expired_token(_jwt_header, _jwt_payload):
        return jsonify({'success': False, 'message': 'Session expired. Please sign in again.'}), 401

    @jwt.invalid_token_loader
    def handle_invalid_token(_reason):
        return jsonify({'success': False, 'message': 'Invalid authentication token.'}), 401

    @jwt.unauthorized_loader
    def handle_missing_token(_reason):
        return jsonify({'success': False, 'message': 'Authentication required.'}), 401

    # Allow the Vite React frontend (http://localhost:5173)
    CORS(
        app,
        resources={r'/api/*': {'origins': app.config.get('CORS_ORIGINS', ['http://localhost:5173'])}},
        supports_credentials=True,
    )

    # Initialize MongoDB Atlas connection and indexes
    init_db(app)

    # Register API blueprints
    app.register_blueprint(health_bp, url_prefix='/api')
    app.register_blueprint(auth_bp, url_prefix='/api/auth')
    app.register_blueprint(transactions_bp, url_prefix='/api/transactions')
    app.register_blueprint(savings_goals_bp, url_prefix='/api/savings-goals')
    app.register_blueprint(profile_bp, url_prefix='/api/profile')
    app.register_blueprint(settings_bp, url_prefix='/api/settings')
    app.register_blueprint(ai_bp, url_prefix='/api/ai')
    app.register_blueprint(analytics_bp, url_prefix='/api/analytics')
    app.register_blueprint(reports_bp, url_prefix='/api/reports')
    app.register_blueprint(connections_bp, url_prefix='/api/connections')
    app.register_blueprint(imports_bp, url_prefix='/api/imports')

    @app.get('/')
    def root():
        return jsonify({
            'service': app.config.get('APP_NAME', 'FinMind AI API'),
            'version': app.config.get('APP_VERSION', '1.0.0'),
            'health_endpoint': '/api/health',
            'warnings': env_check.get('warnings', []),
        }), 200

    @app.errorhandler(429)
    def handle_rate_limit(_error):
        return jsonify({
            'success': False,
            'message': 'Too many requests. Please wait a moment and try again.',
        }), 429

    @app.errorhandler(413)
    def handle_payload_too_large(_error):
        return jsonify({
            'success': False,
            'message': 'Request payload exceeds the maximum allowed size.',
        }), 413

    @app.errorhandler(404)
    def handle_not_found(_error):
        return jsonify({'error': 'Not Found', 'message': 'Endpoint does not exist.'}), 404

    @app.errorhandler(500)
    @app.errorhandler(Exception)
    def handle_server_error(error):
        logging.getLogger('finmind.errors').exception(
            'Unhandled error on %s %s: %s',
            request.method,
            request.path,
            type(error).__name__,
        )
        return jsonify({'error': 'Internal Server Error', 'message': 'An unexpected error occurred.'}), 500

    return app


app = create_app()


if __name__ == '__main__':
    app.run(
        host=app.config.get('HOST', '127.0.0.1'),
        port=app.config.get('PORT', 5000),
        debug=app.config.get('DEBUG', False),
    )
