"""Provider callback verification and consent completion dispatcher."""

from .consent_service import complete_connection_callback


def process_aa_callback(user_id, payload, headers, raw_body=b''):
    """Attach raw body for HMAC verification when applicable and delegate to consent_service."""
    enriched = dict(payload or {})
    enriched['_raw_body'] = raw_body
    return complete_connection_callback(user_id, enriched, headers or {})
