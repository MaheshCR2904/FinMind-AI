from abc import ABC, abstractmethod


class AAProviderError(Exception):
    """Structured error raised by Account Aggregator provider operations."""

    def __init__(self, message, status_code=400, code='AA_PROVIDER_ERROR'):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.code = code


class BaseAAProvider(ABC):
    """
    Abstract integration contract for RBI Account Aggregator (FIU) partners.
    Implementations must respect explicit user consent, scope, expiry, and revocation.
    """

    provider_id = 'base'
    mode = 'sandbox'
    is_simulated = True

    @abstractmethod
    def get_provider_metadata(self):
        """Return safe non-secret metadata describing provider status and supported institutions."""

    @abstractmethod
    def initialize_consent(self, user_id, institution_id, purpose, data_categories, consent_start, consent_expiry, frequency):
        """Create a consent artefact request with the AA provider and return consent handle + redirect URL."""

    @abstractmethod
    def get_consent_status(self, provider_consent_id):
        """Fetch latest consent artefact state from the provider."""

    @abstractmethod
    def verify_callback(self, payload, headers):
        """Verify provider callback authenticity and return normalized consent decision details."""

    @abstractmethod
    def revoke_consent(self, provider_consent_id):
        """Revoke an active consent artefact with the AA provider."""

    @abstractmethod
    def fetch_financial_information(self, consent_doc, account_doc, from_date=None, to_date=None):
        """Retrieve FI data (account profile + transactions) strictly under an active non-expired consent."""
