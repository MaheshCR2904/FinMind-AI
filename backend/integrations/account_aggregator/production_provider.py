import hashlib
import hmac

from flask import current_app, has_app_context

from config import Config
from .base_provider import AAProviderError, BaseAAProvider


def _cfg(key, default=''):
    if has_app_context():
        return current_app.config.get(key, default)
    return getattr(Config, key, default)


class ProductionAAProvider(BaseAAProvider):
    """
    Production RBI Account Aggregator (FIU / TSP Partner) integration gate.
    Remains disabled until FIU eligibility, TSP partner onboarding, and signed webhook
    credentials are explicitly configured in backend environment variables.
    """

    provider_id = 'aa_production'
    mode = 'production'
    is_simulated = False

    def readiness_check(self):
        enabled = bool(_cfg('AA_PRODUCTION_ENABLED', False))
        fiu_verified = bool(_cfg('AA_FIU_ELIGIBILITY_VERIFIED', False))
        required = {
            'AA_PARTNER_NAME': str(_cfg('AA_PARTNER_NAME', '') or '').strip(),
            'AA_FIU_ID': str(_cfg('AA_FIU_ID', '') or '').strip(),
            'AA_CLIENT_ID': str(_cfg('AA_CLIENT_ID', '') or '').strip(),
            'AA_CLIENT_SECRET': str(_cfg('AA_CLIENT_SECRET', '') or '').strip(),
            'AA_API_BASE_URL': str(_cfg('AA_API_BASE_URL', '') or '').strip(),
            'AA_WEBHOOK_SECRET': str(_cfg('AA_WEBHOOK_SECRET', '') or '').strip(),
        }
        missing = [k for k, v in required.items() if not v]
        ready = enabled and fiu_verified and len(missing) == 0
        return {
            'ready': ready,
            'enabled': enabled,
            'fiu_eligibility_verified': fiu_verified,
            'partner_name': required['AA_PARTNER_NAME'] or None,
            'missing_env_vars': missing,
        }

    def _require_authorized(self):
        status = self.readiness_check()
        if not status['ready']:
            raise AAProviderError(
                'Production RBI Account Aggregator integration is disabled until FIU eligibility and authorized TSP partner credentials are configured.',
                503,
                'AA_PRODUCTION_NOT_AUTHORIZED',
            )

    def get_provider_metadata(self):
        status = self.readiness_check()
        return {
            'provider_id': self.provider_id,
            'provider_name': status['partner_name'] or 'Production AA Partner (Not Onboarded)',
            'mode': self.mode,
            'is_simulated': False,
            'regulatory_eligible': status['fiu_eligibility_verified'],
            'ready': status['ready'],
            'missing_env_vars': status['missing_env_vars'],
            'supported_institutions': [],
            'supported_data_categories': ['PROFILE', 'SUMMARY', 'TRANSACTIONS'],
            'supported_frequencies': ['DAILY', 'WEEKLY', 'MONTHLY'],
        }

    def initialize_consent(self, *_args, **_kwargs):
        self._require_authorized()
        raise AAProviderError(
            'Partner-specific consent API payload mapping must match your onboarded TSP contract.',
            501,
            'PARTNER_ADAPTER_REQUIRED',
        )

    def get_consent_status(self, _provider_consent_id):
        self._require_authorized()
        raise AAProviderError('Partner consent status adapter requires live TSP contract.', 501, 'PARTNER_ADAPTER_REQUIRED')

    def verify_callback(self, payload, headers):
        self._require_authorized()
        secret = str(_cfg('AA_WEBHOOK_SECRET', '') or '').encode('utf-8')
        sig = (headers.get('X-FinMind-AA-Signature') or headers.get('X-JWS-Signature') or '').strip()
        raw_body = payload.get('_raw_body', b'')
        if not sig or not secret:
            raise AAProviderError('Missing Account Aggregator webhook signature.', 401, 'INVALID_WEBHOOK_SIGNATURE')

        expected = hmac.new(secret, raw_body, hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected):
            raise AAProviderError('Account Aggregator webhook signature mismatch.', 401, 'INVALID_WEBHOOK_SIGNATURE')
        raise AAProviderError('Partner callback payload decoder requires live TSP schema.', 501, 'PARTNER_ADAPTER_REQUIRED')

    def revoke_consent(self, _provider_consent_id):
        self._require_authorized()
        raise AAProviderError('Partner consent revocation requires live TSP contract.', 501, 'PARTNER_ADAPTER_REQUIRED')

    def fetch_financial_information(self, *_args, **_kwargs):
        self._require_authorized()
        raise AAProviderError('Partner FI fetch requires live TSP contract.', 501, 'PARTNER_ADAPTER_REQUIRED')
