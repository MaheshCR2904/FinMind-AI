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
    DEBUG = FLASK_ENV == 'development'
    TESTING = False
    HOST = os.getenv('HOST', '127.0.0.1')
    PORT = _parse_int(os.getenv('PORT'), 5000)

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

    # Password reset email delivery flag (SMTP not configured by default)
    EMAIL_DELIVERY_CONFIGURED = bool(os.getenv('SMTP_HOST', '').strip())
    PASSWORD_RESET_EXPIRES_MINUTES = _parse_int(
        os.getenv('PASSWORD_RESET_EXPIRES_MINUTES'), 15
    )

    # MongoDB Atlas configuration (no hardcoded credentials)
    MONGO_URI = os.getenv('MONGO_URI', '')
    MONGO_DB_NAME = os.getenv('MONGO_DB_NAME', 'finmind_ai')

    # CORS configuration allowing the Vite React frontend
    CORS_ORIGINS = [
        origin.strip()
        for origin in os.getenv('CORS_ORIGINS', 'http://localhost:5173').split(',')
        if origin.strip()
    ]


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

    if missing:
        msg = f"Missing required environment variable(s): {', '.join(missing)}"
        logger.warning(msg)
        warnings.append(msg)

    for w in warnings:
        logger.warning(w)

    app.config['CONFIG_MISSING_VARS'] = missing
    app.config['CONFIG_WARNINGS'] = warnings
    return {'missing': missing, 'warnings': warnings}
