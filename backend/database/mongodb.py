import atexit
import logging
import certifi
from pymongo import ASCENDING, DESCENDING, MongoClient
from pymongo.errors import ConfigurationError, PyMongoError

logger = logging.getLogger(__name__)

_client = None
_db = None
_db_name = None
_init_error = None
_indexes_ready = False


def ensure_indexes(db):
    """Create required MongoDB indexes for auth and Phase 3 financial collections."""
    global _indexes_ready
    if db is None:
        return False

    try:
        # Phase 2 Auth indexes
        db.users.create_index([('email', ASCENDING)], unique=True, name='uniq_users_email')
        db.revoked_tokens.create_index([('jti', ASCENDING)], unique=True, name='uniq_revoked_jti')
        db.revoked_tokens.create_index([('expires_at', ASCENDING)], expireAfterSeconds=0, name='ttl_revoked_expires')
        db.password_reset_tokens.create_index([('token_hash', ASCENDING)], unique=True, name='uniq_reset_token_hash')
        db.password_reset_tokens.create_index([('expires_at', ASCENDING)], expireAfterSeconds=0, name='ttl_reset_expires')
        db.email_verification_codes.create_index([('email', ASCENDING), ('created_at', DESCENDING)], name='idx_verify_email_created')
        db.email_verification_codes.create_index([('expires_at', ASCENDING)], expireAfterSeconds=0, name='ttl_verify_expires')

        # Phase 3 Financial collections indexes
        db.transactions.create_index([('user_id', ASCENDING), ('date', DESCENDING)], name='idx_tx_user_date')
        db.transactions.create_index(
            [('user_id', ASCENDING), ('type', ASCENDING), ('category', ASCENDING)],
            name='idx_tx_user_type_cat',
        )
        db.savings_goals.create_index([('user_id', ASCENDING), ('status', ASCENDING)], name='idx_goals_user_status')
        db.financial_profiles.create_index([('user_id', ASCENDING)], unique=True, name='uniq_profile_user')
        db.user_settings.create_index([('user_id', ASCENDING)], unique=True, name='uniq_settings_user')

        # Phase 4 AI collections indexes
        db.chat_sessions.create_index([('user_id', ASCENDING), ('updated_at', DESCENDING)], name='idx_chat_sessions_user_updated')
        db.chat_messages.create_index(
            [('user_id', ASCENDING), ('session_id', ASCENDING), ('created_at', ASCENDING)],
            name='idx_chat_messages_session_created',
        )
        db.ai_insights.create_index([('user_id', ASCENDING), ('created_at', DESCENDING)], name='idx_ai_insights_user_created')
        db.financial_alerts.create_index(
            [('user_id', ASCENDING), ('dedupe_key', ASCENDING)],
            unique=True,
            name='uniq_alerts_user_dedupe',
        )
        db.financial_alerts.create_index(
            [('user_id', ASCENDING), ('is_read', ASCENDING), ('created_at', DESCENDING)],
            name='idx_alerts_user_read',
        )
        db.forecasts.create_index([('user_id', ASCENDING), ('created_at', DESCENDING)], name='idx_forecasts_user_created')

        # Phase 5 Analytics & Reports collections indexes
        db.reports.create_index([('user_id', ASCENDING), ('created_at', DESCENDING)], name='idx_reports_user_created')
        db.recurring_patterns.create_index(
            [('user_id', ASCENDING), ('pattern_key', ASCENDING)],
            unique=True,
            name='uniq_recurring_user_key',
        )

        # Phase 7 FinMind Connect collections & indexes
        db.transactions.create_index(
            [('user_id', ASCENDING), ('source', ASCENDING), ('date', DESCENDING)],
            name='idx_tx_user_source_date',
        )
        db.transactions.create_index(
            [('user_id', ASCENDING), ('external_transaction_id', ASCENDING)],
            name='idx_tx_user_ext_id',
        )
        db.connected_accounts.create_index(
            [('user_id', ASCENDING), ('created_at', DESCENDING)],
            name='idx_conn_user_created',
        )
        db.account_consents.create_index(
            [('user_id', ASCENDING), ('created_at', DESCENDING)],
            name='idx_consent_user_created',
        )
        db.account_consents.create_index(
            [('provider_consent_id', ASCENDING)],
            name='idx_consent_provider_id',
        )
        db.account_sync_logs.create_index(
            [('user_id', ASCENDING), ('started_at', DESCENDING)],
            name='idx_sync_logs_user_started',
        )
        db.statement_import_batches.create_index(
            [('user_id', ASCENDING), ('created_at', DESCENDING)],
            name='idx_import_batches_user_created',
        )
        db.category_rules.create_index(
            [('user_id', ASCENDING), ('merchant_key', ASCENDING)],
            unique=True,
            name='uniq_category_rules_user_merchant',
        )

        _indexes_ready = True
        return True
    except PyMongoError as exc:
        logger.warning('Could not ensure MongoDB indexes yet: %s', exc)
        return False


def init_db(app):
    """
    Initialize the PyMongo MongoDB Atlas client using MONGO_URI from config.
    Handles missing/invalid URIs gracefully without crashing app startup.
    """
    global _client, _db, _db_name, _init_error, _indexes_ready

    mongo_uri = (app.config.get('MONGO_URI') or '').strip()
    _db_name = app.config.get('MONGO_DB_NAME', 'finmind_ai')
    _init_error = None
    _indexes_ready = False

    if not mongo_uri:
        _client = None
        _db = None
        _init_error = 'MONGO_URI environment variable is not set.'
        logger.warning(_init_error)
        return None

    if '<username>' in mongo_uri or '<password>' in mongo_uri or '<cluster-url>' in mongo_uri:
        _client = None
        _db = None
        _init_error = 'MONGO_URI still contains placeholder credentials.'
        logger.warning(_init_error)
        return None

    try:
        client_kwargs = {
            'serverSelectionTimeoutMS': 5000,
            'connectTimeoutMS': 5000,
            'socketTimeoutMS': 15000,
            'maxPoolSize': int(app.config.get('MONGO_MAX_POOL_SIZE', 25)),
            'minPoolSize': int(app.config.get('MONGO_MIN_POOL_SIZE', 2)),
            'retryWrites': True,
        }
        if mongo_uri.startswith('mongodb+srv://'):
            client_kwargs['tlsCAFile'] = certifi.where()

        _client = MongoClient(mongo_uri, **client_kwargs)
        _db = _client[_db_name]
        atexit.register(close_db)

        # Ensure required unique and TTL indexes on startup (non-fatal if DB unreachable)
        if not app.config.get('TESTING'):
            ensure_indexes(_db)

        return _db
    except (ConfigurationError, PyMongoError, ValueError) as exc:
        _client = None
        _db = None
        _init_error = f'Failed to initialize MongoDB client: {exc}'
        logger.error(_init_error)
        return None


def set_test_db(db):
    """Allow isolated test suites to inject a dedicated test database handle."""
    global _db, _db_name, _init_error
    _db = db
    _db_name = db.name if db is not None else None
    _init_error = None
    if db is not None:
        ensure_indexes(db)


def get_db():
    """Return the active PyMongo database instance or raise a clear error."""
    if _db is None:
        raise RuntimeError(
            _init_error or 'MongoDB connection is not initialized. Check MONGO_URI in backend/.env.'
        )
    return _db


def ping_db():
    """Test MongoDB Atlas connectivity using the admin ping command."""
    if _client is None:
        return {
            'connected': False,
            'status': 'not_configured',
            'database': _db_name,
            'error': _init_error or 'MongoDB client is not configured.',
        }

    try:
        _client.admin.command('ping')
        if not _indexes_ready and _db is not None:
            ensure_indexes(_db)
        return {
            'connected': True,
            'status': 'connected',
            'database': _db_name,
        }
    except PyMongoError as exc:
        return {
            'connected': False,
            'status': 'disconnected',
            'database': _db_name,
            'error': f'MongoDB ping failed: {exc}',
        }


def close_db():
    """Close the MongoDB client cleanly on shutdown."""
    global _client, _db, _indexes_ready
    if _client is not None:
        _client.close()
        _client = None
        _db = None
        _indexes_ready = False
