from datetime import timedelta
from bson import ObjectId
from pymongo import DESCENDING
from pymongo.errors import DuplicateKeyError
import pytest

from app import create_app
from config import Config
from database.mongodb import set_test_db


class FakeInsertResult:
    def __init__(self, inserted_id):
        self.inserted_id = inserted_id


class FakeDeleteResult:
    def __init__(self, deleted_count):
        self.deleted_count = deleted_count


class FakeCursor:
    def __init__(self, docs):
        self._docs = list(docs)

    def sort(self, key_spec):
        for field, direction in reversed(key_spec):
            reverse = direction == DESCENDING
            self._docs.sort(key=lambda d: d.get(field) or '', reverse=reverse)
        return self

    def skip(self, n):
        self._docs = self._docs[n:]
        return self

    def limit(self, n):
        self._docs = self._docs[:n]
        return self

    def __iter__(self):
        return iter(self._docs)


class FakeCollection:
    def __init__(self):
        self.docs = []
        self.unique_fields = set()

    def create_index(self, keys, unique=False, **_kwargs):
        if unique and len(keys) == 1:
            self.unique_fields.add(keys[0][0])

    def _matches(self, doc, query):
        for k, v in query.items():
            if k == '$or':
                if not any(self._matches(doc, sub) for sub in v):
                    return False
            elif isinstance(v, dict):
                val = doc.get(k)
                if '$gte' in v and (val is None or val < v['$gte']):
                    return False
                if '$lte' in v and (val is None or val > v['$lte']):
                    return False
                if '$regex' in v:
                    import re
                    flags = re.IGNORECASE if 'i' in v.get('$options', '') else 0
                    if not re.search(v['$regex'], str(val or ''), flags):
                        return False
            else:
                if doc.get(k) != v:
                    return False
        return True

    def find(self, query=None):
        query = query or {}
        return FakeCursor([dict(d) for d in self.docs if self._matches(d, query)])

    def count_documents(self, query=None):
        query = query or {}
        return sum(1 for d in self.docs if self._matches(d, query))

    def find_one(self, query, projection=None):
        for doc in self.docs:
            if self._matches(doc, query):
                return dict(doc)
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

    def find_one_and_update(self, query, update, return_document=True):
        for doc in self.docs:
            if self._matches(doc, query):
                if '$set' in update:
                    doc.update(update['$set'])
                return dict(doc)
        return None

    def update_one(self, query, update, upsert=False):
        res = self.find_one_and_update(query, update)
        if res is None and upsert:
            new_doc = dict(query)
            if '$setOnInsert' in update:
                new_doc.update(update['$setOnInsert'])
            if '$set' in update:
                new_doc.update(update['$set'])
            self.insert_one(new_doc)

    def delete_one(self, query):
        for idx, doc in enumerate(self.docs):
            if self._matches(doc, query):
                self.docs.pop(idx)
                return FakeDeleteResult(1)
        return FakeDeleteResult(0)

    def delete_many(self, query):
        before = len(self.docs)
        self.docs = [d for d in self.docs if not self._matches(d, query)]
        return FakeDeleteResult(before - len(self.docs))


class FakeDatabase:
    def __init__(self):
        self.name = 'finmind_ai_test'
        self.users = FakeCollection()
        self.revoked_tokens = FakeCollection()
        self.password_reset_tokens = FakeCollection()
        self.email_verification_codes = FakeCollection()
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
def auth_clients():
    fake_db = FakeDatabase()
    app = create_app(TestConfig)
    set_test_db(fake_db)
    client = app.test_client()

    def make_user_headers(name, email):
        client.post(
            '/api/auth/register',
            json={'name': name, 'email': email, 'password': 'StrongPassword123'},
        )
        login_res = client.post(
            '/api/auth/login',
            json={'email': email, 'password': 'StrongPassword123'},
        ).get_json()
        return {'Authorization': f"Bearer {login_res['access_token']}"}

    h1 = make_user_headers('User One', 'user1@example.com')
    h2 = make_user_headers('User Two', 'user2@example.com')
    yield client, h1, h2
    set_test_db(None)


def test_transactions_crud_filtering_validation_and_isolation(auth_clients):
    client, h1, h2 = auth_clients

    # Unauthenticated access blocked
    assert client.get('/api/transactions').status_code == 401

    # Invalid inputs rejected
    assert (
        client.post(
            '/api/transactions',
            headers=h1,
            json={'type': 'expense', 'title': 'Bad', 'amount': -10, 'category': 'Food', 'date': '2026-12-08'},
        ).status_code
        == 400
    )
    assert (
        client.post(
            '/api/transactions',
            headers=h1,
            json={'type': 'expense', 'title': 'Bad Date', 'amount': 100, 'category': 'Food', 'date': '08-12-2026'},
        ).status_code
        == 400
    )

    # Create income & expense (forged user_id in payload must be ignored)
    r_inc = client.post(
        '/api/transactions',
        headers=h1,
        json={
            'user_id': 'forged_id',
            'type': 'income',
            'title': 'Monthly Salary',
            'amount': 35000,
            'category': 'Salary',
            'description': 'December salary',
            'date': '2026-12-01',
        },
    )
    assert r_inc.status_code == 201

    r_exp = client.post(
        '/api/transactions',
        headers=h1,
        json={
            'type': 'expense',
            'title': 'Grocery Shopping',
            'amount': 1500,
            'category': 'Food',
            'description': 'Monthly groceries',
            'date': '2026-12-08',
        },
    )
    assert r_exp.status_code == 201
    exp_id = r_exp.get_json()['transaction']['id']

    # Filter & search
    assert client.get('/api/transactions?type=expense', headers=h1).get_json()['total'] == 1
    assert client.get('/api/transactions?search=grocery', headers=h1).get_json()['total'] == 1
    assert client.get('/api/transactions?category=Salary', headers=h1).get_json()['total'] == 1

    # User 2 isolation
    assert client.get('/api/transactions', headers=h2).get_json()['total'] == 0
    assert client.get(f'/api/transactions/{exp_id}', headers=h2).status_code == 404
    assert (
        client.put(f'/api/transactions/{exp_id}', headers=h2, json={'amount': 999}).status_code
        == 404
    )
    assert client.delete(f'/api/transactions/{exp_id}', headers=h2).status_code == 404

    # Update & delete by owner
    upd = client.put(f'/api/transactions/{exp_id}', headers=h1, json={'amount': 2000})
    assert upd.status_code == 200
    assert upd.get_json()['transaction']['amount'] == 2000

    assert client.delete(f'/api/transactions/{exp_id}', headers=h1).status_code == 200
    assert client.get(f'/api/transactions/{exp_id}', headers=h1).status_code == 404


def test_savings_goals_crud_progress_and_completion(auth_clients):
    client, h1, h2 = auth_clients

    # Reject saved > target
    bad = client.post(
        '/api/savings-goals',
        headers=h1,
        json={'name': 'Laptop', 'target_amount': 50000, 'saved_amount': 60000},
    )
    assert bad.status_code == 400

    created = client.post(
        '/api/savings-goals',
        headers=h1,
        json={
            'name': 'New Laptop',
            'description': 'Saving for a new laptop',
            'target_amount': 75000,
            'saved_amount': 15000,
            'deadline': '2027-06-30',
        },
    )
    assert created.status_code == 201
    goal = created.get_json()['goal']
    goal_id = goal['id']
    assert goal['progress_pct'] == 20.0
    assert goal['remaining_amount'] == 60000
    assert goal['status'] == 'active'

    # Add money exceeding target rejected
    assert (
        client.put(f'/api/savings-goals/{goal_id}', headers=h1, json={'add_amount': 70000}).status_code
        == 400
    )

    # Complete goal
    completed = client.put(f'/api/savings-goals/{goal_id}', headers=h1, json={'add_amount': 60000})
    assert completed.status_code == 200
    comp_goal = completed.get_json()['goal']
    assert comp_goal['saved_amount'] == 75000
    assert comp_goal['progress_pct'] == 100.0
    assert comp_goal['remaining_amount'] == 0
    assert comp_goal['status'] == 'completed'

    # Isolation check
    assert client.get('/api/savings-goals', headers=h2).get_json()['goals'] == []
    assert client.delete(f'/api/savings-goals/{goal_id}', headers=h2).status_code == 404
    assert client.delete(f'/api/savings-goals/{goal_id}', headers=h1).status_code == 200


def test_financial_profile_and_dashboard_summary(auth_clients):
    client, h1, _h2 = auth_clients

    client.post(
        '/api/transactions',
        headers=h1,
        json={'type': 'income', 'title': 'Salary', 'amount': 35000, 'category': 'Salary', 'date': '2026-12-01'},
    )
    client.post(
        '/api/transactions',
        headers=h1,
        json={'type': 'expense', 'title': 'Rent', 'amount': 8000, 'category': 'Rent', 'date': '2026-12-02'},
    )

    upd = client.put(
        '/api/profile',
        headers=h1,
        json={'monthly_income': 35000, 'monthly_budget': 20000, 'currency': 'INR'},
    )
    assert upd.status_code == 200
    prof = upd.get_json()['profile']
    assert prof['monthly_income'] == 35000
    assert prof['monthly_budget'] == 20000
    assert prof['available_budget'] == 15000

    fetched = client.get('/api/profile?month=2026-12', headers=h1).get_json()['profile']
    assert fetched['summary']['total_income'] == 35000
    assert fetched['summary']['total_expenses'] == 8000
    assert fetched['summary']['available_balance'] == 27000
    assert fetched['summary']['monthly_remaining_budget'] == 12000

    assert client.put('/api/profile', headers=h1, json={'monthly_budget': -100}).status_code == 400


def test_user_settings_persistence_and_validation(auth_clients):
    client, h1, _h2 = auth_clients

    initial = client.get('/api/settings', headers=h1)
    assert initial.status_code == 200
    assert initial.get_json()['settings']['currency'] == 'INR'

    upd = client.put(
        '/api/settings',
        headers=h1,
        json={'theme': 'dark', 'notifications': False, 'currency': 'USD', 'language': 'en'},
    )
    assert upd.status_code == 200
    saved = upd.get_json()['settings']
    assert saved['theme'] == 'dark'
    assert saved['notifications'] is False
    assert saved['currency'] == 'USD'
    assert saved['language'] == 'en'

    assert client.put('/api/settings', headers=h1, json={'theme': 'neon'}).status_code == 400
    assert client.put('/api/settings', headers=h1, json={'currency': 'XYZ'}).status_code == 400
