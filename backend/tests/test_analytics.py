from datetime import timedelta
import re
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

    def limit(self, n):
        self._docs = self._docs[:n]
        return self

    def skip(self, n):
        self._docs = self._docs[n:]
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
            if k == '$or':
                if not any(self._matches(doc, sub) for sub in v):
                    return False
            elif isinstance(v, dict):
                val = doc.get(k)
                if '$gte' in v and (val is None or val < v['$gte']):
                    return False
                if '$lte' in v and (val is None or val > v['$lte']):
                    return False
                if '$in' in v and val not in v['$in']:
                    return False
                if '$regex' in v:
                    flags = re.IGNORECASE if 'i' in v.get('$options', '') else 0
                    if not re.search(v['$regex'], str(val or ''), flags):
                        return False
            elif doc.get(k) != v:
                return False
        return True

    def find(self, query=None):
        return FakeCursor([dict(d) for d in self.docs if self._matches(d, query or {})])

    def count_documents(self, query=None):
        return sum(1 for d in self.docs if self._matches(d, query or {}))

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
            if any(existing.get(field) == copy.get(field) for existing in self.docs):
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
def analytics_env():
    fake_db = FakeDatabase()
    app = create_app(TestConfig)
    set_test_db(fake_db)
    client = app.test_client()
    yield app, client, fake_db
    set_test_db(None)


def _auth_headers(client, email='analytics@example.com', name='Analyst'):
    client.post('/api/auth/register', json={'name': name, 'email': email, 'password': 'StrongPassword123'})
    login = client.post('/api/auth/login', json={'email': email, 'password': 'StrongPassword123'})
    return {'Authorization': f'Bearer {login.get_json()["access_token"]}'}


def test_analytics_overview_categories_trends_filtering_and_isolation(analytics_env):
    _, client, _ = analytics_env
    assert client.get('/api/analytics/overview').status_code == 401
    assert client.get('/api/analytics/categories').status_code == 401

    headers_a = _auth_headers(client, 'ana_a@example.com', 'User A')
    headers_b = _auth_headers(client, 'ana_b@example.com', 'User B')

    # Date validation
    assert client.get('/api/analytics/overview?start_date=bad-date', headers=headers_a).status_code == 400
    assert client.get('/api/analytics/overview?start_date=2026-12-10&end_date=2026-12-01', headers=headers_a).status_code == 400
    assert client.get('/api/analytics/income-expenses?granularity=hourly', headers=headers_a).status_code == 400

    # Empty records handled cleanly
    empty_ov = client.get('/api/analytics/overview', headers=headers_a).get_json()['overview']
    assert empty_ov['has_data'] is False
    assert empty_ov['total_income'] == 0
    assert empty_ov['total_expenses'] == 0

    # Seed User A data across Nov & Dec 2026
    client.put('/api/profile', json={'monthly_income': 50000, 'monthly_budget': 25000}, headers=headers_a)
    client.post('/api/transactions', json={'type': 'income', 'title': 'Nov Salary', 'amount': 50000, 'category': 'Salary', 'date': '2026-11-01'}, headers=headers_a)
    client.post('/api/transactions', json={'type': 'expense', 'title': 'Nov Rent', 'amount': 12000, 'category': 'Rent', 'date': '2026-11-03'}, headers=headers_a)
    client.post('/api/transactions', json={'type': 'income', 'title': 'Dec Salary', 'amount': 50000, 'category': 'Salary', 'date': '2026-12-01'}, headers=headers_a)
    client.post('/api/transactions', json={'type': 'income', 'title': 'Freelance', 'amount': 10000, 'category': 'Freelancing', 'date': '2026-12-05'}, headers=headers_a)
    client.post('/api/transactions', json={'type': 'expense', 'title': 'Dec Rent', 'amount': 12000, 'category': 'Rent', 'date': '2026-12-02'}, headers=headers_a)
    client.post('/api/transactions', json={'type': 'expense', 'title': 'Swiggy Meal', 'amount': 3000, 'category': 'Food', 'date': '2026-12-06'}, headers=headers_a)
    client.post('/api/savings-goals', json={'name': 'Emergency', 'target_amount': 40000, 'saved_amount': 20000}, headers=headers_a)

    ov = client.get('/api/analytics/overview?start_date=2026-12-01&end_date=2026-12-31', headers=headers_a).get_json()['overview']
    assert ov['has_data'] is True
    assert ov['total_income'] == 60000
    assert ov['total_expenses'] == 15000
    assert ov['net_savings'] == 45000
    assert ov['savings_rate_pct'] == 75.0
    assert ov['highest_spending_category']['category'] == 'Rent'
    assert ov['budget_utilization_pct'] == 60.0
    assert ov['savings_goal_completion_pct'] == 50.0
    assert len(ov['income_sources']) == 2

    # Weekly & Yearly income-expense aggregation
    weekly = client.get('/api/analytics/income-expenses?granularity=weekly', headers=headers_a).get_json()
    yearly = client.get('/api/analytics/income-expenses?granularity=yearly', headers=headers_a).get_json()
    assert len(weekly['series']) >= 2
    assert len(yearly['series']) == 1
    assert yearly['series'][0]['income'] == 110000
    assert yearly['savings_growth'][-1]['cumulative_savings'] == 83000

    # Categories & Trends + Isolation
    cats = client.get('/api/analytics/categories', headers=headers_a).get_json()
    assert cats['total_expenses'] == 27000
    assert cats['expense_categories'][0]['category'] == 'Rent'

    trends = client.get('/api/analytics/trends', headers=headers_a).get_json()
    assert len(trends['daily_trends']) >= 4

    ov_b = client.get('/api/analytics/overview', headers=headers_b).get_json()['overview']
    assert ov_b['total_income'] == 0
    assert ov_b['transaction_count'] == 0


def test_reports_generation_pdf_csv_download_and_isolation(analytics_env):
    _, client, _ = analytics_env
    assert client.get('/api/reports').status_code == 401
    assert client.post('/api/reports/generate', json={}).status_code == 401

    headers_a = _auth_headers(client, 'rep_a@example.com', 'Report A')
    headers_b = _auth_headers(client, 'rep_b@example.com', 'Report B')

    assert client.post('/api/reports/generate', json={'report_type': 'custom'}, headers=headers_a).status_code == 400

    client.put('/api/profile', json={'monthly_income': 40000, 'monthly_budget': 20000}, headers=headers_a)
    client.post('/api/transactions', json={'type': 'income', 'title': 'Salary', 'amount': 40000, 'category': 'Salary', 'date': '2026-12-01'}, headers=headers_a)
    client.post('/api/transactions', json={'type': 'expense', 'title': 'Rent', 'amount': 11000, 'category': 'Rent', 'date': '2026-12-02'}, headers=headers_a)
    client.post('/api/transactions', json={'type': 'expense', 'title': 'Groceries', 'amount': 4000, 'category': 'Food', 'date': '2026-12-06'}, headers=headers_a)

    gen = client.post('/api/reports/generate', json={'report_type': 'monthly', 'month': '2026-12'}, headers=headers_a)
    assert gen.status_code == 201
    report = gen.get_json()['report']
    rid = report['id']
    assert report['summary']['total_income'] == 40000
    assert report['summary']['total_expenses'] == 15000
    assert report['summary']['net_savings'] == 25000

    # Secure PDF & CSV download for owner, 404 for another user
    pdf_resp = client.get(f'/api/reports/{rid}/download?format=pdf', headers=headers_a)
    assert pdf_resp.status_code == 200
    assert pdf_resp.mimetype == 'application/pdf'
    assert pdf_resp.data[:4] == b'%PDF'

    csv_resp = client.get(f'/api/reports/{rid}/download?format=csv', headers=headers_a)
    assert csv_resp.status_code == 200
    csv_text = csv_resp.data.decode('utf-8')
    assert 'Groceries' in csv_text
    assert '40000' in csv_text

    assert client.get(f'/api/reports/{rid}/download?format=pdf', headers=headers_b).status_code == 404
    assert len(client.get('/api/reports', headers=headers_a).get_json()['reports']) == 1
    assert len(client.get('/api/reports', headers=headers_b).get_json()['reports']) == 0


def test_patterns_simulator_comparisons_recurring_and_ai_explanation(analytics_env):
    _, client, fake_db = analytics_env
    headers = _auth_headers(client, 'intel@example.com', 'Intel User')

    # Insufficient data returns honest empty patterns
    empty_pat = client.get('/api/analytics/spending-patterns', headers=headers).get_json()['patterns']
    assert empty_pat['has_data'] is False

    # Seed Nov & Dec 2026 data with recurring bills (amount change) and weekday/weekend activity
    client.put('/api/profile', json={'monthly_income': 50000, 'monthly_budget': 25000}, headers=headers)
    # Two same-day coffees should NOT be flagged as a recurring monthly subscription
    client.post('/api/transactions', json={'type': 'expense', 'title': 'Local Coffee', 'amount': 200, 'category': 'Food', 'date': '2026-12-07'}, headers=headers)
    client.post('/api/transactions', json={'type': 'expense', 'title': 'Local Coffee', 'amount': 220, 'category': 'Food', 'date': '2026-12-07'}, headers=headers)

    # Recurring Rent & Broadband across Nov and Dec (Broadband increased from 799 -> 999)
    client.post('/api/transactions', json={'type': 'income', 'title': 'Salary', 'amount': 50000, 'category': 'Salary', 'date': '2026-11-01'}, headers=headers)
    client.post('/api/transactions', json={'type': 'expense', 'title': 'Apartment Rent', 'amount': 12000, 'category': 'Rent', 'date': '2026-11-03'}, headers=headers)
    client.post('/api/transactions', json={'type': 'expense', 'title': 'Fiber Broadband', 'amount': 799, 'category': 'Bills', 'date': '2026-11-05'}, headers=headers)
    client.post('/api/transactions', json={'type': 'expense', 'title': 'Mall Shopping', 'amount': 3000, 'category': 'Shopping', 'date': '2026-11-15'}, headers=headers)

    client.post('/api/transactions', json={'type': 'income', 'title': 'Salary', 'amount': 50000, 'category': 'Salary', 'date': '2026-12-01'}, headers=headers)
    client.post('/api/transactions', json={'type': 'expense', 'title': 'Apartment Rent', 'amount': 12000, 'category': 'Rent', 'date': '2026-12-03'}, headers=headers)
    client.post('/api/transactions', json={'type': 'expense', 'title': 'Fiber Broadband', 'amount': 999, 'category': 'Bills', 'date': '2026-12-05'}, headers=headers)
    client.post('/api/transactions', json={'type': 'expense', 'title': 'Weekend Shopping', 'amount': 6500, 'category': 'Shopping', 'date': '2026-12-06'}, headers=headers)
    client.post('/api/savings-goals', json={'name': 'Reserve', 'target_amount': 60000, 'saved_amount': 10000}, headers=headers)

    # Module 3: Spending patterns
    pat = client.get('/api/analytics/spending-patterns', headers=headers).get_json()['patterns']
    assert pat['has_data'] is True
    assert pat['highest_categories'][0]['category'] == 'Rent'
    assert len(pat['observations']) >= 2

    # Module 4: Simulator does not mutate DB records
    tx_count_before = len(fake_db.transactions.docs)
    sim_res = client.post(
        '/api/analytics/simulate',
        json={
            'month': '2026-12',
            'expense_reductions': {'Shopping': 2000},
            'savings_contribution_delta': 1000,
            'major_purchase_amount': 12000,
            'major_purchase_months': 12,
        },
        headers=headers,
    )
    assert sim_res.status_code == 200
    sim = sim_res.get_json()['simulation']
    assert sim['hypothetical'] is True
    assert sim['simulated']['monthly_expenses'] < sim['current']['monthly_expenses']
    assert sim['simulated']['twelve_month_projection'] == sim['simulated']['monthly_savings'] * 12
    assert len(fake_db.transactions.docs) == tx_count_before

    # Module 5: Comparisons (month & missing-history year)
    comp = client.get('/api/analytics/comparisons?mode=month&reference_date=2026-12-10', headers=headers).get_json()['comparison']
    assert comp['metrics']['expenses']['current'] == 19919
    assert comp['metrics']['expenses']['previous'] == 15799
    assert comp['metrics']['expenses']['abs_diff'] == 4120
    assert any(i['category'] == 'Shopping' for i in comp['spending_increases'])

    year_comp = client.get('/api/analytics/comparisons?mode=year&reference_date=2026-12-10', headers=headers).get_json()['comparison']
    assert year_comp['incomplete_period'] is True
    assert year_comp['metrics']['expenses']['pct_change'] is None

    # Module 6: AI Explanation
    exp = client.post('/api/analytics/ai-explanation', json={'question': 'Why did my expenses increase?'}, headers=headers)
    assert exp.status_code == 200
    exp_body = exp.get_json()['ai_explanation']
    assert exp_body['has_data'] is True
    assert 'Shopping' in exp_body['explanation']
    assert len(exp_body['actual_facts']) >= 2

    # Module 7: Recurring expenses (excludes same-day coffee; detects Rent & Broadband price hike)
    rec = client.get('/api/analytics/recurring-expenses', headers=headers).get_json()['recurring']
    titles = [p['title'] for p in rec['patterns']]
    assert 'Apartment Rent' in titles
    assert 'Fiber Broadband' in titles
    assert 'Local Coffee' not in titles
    broadband = next(p for p in rec['patterns'] if p['title'] == 'Fiber Broadband')
    assert broadband['amount_changed'] is True
    assert broadband['amount_change_diff'] == 200

    # Confirm/Dismiss persistence
    upd = client.put(f"/api/analytics/recurring-expenses/{broadband['pattern_key']}/status", json={'status': 'confirmed'}, headers=headers)
    assert upd.status_code == 200
    rec_after = client.get('/api/analytics/recurring-expenses', headers=headers).get_json()['recurring']
    assert next(p for p in rec_after['patterns'] if p['title'] == 'Fiber Broadband')['status'] == 'confirmed'
