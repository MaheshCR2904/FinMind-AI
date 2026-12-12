from datetime import timedelta
from unittest.mock import patch
from bson import ObjectId
from pymongo import DESCENDING
from pymongo.errors import DuplicateKeyError
import pytest

from app import create_app
from config import Config
from database.mongodb import set_test_db
from services.ai_provider import strip_pii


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

    def limit(self, n):
        self._docs = self._docs[:n]
        return self

    def __iter__(self):
        return iter(self._docs)


class FakeCollection:
    def __init__(self):
        self.docs = []
        self.unique_compound = []
        self.unique_single = set()

    def create_index(self, keys, unique=False, **_kwargs):
        if unique and len(keys) == 1:
            self.unique_single.add(keys[0][0])
        elif unique and len(keys) > 1:
            self.unique_compound.append(tuple(k[0] for k in keys))

    def _matches(self, doc, query):
        for k, v in query.items():
            if isinstance(v, dict) and '$in' in v:
                if doc.get(k) not in v['$in']:
                    return False
            elif doc.get(k) != v:
                return False
        return True

    def find(self, query=None):
        query = query or {}
        return FakeCursor([dict(d) for d in self.docs if self._matches(d, query)])

    def find_one(self, query, projection=None):
        for doc in self.docs:
            if self._matches(doc, query):
                return dict(doc)
        return None

    def insert_one(self, doc):
        copy = dict(doc)
        if '_id' not in copy:
            copy['_id'] = ObjectId()
        for field in self.unique_single:
            val = copy.get(field)
            if any(existing.get(field) == val for existing in self.docs):
                raise DuplicateKeyError(f'Duplicate single key {field}')
        for fields in self.unique_compound:
            key_tuple = tuple(copy.get(f) for f in fields)
            if any(tuple(existing.get(f) for f in fields) == key_tuple for existing in self.docs):
                raise DuplicateKeyError(f'Duplicate compound key {fields}')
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
    OPENAI_API_KEY = ''
    GEMINI_API_KEY = ''


@pytest.fixture()
def ai_env():
    fake_db = FakeDatabase()
    app = create_app(TestConfig)
    set_test_db(fake_db)
    client = app.test_client()
    yield app, client, fake_db
    set_test_db(None)


def _auth_headers(client, email='aiuser@example.com', name='Asha'):
    client.post('/api/auth/register', json={'name': name, 'email': email, 'password': 'StrongPassword123'})
    login = client.post('/api/auth/login', json={'email': email, 'password': 'StrongPassword123'})
    token = login.get_json()['access_token']
    return {'Authorization': f'Bearer {token}'}, login.get_json()['user']['id']


def test_pii_stripping_and_ai_status(ai_env):
    _, client, _ = ai_env
    headers, _ = _auth_headers(client)

    cleaned = strip_pii({
        'user_id': 'u123',
        'email': 'secret@example.com',
        'name': 'Secret Person',
        'monthly_expenses': 18000,
    })
    assert 'user_id' not in cleaned
    assert 'email' not in cleaned
    assert 'name' not in cleaned
    assert cleaned['monthly_expenses'] == 18000

    status_res = client.get('/api/ai/status', headers=headers)
    assert status_res.status_code == 200
    assert status_res.get_json()['provider']['configured'] is False


def test_analyzer_empty_account_and_real_data_insights_with_isolation(ai_env):
    app, client, fake_db = ai_env

    # Rejects unauthenticated calls
    assert client.post('/api/ai/analyze-finances', json={}).status_code == 401
    assert client.get('/api/ai/insights').status_code == 401

    headers_a, uid_a = _auth_headers(client, 'usera@example.com', 'User A')
    headers_b, _ = _auth_headers(client, 'userb@example.com', 'User B')

    # Empty account returns has_data=False and 0 fabricated insights
    empty_res = client.post('/api/ai/analyze-finances', json={'month': '2026-12'}, headers=headers_a)
    assert empty_res.status_code == 200
    assert empty_res.get_json()['analysis']['has_data'] is False
    assert empty_res.get_json()['analysis']['insights'] == []

    # Seed realistic data for User A across Nov and Dec 2026
    client.put('/api/profile', json={'monthly_income': 40000, 'monthly_budget': 20000}, headers=headers_a)
    client.post('/api/transactions', json={'type': 'income', 'title': 'Salary', 'amount': 40000, 'category': 'Salary', 'date': '2026-12-01'}, headers=headers_a)
    client.post('/api/transactions', json={'type': 'expense', 'title': 'Nov Food', 'amount': 2500, 'category': 'Food', 'date': '2026-11-10'}, headers=headers_a)
    client.post('/api/transactions', json={'type': 'expense', 'title': 'Dec Food Spike', 'amount': 4000, 'category': 'Food', 'date': '2026-12-08'}, headers=headers_a)
    client.post('/api/transactions', json={'type': 'expense', 'title': 'House Rent', 'amount': 12000, 'category': 'Rent', 'date': '2026-12-02'}, headers=headers_a)

    res = client.post('/api/ai/analyze-finances', json={'month': '2026-12'}, headers=headers_a)
    assert res.status_code == 200
    body = res.get_json()['analysis']
    assert body['has_data'] is True
    assert body['snapshot']['monthly_expenses'] == 16000
    assert body['snapshot']['budget_utilization_pct'] == 80.0
    assert any('60.0%' in i['description'] or 'Food' in i['title'] for i in body['insights'])

    # Persisted in MongoDB ai_insights for User A, isolated from User B
    insights_a = client.get('/api/ai/insights?month=2026-12', headers=headers_a).get_json()['insights']
    insights_b = client.get('/api/ai/insights?month=2026-12', headers=headers_b).get_json()['insights']
    assert len(insights_a) >= 3
    assert insights_b == []
    assert all(d['user_id'] == uid_a for d in fake_db.ai_insights.docs)

    # Configured LLM path uses structured JSON cleanly without leaking PII
    app.config['OPENAI_API_KEY'] = 'test-fake-key-for-mock'
    mock_llm_payload = {
        'executive_summary': 'Your December expenses of ₹16,000 leave ₹24,000 surplus.',
        'insights': [
            {
                'type': 'spending_spike',
                'title': 'Food up 60% MoM',
                'description': 'Food grew from ₹2,500 to ₹4,000.',
                'severity': 'medium',
                'recommendation': 'Set a ₹3,000 monthly food cap.',
            }
        ],
    }
    with patch('services.ai_analyzer_service.generate_structured_json', return_value=(mock_llm_payload, {'configured': True, 'provider': 'openai', 'model': 'gpt-4o-mini'}, None)):
        llm_res = client.post('/api/ai/analyze-finances', json={'month': '2026-12'}, headers=headers_a)
    assert llm_res.status_code == 200
    llm_body = llm_res.get_json()['analysis']
    assert llm_body['ai_source'] == 'llm'
    assert llm_body['insights'][0]['title'] == 'Food up 60% MoM'


def test_budget_recommendations_adaptive_allocations_and_validation(ai_env):
    _, client, _ = ai_env
    assert client.post('/api/ai/budget-recommendations', json={}).status_code == 401

    headers, _ = _auth_headers(client, 'budget@example.com', 'Budget User')
    bad = client.post('/api/ai/budget-recommendations', json={'monthly_income': -500}, headers=headers)
    assert bad.status_code == 400

    # High essential commitments (~63% of ₹35,000) should NOT blindly force 50/30/20
    client.put('/api/profile', json={'monthly_income': 35000, 'monthly_budget': 28000}, headers=headers)
    client.post('/api/transactions', json={'type': 'expense', 'title': 'Rent', 'amount': 18000, 'category': 'Rent', 'date': '2026-12-01'}, headers=headers)
    client.post('/api/transactions', json={'type': 'expense', 'title': 'Electricity & Fiber', 'amount': 4000, 'category': 'Bills', 'date': '2026-12-03'}, headers=headers)
    client.post('/api/transactions', json={'type': 'expense', 'title': 'Mall Shopping', 'amount': 9500, 'category': 'Shopping', 'date': '2026-12-05'}, headers=headers)
    client.post('/api/savings-goals', json={'name': 'Emergency Fund', 'target_amount': 60000, 'saved_amount': 10000}, headers=headers)

    res = client.post('/api/ai/budget-recommendations', json={'month': '2026-12'}, headers=headers)
    assert res.status_code == 200
    plan = res.get_json()['budget_plan']
    assert plan['has_data'] is True
    assert plan['monthly_income'] == 35000
    split = plan['recommended_allocation']
    # Needs reflects ₹22,000 essential floor (> 50% of 35,000 = 17,500)
    assert split['needs'] >= 22000
    assert split['needs'] + split['wants'] + split['savings'] <= 35001
    assert any(item['category'] == 'Shopping' for item in plan['overspending_categories'])
    assert len(plan['recommendations']) >= 1


def test_ai_chat_assistant_context_history_and_isolation(ai_env):
    _, client, _ = ai_env
    assert client.post('/api/ai/chat', json={'prompt': 'Hi'}).status_code == 401
    assert client.get('/api/ai/chat/history').status_code == 401

    headers_a, _ = _auth_headers(client, 'chata@example.com', 'Chat A')
    headers_b, _ = _auth_headers(client, 'chatb@example.com', 'Chat B')

    empty_prompt = client.post('/api/ai/chat', json={'prompt': '   '}, headers=headers_a)
    assert empty_prompt.status_code == 400

    client.put('/api/profile', json={'monthly_income': 45000, 'monthly_budget': 20000}, headers=headers_a)
    client.post('/api/transactions', json={'type': 'expense', 'title': 'Rent', 'amount': 12000, 'category': 'Rent', 'date': '2026-12-02'}, headers=headers_a)
    client.post('/api/transactions', json={'type': 'expense', 'title': 'Swiggy Dinner', 'amount': 3500, 'category': 'Food', 'date': '2026-12-06'}, headers=headers_a)

    turn1 = client.post('/api/ai/chat', json={'prompt': 'How much did I spend this month?', 'month': '2026-12'}, headers=headers_a)
    assert turn1.status_code == 200
    body1 = turn1.get_json()
    session_id = body1['session']['id']
    assert '15,500' in body1['reply']

    # Second turn in same session + budget question
    turn2 = client.post('/api/ai/chat', json={'prompt': 'Am I exceeding my monthly budget?', 'session_id': session_id, 'month': '2026-12'}, headers=headers_a)
    assert turn2.status_code == 200
    assert '4,500' in turn2.get_json()['reply']

    # History retrieved cleanly for User A, blocked/isolated from User B
    hist_a = client.get(f'/api/ai/chat/history?session_id={session_id}', headers=headers_a)
    assert hist_a.status_code == 200
    assert len(hist_a.get_json()['messages']) == 4

    assert client.get(f'/api/ai/chat/history?session_id={session_id}', headers=headers_b).status_code == 404
    assert client.post('/api/ai/chat', json={'prompt': 'Leak test', 'session_id': session_id}, headers=headers_b).status_code == 404
    assert client.delete(f'/api/ai/chat/history/{session_id}', headers=headers_b).status_code == 404
    assert client.delete(f'/api/ai/chat/history/{session_id}', headers=headers_a).status_code == 200


def test_smart_expense_categorizer_and_financial_health_score(ai_env):
    _, client, _ = ai_env
    assert client.post('/api/ai/categorize-expense', json={'description': 'Swiggy'}).status_code == 401
    assert client.get('/api/ai/financial-health').status_code == 401

    headers, _ = _auth_headers(client, 'cathealth@example.com', 'Health User')

    samples = [
        ('Swiggy food order', 'expense', 'Food'),
        ('Petrol filling', 'expense', 'Transportation'),
        ('Amazon shopping', 'expense', 'Shopping'),
        ('Electricity bill', 'expense', 'Bills'),
        ('Monthly Salary payout', 'income', 'Salary'),
    ]
    for desc, tx_type, expected_cat in samples:
        res = client.post('/api/ai/categorize-expense', json={'description': desc, 'type': tx_type}, headers=headers)
        assert res.status_code == 200
        assert res.get_json()['suggested_category'] == expected_cat

    # Empty account does not fabricate a score or penalize for missing debt
    empty_health = client.get('/api/ai/financial-health', headers=headers).get_json()['financial_health']
    assert empty_health['has_data'] is False
    assert empty_health['score'] is None

    # Healthy finances with budget + goal progress produce explainable breakdown
    client.put('/api/profile', json={'monthly_income': 50000, 'monthly_budget': 25000}, headers=headers)
    client.post('/api/transactions', json={'type': 'expense', 'title': 'Rent', 'amount': 12000, 'category': 'Rent', 'date': '2026-12-01'}, headers=headers)
    client.post('/api/transactions', json={'type': 'expense', 'title': 'Food', 'amount': 4000, 'category': 'Food', 'date': '2026-12-05'}, headers=headers)
    client.post('/api/savings-goals', json={'name': 'Reserve', 'target_amount': 50000, 'saved_amount': 35000}, headers=headers)

    health = client.get('/api/ai/financial-health?month=2026-12', headers=headers).get_json()['financial_health']
    assert health['has_data'] is True
    assert 75 <= health['score'] <= 100
    assert health['category'] in ('Good', 'Excellent')
    assert len(health['breakdown']) >= 3
    assert 'debt' in health['explanation'].lower()


def test_smart_alerts_deduplication_read_status_and_forecasting(ai_env):
    _, client, fake_db = ai_env
    assert client.get('/api/ai/alerts').status_code == 401
    assert client.get('/api/ai/forecasts').status_code == 401

    headers_a, uid_a = _auth_headers(client, 'alerts@example.com', 'Alerts User')
    headers_b, _ = _auth_headers(client, 'alerts_other@example.com', 'Other User')

    # Empty account has no forecast data yet
    empty_fc = client.get('/api/ai/forecasts', headers=headers_a).get_json()['forecast']
    assert empty_fc['has_data'] is False
    assert empty_fc['predicted_next_month_expenses'] == 0

    # Multi-month data exceeding ₹20,000 budget triggers overrun risk & alerts
    client.put('/api/profile', json={'monthly_income': 40000, 'monthly_budget': 20000}, headers=headers_a)
    client.post('/api/transactions', json={'type': 'income', 'title': 'Salary', 'amount': 40000, 'category': 'Salary', 'date': '2026-10-01'}, headers=headers_a)
    client.post('/api/transactions', json={'type': 'expense', 'title': 'Oct Spend', 'amount': 18000, 'category': 'Rent', 'date': '2026-10-05'}, headers=headers_a)
    client.post('/api/transactions', json={'type': 'income', 'title': 'Salary', 'amount': 40000, 'category': 'Salary', 'date': '2026-11-01'}, headers=headers_a)
    client.post('/api/transactions', json={'type': 'expense', 'title': 'Nov Spend', 'amount': 21000, 'category': 'Rent', 'date': '2026-11-05'}, headers=headers_a)
    client.post('/api/transactions', json={'type': 'expense', 'title': 'Dec Rent', 'amount': 15000, 'category': 'Rent', 'date': '2026-12-01'}, headers=headers_a)
    client.post('/api/transactions', json={'type': 'expense', 'title': 'Dec Food', 'amount': 3000, 'category': 'Food', 'date': '2026-12-03'}, headers=headers_a)
    client.post('/api/transactions', json={'type': 'expense', 'title': 'Dec Shopping', 'amount': 6000, 'category': 'Shopping', 'date': '2026-12-07'}, headers=headers_a)
    client.post('/api/savings-goals', json={'name': 'Laptop Done', 'target_amount': 10000, 'saved_amount': 10000}, headers=headers_a)

    # First alerts call generates alerts; second call avoids duplicates
    res1 = client.get('/api/ai/alerts?month=2026-12', headers=headers_a).get_json()
    res2 = client.get('/api/ai/alerts?month=2026-12', headers=headers_a).get_json()
    assert len(res1['alerts']) >= 2
    assert len(res1['alerts']) == len(res2['alerts'])
    assert any(a['type'] == 'budget_exceeded' for a in res1['alerts'])
    assert any(a['type'] == 'goal_achieved' for a in res1['alerts'])

    first_alert_id = res1['alerts'][0]['id']
    # Cross-user mark-read blocked with 404
    assert client.put(f'/api/ai/alerts/{first_alert_id}/read', headers=headers_b).status_code == 404
    mark_res = client.put(f'/api/ai/alerts/{first_alert_id}/read', headers=headers_a)
    assert mark_res.status_code == 200
    assert mark_res.get_json()['alert']['is_read'] is True

    # Forecast separates historical series from projected next month & flags overrun risk
    fc = client.get('/api/ai/forecasts?month=2026-12', headers=headers_a).get_json()['forecast']
    assert fc['has_data'] is True
    assert len(fc['historical_series']) == 3
    assert all(pt['is_forecast'] is False for pt in fc['historical_series'])
    assert fc['predicted_next_month_expenses'] > 20000
    assert fc['overrun_risk'] is True
    assert 'not guaranteed' in fc['disclaimer'].lower()
    assert any(d['user_id'] == uid_a for d in fake_db.forecasts.docs)
