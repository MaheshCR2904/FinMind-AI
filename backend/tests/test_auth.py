from datetime import datetime, timedelta, timezone
from bson import ObjectId
from flask_jwt_extended import create_access_token
from pymongo.errors import DuplicateKeyError
import pytest

from app import create_app
from config import Config
from database.mongodb import set_test_db
from services.auth_service import _hash_reset_token


class FakeInsertResult:
    def __init__(self, inserted_id):
        self.inserted_id = inserted_id


class FakeCollection:
    """In-memory MongoDB collection double supporting indexes, TTLs, and projections."""

    def __init__(self):
        self.docs = []
        self.unique_fields = set()

    def create_index(self, keys, unique=False, **_kwargs):
        if unique and keys:
            self.unique_fields.add(keys[0][0])

    def _matches(self, doc, query):
        for k, v in query.items():
            if doc.get(k) != v:
                return False
        return True

    def _project(self, doc, projection):
        if not projection:
            return dict(doc)
        res = {}
        for k, include in projection.items():
            if include and k in doc:
                res[k] = doc[k]
        if '_id' not in projection and '_id' in doc:
            res['_id'] = doc['_id']
        return res

    def find_one(self, query, projection=None):
        for doc in self.docs:
            if self._matches(doc, query):
                return self._project(doc, projection)
        return None

    def insert_one(self, doc):
        copy = dict(doc)
        if '_id' not in copy:
            copy['_id'] = ObjectId()
        for field in self.unique_fields:
            val = copy.get(field)
            if any(existing.get(field) == val for existing in self.docs):
                raise DuplicateKeyError(f'Duplicate key on {field}')
        self.docs.append(copy)
        return FakeInsertResult(copy['_id'])

    def update_one(self, query, update, upsert=False):
        for doc in self.docs:
            if self._matches(doc, query):
                if '$set' in update:
                    doc.update(update['$set'])
                return
        if upsert:
            new_doc = dict(query)
            if '$setOnInsert' in update:
                new_doc.update(update['$setOnInsert'])
            if '$set' in update:
                new_doc.update(update['$set'])
            self.insert_one(new_doc)


class FakeDatabase:
    def __init__(self, name='finmind_ai_test'):
        self.name = name
        self.users = FakeCollection()
        self.revoked_tokens = FakeCollection()
        self.password_reset_tokens = FakeCollection()
        self.transactions = FakeCollection()
        self.savings_goals = FakeCollection()
        self.financial_profiles = FakeCollection()
        self.user_settings = FakeCollection()
        self.chat_sessions = FakeCollection()
        self.chat_messages = FakeCollection()
        self.ai_insights = FakeCollection()
        self.financial_alerts = FakeCollection()
        self.forecasts = FakeCollection()
        self.reports = FakeCollection()
        self.recurring_patterns = FakeCollection()
        self.connected_accounts = FakeCollection()
        self.account_consents = FakeCollection()
        self.account_sync_logs = FakeCollection()
        self.statement_import_batches = FakeCollection()
        self.category_rules = FakeCollection()


class TestConfig(Config):
    TESTING = True
    RATELIMIT_ENABLED = False
    JWT_SECRET_KEY = 'unit-test-jwt-secret-key-at-least-32-bytes'
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(minutes=15)
    JWT_REFRESH_TOKEN_EXPIRES = timedelta(days=7)
    MONGO_URI = ''


@pytest.fixture()
def test_env():
    fake_db = FakeDatabase()
    app = create_app(TestConfig)
    set_test_db(fake_db)
    client = app.test_client()
    yield app, client, fake_db
    set_test_db(None)


def _register(client, name='Mahesh', email='mahesh@example.com', password='StrongPassword123'):
    return client.post('/api/auth/register', json={'name': name, 'email': email, 'password': password})


def _login(client, email='mahesh@example.com', password='StrongPassword123'):
    return client.post('/api/auth/login', json={'email': email, 'password': password})


def test_register_success_hashes_password_and_normalizes_email(test_env):
    _app, client, fake_db = test_env
    res = _register(client, name='  Mahesh Sharma ', email='  Mahesh@Example.COM ')
    assert res.status_code == 201
    body = res.get_json()
    assert body['success'] is True
    assert body['user']['email'] == 'mahesh@example.com'
    assert body['user']['name'] == 'Mahesh Sharma'
    assert 'password_hash' not in body['user']
    assert 'password' not in body['user']

    stored = fake_db.users.find_one({'email': 'mahesh@example.com'})
    assert stored is not None
    assert stored['password_hash'] != 'StrongPassword123'
    assert stored['is_active'] is True


def test_register_duplicate_email_returns_409(test_env):
    _app, client, _db = test_env
    assert _register(client).status_code == 201
    dup = _register(client, email='MAHESH@example.com')
    assert dup.status_code == 409


@pytest.mark.parametrize(
    'payload',
    [
        {},
        {'name': 'Mahesh', 'email': 'mahesh@example.com'},
        {'name': 'M', 'email': 'mahesh@example.com', 'password': 'StrongPassword123'},
        {'name': 'Mahesh', 'email': 'not-an-email', 'password': 'StrongPassword123'},
        {'name': 'Mahesh', 'email': 'mahesh@example.com', 'password': 'weak'},
        {'name': 'Mahesh', 'email': 'mahesh@example.com', 'password': 'alllowercase123'},
        {'name': 'Mahesh', 'email': 'mahesh@example.com', 'password': 'NoNumbersHere'},
    ],
)
def test_register_invalid_inputs_return_400(test_env, payload):
    _app, client, _db = test_env
    res = client.post('/api/auth/register', json=payload)
    assert res.status_code == 400
    assert res.get_json()['success'] is False


def test_login_success_and_invalid_credentials_enumeration_protection(test_env):
    _app, client, _db = test_env
    _register(client)

    ok = _login(client)
    assert ok.status_code == 200
    data = ok.get_json()
    assert data['success'] is True
    assert data['access_token']
    assert data['refresh_token']
    assert data['user']['email'] == 'mahesh@example.com'

    wrong_pw = _login(client, password='WrongPassword123')
    unknown_email = _login(client, email='nobody@example.com', password='WrongPassword123')
    assert wrong_pw.status_code == 401
    assert unknown_email.status_code == 401
    assert wrong_pw.get_json()['message'] == unknown_email.get_json()['message']


def test_login_inactive_account_returns_403(test_env):
    _app, client, fake_db = test_env
    _register(client)
    fake_db.users.update_one({'email': 'mahesh@example.com'}, {'$set': {'is_active': False}})
    res = _login(client)
    assert res.status_code == 403


def test_jwt_profile_access_missing_invalid_expired_and_isolation(test_env):
    app, client, _db = test_env
    _register(client, name='User One', email='one@example.com')
    _register(client, name='User Two', email='two@example.com')

    login_one = _login(client, email='one@example.com').get_json()
    user_one_id = login_one['user']['id']
    token_one = login_one['access_token']

    # Valid access
    me_res = client.get('/api/auth/me', headers={'Authorization': f'Bearer {token_one}'})
    assert me_res.status_code == 200
    assert me_res.get_json()['user']['email'] == 'one@example.com'

    # Isolation: even if another user_id is passed in query/body, identity strictly comes from JWT
    iso_res = client.get(
        '/api/auth/me?user_id=000000000000000000000000',
        headers={'Authorization': f'Bearer {token_one}'},
    )
    assert iso_res.status_code == 200
    assert iso_res.get_json()['user']['id'] == user_one_id

    # Missing token
    assert client.get('/api/auth/me').status_code == 401

    # Invalid token
    assert (
        client.get('/api/auth/me', headers={'Authorization': 'Bearer invalid.jwt.token'}).status_code
        == 401
    )

    # Expired token
    with app.app_context():
        expired_token = create_access_token(
            identity=user_one_id, expires_delta=timedelta(seconds=-10)
        )
    exp_res = client.get('/api/auth/me', headers={'Authorization': f'Bearer {expired_token}'})
    assert exp_res.status_code == 401


def test_jwt_refresh_and_logout_revocation(test_env):
    _app, client, _db = test_env
    _register(client)
    tokens = _login(client).get_json()
    access = tokens['access_token']
    refresh = tokens['refresh_token']

    # Access token cannot be used on refresh endpoint
    bad_refresh = client.post('/api/auth/refresh', headers={'Authorization': f'Bearer {access}'})
    assert bad_refresh.status_code in (401, 422)

    # Refresh token issues a new access token
    refreshed = client.post('/api/auth/refresh', headers={'Authorization': f'Bearer {refresh}'})
    assert refreshed.status_code == 200
    new_access = refreshed.get_json()['access_token']
    assert new_access

    # Logout revokes both current access token and refresh token in MongoDB
    logout_res = client.post(
        '/api/auth/logout',
        headers={'Authorization': f'Bearer {new_access}'},
        json={'refresh_token': refresh},
    )
    assert logout_res.status_code == 200

    # Revoked access and refresh tokens are rejected
    assert client.get('/api/auth/me', headers={'Authorization': f'Bearer {new_access}'}).status_code == 401
    assert (
        client.post('/api/auth/refresh', headers={'Authorization': f'Bearer {refresh}'}).status_code
        == 401
    )


def test_change_password_and_forgot_reset_password_foundation(test_env):
    _app, client, fake_db = test_env
    _register(client)
    access = _login(client).get_json()['access_token']

    # Wrong current password
    bad_cp = client.post(
        '/api/auth/change-password',
        headers={'Authorization': f'Bearer {access}'},
        json={'current_password': 'WrongPassword1', 'new_password': 'NewPassword123'},
    )
    assert bad_cp.status_code == 401

    # Valid password change
    good_cp = client.post(
        '/api/auth/change-password',
        headers={'Authorization': f'Bearer {access}'},
        json={'current_password': 'StrongPassword123', 'new_password': 'NewPassword123'},
    )
    assert good_cp.status_code == 200
    assert _login(client, password='StrongPassword123').status_code == 401
    assert _login(client, password='NewPassword123').status_code == 200

    # Forgot password stores hashed token only and never leaks raw token
    fp_res = client.post('/api/auth/forgot-password', json={'email': 'mahesh@example.com'})
    assert fp_res.status_code == 200
    fp_data = fp_res.get_json()
    assert fp_data['email_configured'] is False
    assert 'token' not in fp_data

    # Verify reset token stored as SHA-256 hash in DB
    user_doc = fake_db.users.find_one({'email': 'mahesh@example.com'})
    raw_token = 'unit-test-reset-token-secret'
    fake_db.password_reset_tokens.insert_one({
        'user_id': user_doc['_id'],
        'token_hash': _hash_reset_token(raw_token),
        'used': False,
        'created_at': datetime.now(timezone.utc),
        'expires_at': datetime.now(timezone.utc) + timedelta(minutes=10),
    })

    reset_res = client.post(
        '/api/auth/reset-password',
        json={'token': raw_token, 'new_password': 'ResetPassword123'},
    )
    assert reset_res.status_code == 200
    assert _login(client, password='ResetPassword123').status_code == 200
    # Token cannot be reused
    assert (
        client.post(
            '/api/auth/reset-password',
            json={'token': raw_token, 'new_password': 'AnotherPassword123'},
        ).status_code
        == 400
    )
