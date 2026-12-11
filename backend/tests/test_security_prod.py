from datetime import timedelta
from app import create_app
from config import Config
from database.mongodb import set_test_db
from tests.test_analytics import FakeDatabase


class ProdSecurityTestConfig(Config):
    FLASK_ENV = 'production'
    IS_PRODUCTION = True
    DEBUG = False
    TESTING = True
    RATELIMIT_ENABLED = False
    JWT_SECRET_KEY = 'prod-test-jwt-secret-key-at-least-32-bytes'
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(minutes=15)
    JWT_REFRESH_TOKEN_EXPIRES = timedelta(days=7)
    MONGO_URI = ''
    CORS_ORIGINS = ['https://finmind-ai.vercel.app']
    MAX_CONTENT_LENGTH = 1024


def test_production_security_headers_and_error_handlers():
    fake_db = FakeDatabase()
    app = create_app(ProdSecurityTestConfig)
    set_test_db(fake_db)
    client = app.test_client()

    try:
        assert app.config['DEBUG'] is False
        assert app.config['IS_PRODUCTION'] is True

        resp = client.get('/')
        assert resp.status_code == 200
        assert resp.headers.get('X-Content-Type-Options') == 'nosniff'
        assert resp.headers.get('X-Frame-Options') == 'DENY'
        assert resp.headers.get('Referrer-Policy') == 'strict-origin-when-cross-origin'
        assert resp.headers.get('Strict-Transport-Security')

        auth_resp = client.post('/api/auth/login', json={'email': 'nobody@example.com', 'password': 'BadPassword123'})
        assert auth_resp.headers.get('Cache-Control') == 'no-store'

        # Oversized payload returns structured 413 JSON
        oversized = client.post('/api/auth/login', data='x' * 2048, content_type='application/json')
        assert oversized.status_code == 413
        assert oversized.get_json()['success'] is False
    finally:
        set_test_db(None)
