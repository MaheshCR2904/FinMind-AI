import logging
import os
from datetime import timedelta
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
ENV_PATH = BASE_DIR / '.env'

# Load backend/.env if present
load_dotenv(ENV_PATH)

logger = logging.getLogger(__name__)


def _parse_int(value, default):
    try:
        return int(value)
    except (TypeError, ValueError):
        return default


def _parse_bool(value, default=False):
    if value is None:
        return default
    return str(value).strip().lower() in ('1', 'true', 'yes', 'on')


class Config:
    """Application configuration loaded from environment variables."""

    APP_NAME = 'FinMind AI API'
    APP_VERSION = '1.0.0'

    FLASK_ENV = os.getenv('FLASK_ENV', 'development')
    IS_PRODUCTION = FLASK_ENV == 'production'
    DEBUG = FLASK_ENV == 'development'
    TESTING = False
    HOST = os.getenv('HOST', '0.0.0.0' if IS_PRODUCTION else '127.0.0.1')
    PORT = _parse_int(os.getenv('PORT'), 5000)
    MAX_CONTENT_LENGTH = _parse_int(os.getenv('MAX_CONTENT_LENGTH'), 5 * 1024 * 1024)

    # Security & JWT configuration (no hardcoded production secrets)
    JWT_SECRET_KEY = os.getenv('JWT_SECRET_KEY', '')
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(
        seconds=_parse_int(os.getenv('JWT_ACCESS_TOKEN_EXPIRES'), 900)
    )
    JWT_REFRESH_TOKEN_EXPIRES = timedelta(
        seconds=_parse_int(os.getenv('JWT_REFRESH_TOKEN_EXPIRES'), 604800)
    )

    # Rate limiting (in-memory storage for single-process dev; use Redis in multi-worker prod)
    RATELIMIT_ENABLED = _parse_bool(os.getenv('RATELIMIT_ENABLED'), default=True)
    RATELIMIT_STORAGE_URI = os.getenv('RATELIMIT_STORAGE_URI', 'memory://')

    # Email delivery & verification OTP configuration (Gmail SMTP / custom SMTP / Resend)
    RESEND_API_KEY = os.getenv('RESEND_API_KEY', '').strip()
    SMTP_HOST = os.getenv('SMTP_HOST', '').strip()
    SMTP_PORT = _parse_int(os.getenv('SMTP_PORT'), 587)
    SMTP_USER = os.getenv('SMTP_USER', '').strip()
    SMTP_PASSWORD = os.getenv('SMTP_PASSWORD', '').strip()
    SMTP_FROM = os.getenv('SMTP_FROM', '').strip()
    EMAIL_FROM = os.getenv('EMAIL_FROM', '').strip()
    SMTP_USE_SSL = _parse_bool(os.getenv('SMTP_USE_SSL'), default=False)
    EMAIL_DELIVERY_CONFIGURED = bool(
        RESEND_API_KEY or (SMTP_HOST and (SMTP_USER and SMTP_PASSWORD or SMTP_HOST in ('localhost', '127.0.0.1')))
    )
    REQUIRE_EMAIL_VERIFICATION = _parse_bool(
        os.getenv('REQUIRE_EMAIL_VERIFICATION'),
        default=EMAIL_DELIVERY_CONFIGURED,
    )
    EMAIL_CHECK_MX = _parse_bool(os.getenv('EMAIL_CHECK_MX'), default=False)
    EMAIL_VERIFICATION_EXPIRES_MINUTES = _parse_int(
        os.getenv('EMAIL_VERIFICATION_EXPIRES_MINUTES'), 10
    )
    PASSWORD_RESET_EXPIRES_MINUTES = _parse_int(
        os.getenv('PASSWORD_RESET_EXPIRES_MINUTES'), 15
    )

    # MongoDB Atlas configuration & connection pooling (no hardcoded credentials)
    MONGO_URI = os.getenv('MONGO_URI', '')
    MONGO_DB_NAME = os.getenv('MONGO_DB_NAME', 'finmind_ai')
    MONGO_MAX_POOL_SIZE = _parse_int(os.getenv('MONGO_MAX_POOL_SIZE'), 25)
    MONGO_MIN_POOL_SIZE = _parse_int(os.getenv('MONGO_MIN_POOL_SIZE'), 2)

    # CORS configuration allowing the Vite React frontend
    CORS_ORIGINS = [
        origin.strip()
        for origin in os.getenv('CORS_ORIGINS', 'http://localhost:5173').split(',')
        if origin.strip()
    ]

    # Phase 4 AI Provider configuration (keys kept strictly in backend environment variables)
    AI_PROVIDER = os.getenv('AI_PROVIDER', 'openai').strip().lower() or 'openai'
    AI_MODEL = os.getenv('AI_MODEL', '').strip()
    AI_BASE_URL = os.getenv('AI_BASE_URL', '').strip()
    OPENAI_API_KEY = os.getenv('OPENAI_API_KEY', '').strip()
    GEMINI_API_KEY = os.getenv('GEMINI_API_KEY', '').strip()
    AI_TIMEOUT_SECONDS = _parse_int(os.getenv('AI_TIMEOUT_SECONDS'), 20)
    AI_MAX_TOKENS = _parse_int(os.getenv('AI_MAX_TOKENS'), 900)

    # Phase 7 FinMind Connect (Account Aggregator & Statement Import)
    AA_PROVIDER_MODE = os.getenv('AA_PROVIDER_MODE', 'sandbox').strip().lower() or 'sandbox'
    AA_PARTNER_NAME = os.getenv('AA_PARTNER_NAME', '').strip()
    AA_FIU_ID = os.getenv('AA_FIU_ID', '').strip()
    AA_CLIENT_ID = os.getenv('AA_CLIENT_ID', '').strip()
    AA_CLIENT_SECRET = os.getenv('AA_CLIENT_SECRET', '').strip()
    AA_API_BASE_URL = os.getenv('AA_API_BASE_URL', '').strip()
    AA_WEBHOOK_SECRET = os.getenv('AA_WEBHOOK_SECRET', '').strip()
    AA_PRODUCTION_ENABLED = _parse_bool(os.getenv('AA_PRODUCTION_ENABLED'), default=False)
    AA_FIU_ELIGIBILITY_VERIFIED = _parse_bool(os.getenv('AA_FIU_ELIGIBILITY_VERIFIED'), default=False)
    STATEMENT_MAX_FILE_BYTES = _parse_int(os.getenv('STATEMENT_MAX_FILE_BYTES'), 5 * 1024 * 1024)


def validate_environment(app):
    """
    Checks required environment variables and returns clear diagnostic warnings
    if any are missing or still set to example placeholders.
    """
    missing = []
    warnings = []

    if not ENV_PATH.exists():
        warnings.append(
            'backend/.env file not found. Copy backend/.env.example to backend/.env and configure your keys.'
        )

    mongo_uri = app.config.get('MONGO_URI', '').strip()
    if not mongo_uri:
        missing.append('MONGO_URI')
    elif '<username>' in mongo_uri or '<password>' in mongo_uri or '<cluster-url>' in mongo_uri:
        warnings.append('MONGO_URI still contains placeholder values from .env.example.')

    jwt_secret = app.config.get('JWT_SECRET_KEY', '').strip()
    if not jwt_secret:
        missing.append('JWT_SECRET_KEY')
    elif jwt_secret.startswith('replace-with-'):
        warnings.append('JWT_SECRET_KEY is still using the placeholder value from .env.example.')
    elif len(jwt_secret) < 32:
        warnings.append('JWT_SECRET_KEY is shorter than 32 characters; use a stronger secret in production.')

    cors_origins = app.config.get('CORS_ORIGINS', [])
    if app.config.get('IS_PRODUCTION') and ('*' in cors_origins or not cors_origins):
        warnings.append('CORS_ORIGINS should be explicitly restricted to your production frontend origin.')

    if missing:
        msg = f"Missing required environment variable(s): {', '.join(missing)}"
        logger.warning(msg)
        warnings.append(msg)

    for w in warnings:
        logger.warning(w)

    app.config['CONFIG_MISSING_VARS'] = missing
    app.config['CONFIG_WARNINGS'] = warnings
    return {'missing': missing, 'warnings': warnings}
