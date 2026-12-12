from datetime import datetime, timedelta, timezone
import io

from fpdf import FPDF
from fpdf.enums import XPos, YPos
import pytest

from app import create_app
from config import Config
from database.mongodb import set_test_db
from integrations.account_aggregator.base_provider import AAProviderError
from integrations.account_aggregator.production_provider import ProductionAAProvider
from tests.test_analytics import FakeDatabase


class ConnectTestConfig(Config):
    TESTING = True
    RATELIMIT_ENABLED = False
    JWT_SECRET_KEY = 'connect-test-jwt-secret-key-at-least-32-bytes'
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(minutes=15)
    JWT_REFRESH_TOKEN_EXPIRES = timedelta(days=7)
    MONGO_URI = ''
    OPENAI_API_KEY = ''
    GEMINI_API_KEY = ''
    AA_PROVIDER_MODE = 'sandbox'
    AA_PRODUCTION_ENABLED = False
    AA_FIU_ELIGIBILITY_VERIFIED = False


@pytest.fixture()
def connect_env():
    fake_db = FakeDatabase()
    app = create_app(ConnectTestConfig)
    set_test_db(fake_db)
    client = app.test_client()
    yield app, client, fake_db
    set_test_db(None)


def _auth_headers(client, email='connect@example.com', name='Connect User'):
    client.post('/api/auth/register', json={'name': name, 'email': email, 'password': 'StrongPassword123'})
    login = client.post('/api/auth/login', json={'email': email, 'password': 'StrongPassword123'})
    return {'Authorization': f'Bearer {login.get_json()["access_token"]}'}


def _build_sample_pdf_bytes(lines):
    pdf = FPDF()
    pdf.add_page()
    pdf.set_font('Helvetica', size=10)
    for ln in lines:
        pdf.cell(0, 7, ln, new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    return bytes(pdf.output())


def test_production_aa_provider_gated_without_eligibility():
    prod = ProductionAAProvider()
    status = prod.readiness_check()
    assert status['ready'] is False
    assert status['enabled'] is False
    with pytest.raises(AAProviderError) as exc:
        prod.initialize_consent('u1', 'fip1', 'test', ['TRANSACTIONS'], '2026-12-01', '2027-03-01', 'DAILY')
    assert exc.value.status_code == 503


def test_aa_sandbox_consent_callback_sync_dedup_transfers_and_revocation(connect_env):
    _, client, fake_db = connect_env
    assert client.get('/api/connections').status_code == 401
    assert client.post('/api/connections/initialize', json={}).status_code == 401

    headers_a = _auth_headers(client, 'aa_a@example.com', 'User A')
    headers_b = _auth_headers(client, 'aa_b@example.com', 'User B')

    # Initialize consent -> PENDING, not connected yet
    init_res = client.post('/api/connections/initialize', json={
        'institution_id': 'fip_hdfc_sandbox',
        'purpose': 'Personal budget planning',
        'data_categories': ['PROFILE', 'TRANSACTIONS'],
        'frequency': 'DAILY',
    }, headers=headers_a)
    assert init_res.status_code == 201
    consent = init_res.get_json()['consent']
    assert consent['status'] == 'PENDING'
    assert consent['is_simulated'] is True
    assert client.get('/api/connections', headers=headers_a).get_json()['accounts'] == []

    # Reject decision does not connect account
    init_reject = client.post('/api/connections/initialize', json={'institution_id': 'fip_sbi_sandbox'}, headers=headers_a).get_json()['consent']
    rej_cb = client.post('/api/connections/callback', json={
        'provider_consent_id': init_reject['provider_consent_id'],
        'decision': 'reject',
    }, headers=headers_a)
    assert rej_cb.status_code == 200
    assert rej_cb.get_json()['connected'] is False

    # Approve callback links account & creates consent
    cb = client.post('/api/connections/callback', json={
        'provider_consent_id': consent['provider_consent_id'],
        'decision': 'approve',
    }, headers=headers_a)
    assert cb.status_code == 200
    assert cb.get_json()['connected'] is True
    acct_id = cb.get_json()['account']['id']

    # First sync imports simulated transactions (including income, expenses, and internal self-transfer)
    sync1 = client.post('/api/connections/sync', json={'account_id': acct_id}, headers=headers_a)
    assert sync1.status_code == 200
    assert sync1.get_json()['total_imported'] == 6

    # Repeated sync skips all duplicates cleanly (0 new duplicates)
    sync2 = client.post('/api/connections/sync', json={'account_id': acct_id}, headers=headers_a)
    assert sync2.status_code == 200
    assert sync2.get_json()['total_imported'] == 0
    assert sync2.get_json()['results'][0]['skipped_duplicates'] == 6

    # Verify internal transfer was categorized as Transfers (type='transfer') and NOT counted in expenses
    txs = client.get('/api/transactions?source=account_aggregator', headers=headers_a).get_json()['transactions']
    transfer_tx = next(t for t in txs if t['category'] == 'Transfers')
    assert transfer_tx['type'] == 'transfer'

    ov = client.get('/api/analytics/overview', headers=headers_a).get_json()['overview']
    # Sandbox tx: Salary 48000 income; Swiggy 845 + Rent 14000 + Airtel 999 + Uber 420 = 16264 (Self Transfer 5000 excluded)
    assert ov['total_income'] == 48000
    assert ov['total_expenses'] == 16264

    # Cross-user isolation on consent & account disconnect
    assert client.get(f'/api/connections/consents/{consent["id"]}', headers=headers_b).status_code == 404
    assert client.delete(f'/api/connections/{acct_id}', headers=headers_b).status_code == 404

    # Revoke consent blocks subsequent sync
    rev = client.post(f'/api/connections/consents/{consent["id"]}/revoke', json={}, headers=headers_a)
    assert rev.status_code == 200
    assert rev.get_json()['consent']['status'] == 'REVOKED'
    sync_blocked = client.post('/api/connections/sync', json={'account_id': acct_id}, headers=headers_a)
    assert sync_blocked.get_json()['results'][0]['status'] == 'blocked'

    # Expired consent blocks sync
    future_past = (datetime.now(timezone.utc).date() - timedelta(days=5)).isoformat()
    fake_db.account_consents.docs[0]['status'] = 'ACTIVE'
    fake_db.account_consents.docs[0]['consent_expiry'] = future_past
    sync_exp = client.post('/api/connections/sync', json={'account_id': acct_id}, headers=headers_a)
    assert sync_exp.get_json()['results'][0]['status'] == 'blocked'

    # Disconnect with purge deletes imported account transactions
    del_res = client.delete(f'/api/connections/{acct_id}?purge_transactions=true', headers=headers_a)
    assert del_res.status_code == 200
    assert del_res.get_json()['purged_transactions'] == 6


def test_statement_import_csv_pdf_validation_duplicates_and_category_learning(connect_env):
    _, client, _ = connect_env
    assert client.post('/api/imports/statements').status_code == 401

    headers_a = _auth_headers(client, 'imp_a@example.com', 'Importer A')
    headers_b = _auth_headers(client, 'imp_b@example.com', 'Importer B')

    # Unsupported file rejected cleanly
    bad_ext = client.post(
        '/api/imports/statements',
        data={'file': (io.BytesIO(b'malicious'), 'script.exe')},
        content_type='multipart/form-data',
        headers=headers_a,
    )
    assert bad_ext.status_code == 400

    # Malformed PDF rejected cleanly
    bad_pdf = client.post(
        '/api/imports/statements',
        data={'file': (io.BytesIO(b'not-a-real-pdf'), 'fake.pdf')},
        content_type='multipart/form-data',
        headers=headers_a,
    )
    assert bad_pdf.status_code == 400

    # Valid CSV with one malformed row and real rows
    csv_bytes = (
        'Date,Narration,Debit,Credit,Reference\n'
        '2026-12-03,Swiggy Dinner Order,550,,REF101\n'
        'invalid-date,Broken Row,100,,\n'
        '2026-12-04,Client Consulting Payout,,18000,REF102\n'
        '2026-12-05,Self Transfer To Own Savings,2000,,REF103\n'
    ).encode('utf-8')
    up_csv = client.post(
        '/api/imports/statements',
        data={'file': (io.BytesIO(csv_bytes), 'hdfc_dec.csv'), 'bank_format': 'hdfc'},
        content_type='multipart/form-data',
        headers=headers_a,
    )
    assert up_csv.status_code == 201
    batch = up_csv.get_json()['batch']
    bid = batch['id']
    assert batch['summary']['total_detected'] == 3
    assert batch['summary']['failed_rows_count'] == 1
    assert len(batch['error_report']) == 1

    # User overrides Swiggy category during confirmation -> saved & learned
    reviewed = [
        {'row_id': batch['rows'][0]['row_id'], 'selected': True, 'category': 'Groceries'},
        {'row_id': batch['rows'][1]['row_id'], 'selected': True},
        {'row_id': batch['rows'][2]['row_id'], 'selected': True},
    ]
    assert client.post(f'/api/imports/{bid}/confirm', json={}, headers=headers_b).status_code == 404
    conf = client.post(f'/api/imports/{bid}/confirm', json={'rows': reviewed}, headers=headers_a)
    assert conf.status_code == 200
    assert conf.get_json()['imported_count'] == 3
    assert client.post(f'/api/imports/{bid}/confirm', json={}, headers=headers_a).status_code == 409

    # Real PDF statement generated & extracted by pypdf (with duplicate detection + 3-column debit/credit/balance row)
    pdf_bytes = _build_sample_pdf_bytes([
        'Statement Period Dec 2026',
        '2026-12-03 Swiggy Dinner Order 550.00 DR',
        '2026-12-06 Amazon Electronics Store 2499.00 DR',
        '2026-12-07 Freelance Consulting Retainer 0 12000.00 35000.00',
    ])
    up_pdf = client.post(
        '/api/imports/statements',
        data={'file': (io.BytesIO(pdf_bytes), 'bank_dec.pdf'), 'bank_format': 'auto'},
        content_type='multipart/form-data',
        headers=headers_a,
    )
    assert up_pdf.status_code == 201
    pdf_batch = up_pdf.get_json()['batch']
    assert pdf_batch['file_type'] == 'PDF'
    assert pdf_batch['summary']['total_detected'] == 3
    assert pdf_batch['summary']['duplicate_count'] == 1
    assert pdf_batch['rows'][0]['is_duplicate'] is True
    # Swiggy matches user's learned Groceries override!
    assert pdf_batch['rows'][0]['category'] == 'Groceries'
    assert pdf_batch['rows'][1]['category'] == 'Shopping'
    assert pdf_batch['rows'][2]['type'] == 'income'
    assert pdf_batch['rows'][2]['amount'] == 12000
