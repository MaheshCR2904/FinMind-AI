from datetime import date, datetime, timedelta, timezone
import uuid

from .base_provider import AAProviderError, BaseAAProvider

SANDBOX_INSTITUTIONS = [
    {
        'id': 'fip_hdfc_sandbox',
        'name': 'HDFC Bank (AA Sandbox)',
        'code': 'HDFC',
        'account_types': ['SAVINGS'],
        'is_simulated': True,
    },
    {
        'id': 'fip_icici_sandbox',
        'name': 'ICICI Bank (AA Sandbox)',
        'code': 'ICICI',
        'account_types': ['SAVINGS'],
        'is_simulated': True,
    },
    {
        'id': 'fip_sbi_sandbox',
        'name': 'State Bank of India (AA Sandbox)',
        'code': 'SBI',
        'account_types': ['SAVINGS'],
        'is_simulated': True,
    },
    {
        'id': 'fip_axis_sandbox',
        'name': 'Axis Bank (AA Sandbox)',
        'code': 'AXIS',
        'account_types': ['SAVINGS'],
        'is_simulated': True,
    },
]


class SandboxAAProvider(BaseAAProvider):
    """
    Clearly labeled simulated RBI Account Aggregator Sandbox Provider.
    Used for development, architecture validation, and explicit consent-flow testing
    without scraping or storing real banking credentials.
    """

    provider_id = 'aa_sandbox'
    mode = 'sandbox'
    is_simulated = True

    def get_provider_metadata(self):
        return {
            'provider_id': self.provider_id,
            'provider_name': 'FinMind AA Sandbox Simulator',
            'mode': self.mode,
            'is_simulated': True,
            'regulatory_eligible': False,
            'disclaimer': (
                'Sandbox Simulation Mode: Data shown from sandbox connections uses simulated test feeds '
                'and does not connect to live bank accounts. Production AA access requires RBI-licensed '
                'FIU/AA partner onboarding.'
            ),
            'supported_institutions': SANDBOX_INSTITUTIONS,
            'supported_data_categories': ['PROFILE', 'SUMMARY', 'TRANSACTIONS'],
            'supported_frequencies': ['DAILY', 'WEEKLY', 'MONTHLY', 'ONETIME'],
        }

    def initialize_consent(self, user_id, institution_id, purpose, data_categories, consent_start, consent_expiry, frequency):
        inst = next((i for i in SANDBOX_INSTITUTIONS if i['id'] == institution_id), None)
        if not inst:
            raise AAProviderError('Unsupported sandbox financial institution selected.', 400, 'INVALID_INSTITUTION')

        handle = f'sbx_consent_{uuid.uuid4().hex[:14]}'
        return {
            'provider_consent_id': handle,
            'institution_id': inst['id'],
            'institution_name': inst['name'],
            'institution_code': inst['code'],
            'status': 'PENDING',
            'consent_url': f'/dashboard/connected-accounts?sandboxConsent={handle}',
            'is_simulated': True,
            'purpose': purpose,
            'data_categories': data_categories,
            'consent_start': consent_start,
            'consent_expiry': consent_expiry,
            'frequency': frequency,
        }

    def get_consent_status(self, provider_consent_id):
        if not provider_consent_id or not str(provider_consent_id).startswith('sbx_consent_'):
            raise AAProviderError('Unknown sandbox consent reference.', 404, 'CONSENT_NOT_FOUND')
        return {
            'provider_consent_id': provider_consent_id,
            'mode': self.mode,
            'is_simulated': True,
        }

    def verify_callback(self, payload, _headers):
        consent_id = str(payload.get('provider_consent_id') or payload.get('consent_id') or '').strip()
        decision = str(payload.get('decision') or 'approve').strip().lower()
        if not consent_id:
            raise AAProviderError('provider_consent_id is required in callback.', 400, 'MISSING_CONSENT_ID')
        if decision not in ('approve', 'reject'):
            raise AAProviderError("decision must be 'approve' or 'reject'.", 400, 'INVALID_DECISION')

        masked_acct = payload.get('masked_account_number') or f"XXXX-{abs(hash(consent_id)) % 9000 + 1000}"
        return {
            'provider_consent_id': consent_id,
            'approved': decision == 'approve',
            'status': 'ACTIVE' if decision == 'approve' else 'REJECTED',
            'masked_account_number': masked_acct,
            'account_type': payload.get('account_type', 'SAVINGS'),
            'fip_account_ref': f'sbx_acct_{consent_id[-8:]}',
            'is_simulated': True,
        }

    def revoke_consent(self, provider_consent_id):
        return {
            'provider_consent_id': provider_consent_id,
            'status': 'REVOKED',
            'revoked_at': datetime.now(timezone.utc).isoformat(),
            'is_simulated': True,
        }

    def fetch_financial_information(self, consent_doc, account_doc, from_date=None, to_date=None):
        status = consent_doc.get('status')
        if status != 'ACTIVE':
            raise AAProviderError(f'Consent is {status}; financial data fetch is not permitted.', 403, 'CONSENT_INACTIVE')

        expiry_str = str(consent_doc.get('consent_expiry', ''))
        today = datetime.now(timezone.utc).date()
        if expiry_str:
            try:
                exp_date = datetime.fromisoformat(expiry_str.replace('Z', '+00:00')).date()
                if exp_date < today:
                    raise AAProviderError('Consent has expired. Re-authorize consent to sync transactions.', 403, 'CONSENT_EXPIRED')
            except ValueError:
                pass

        inst_code = account_doc.get('institution_code', 'BANK')
        acct_ref = account_doc.get('fip_account_ref', 'sbx_acct')
        # Deterministic realistic sandbox feed anchored relative to current month
        month_start = today.replace(day=1)
        prev_month_end = month_start - timedelta(days=1)

        def _d(base_date, offset_days):
            d = base_date + timedelta(days=offset_days)
            if d > today:
                d = today
            return d.isoformat()

        raw_txs = [
            {
                'external_transaction_id': f'{acct_ref}_tx_001',
                'transaction_reference': f'UTR{inst_code}990101',
                'transaction_date': _d(month_start, 0),
                'description': f'NEFT SALARY PAYROLL CREDIT [{inst_code} SANDBOX]',
                'merchant_name': 'Employer Payroll (Sandbox)',
                'type': 'CREDIT',
                'amount': 48000,
                'mode': 'NEFT',
            },
            {
                'external_transaction_id': f'{acct_ref}_tx_002',
                'transaction_reference': f'UTR{inst_code}990102',
                'transaction_date': _d(month_start, 1),
                'description': f'UPI/SWIGGY INSTAMART ORDER [{inst_code} SANDBOX]',
                'merchant_name': 'Swiggy Instamart',
                'type': 'DEBIT',
                'amount': 845,
                'mode': 'UPI',
            },
            {
                'external_transaction_id': f'{acct_ref}_tx_003',
                'transaction_reference': f'UTR{inst_code}990103',
                'transaction_date': _d(month_start, 2),
                'description': f'IMPS APARTMENT RENT TRANSFER [{inst_code} SANDBOX]',
                'merchant_name': 'Monthly Rent',
                'type': 'DEBIT',
                'amount': 14000,
                'mode': 'IMPS',
            },
            {
                'external_transaction_id': f'{acct_ref}_tx_004',
                'transaction_reference': f'UTR{inst_code}990104',
                'transaction_date': _d(month_start, 3),
                'description': f'UPI/AIRTEL FIBER BROADBAND BILL [{inst_code} SANDBOX]',
                'merchant_name': 'Airtel Broadband',
                'type': 'DEBIT',
                'amount': 999,
                'mode': 'UPI',
            },
            {
                'external_transaction_id': f'{acct_ref}_tx_005',
                'transaction_reference': f'UTR{inst_code}990105',
                'transaction_date': _d(month_start, 4),
                'description': f'UPI/OWN ACCOUNT SELF TRANSFER [{inst_code} SANDBOX]',
                'merchant_name': 'Self Transfer',
                'type': 'DEBIT',
                'amount': 5000,
                'mode': 'UPI',
            },
            {
                'external_transaction_id': f'{acct_ref}_tx_006',
                'transaction_reference': f'UTR{inst_code}990106',
                'transaction_date': prev_month_end.isoformat(),
                'description': f'UPI/UBER TRIP COMMUTE [{inst_code} SANDBOX]',
                'merchant_name': 'Uber India',
                'type': 'DEBIT',
                'amount': 420,
                'mode': 'UPI',
            },
        ]

        filtered = []
        for item in raw_txs:
            tx_d = item['transaction_date']
            if from_date and tx_d < from_date:
                continue
            if to_date and tx_d > to_date:
                continue
            filtered.append(item)

        return {
            'is_simulated': True,
            'institution_name': account_doc.get('institution_name'),
            'masked_account_number': account_doc.get('masked_account_number'),
            'fetched_at': datetime.now(timezone.utc).isoformat(),
            'transactions': filtered,
        }
