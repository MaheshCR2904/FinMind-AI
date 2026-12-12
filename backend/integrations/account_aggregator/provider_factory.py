from flask import current_app, has_app_context

from config import Config
from .production_provider import ProductionAAProvider
from .sandbox_provider import SandboxAAProvider


def get_aa_provider(mode_override=None):
    """Select the configured Account Aggregator provider (`sandbox` by default)."""
    if mode_override:
        mode = str(mode_override).strip().lower()
    elif has_app_context():
        mode = str(current_app.config.get('AA_PROVIDER_MODE', 'sandbox') or 'sandbox').strip().lower()
    else:
        mode = str(getattr(Config, 'AA_PROVIDER_MODE', 'sandbox') or 'sandbox').strip().lower()

    if mode == 'production':
        return ProductionAAProvider()
    return SandboxAAProvider()


def get_aa_readiness_status():
    """Return both active provider metadata and production FIU onboarding readiness."""
    active = get_aa_provider()
    prod = ProductionAAProvider()
    return {
        'active_provider': active.get_provider_metadata(),
        'production_readiness': prod.readiness_check(),
    }
