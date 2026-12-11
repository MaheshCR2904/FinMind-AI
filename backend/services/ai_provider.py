import json
import logging
import re
import ssl
import urllib.error
import urllib.request

import certifi
from flask import current_app, has_app_context

from config import Config

logger = logging.getLogger(__name__)

PII_KEYS = {
    'email',
    'name',
    'fullName',
    'full_name',
    'user_id',
    'userId',
    'password',
    'password_hash',
    'token',
    'access_token',
    'refresh_token',
}


def _cfg(key, default=None):
    if has_app_context():
        return current_app.config.get(key, default)
    return getattr(Config, key, default)


def get_ai_provider_status():
    """Return non-secret diagnostics describing the active AI provider configuration."""
    provider = str(_cfg('AI_PROVIDER', 'openai') or 'openai').strip().lower()
    model = str(_cfg('AI_MODEL', '') or '').strip()
    base_url = str(_cfg('AI_BASE_URL', '') or '').strip()
    openai_key = str(_cfg('OPENAI_API_KEY', '') or '').strip()
    gemini_key = str(_cfg('GEMINI_API_KEY', '') or '').strip()

    if provider == 'gemini' or (not openai_key and gemini_key and provider == 'openai'):
        active_provider = 'gemini'
        active_model = model or 'gemini-2.0-flash'
        configured = bool(gemini_key)
    elif provider == 'openai_compatible':
        active_provider = 'openai_compatible'
        active_model = model or 'gpt-4o-mini'
        configured = bool(openai_key and base_url)
    else:
        active_provider = 'openai'
        active_model = model or 'gpt-4o-mini'
        configured = bool(openai_key)

    return {
        'provider': active_provider,
        'model': active_model,
        'configured': configured,
    }


def strip_pii(data):
    """Recursively remove user-identifying fields before sending financial aggregates to an LLM."""
    if isinstance(data, dict):
        return {k: strip_pii(v) for k, v in data.items() if k not in PII_KEYS}
    if isinstance(data, list):
        return [strip_pii(item) for item in data]
    return data


def _extract_json_object(raw_text):
    if not raw_text or not isinstance(raw_text, str):
        return None
    cleaned = raw_text.strip()
    fence_match = re.search(r'```(?:json)?\s*([\s\S]*?)```', cleaned, re.IGNORECASE)
    if fence_match:
        cleaned = fence_match.group(1).strip()
    try:
        parsed = json.loads(cleaned)
        return parsed if isinstance(parsed, dict) else None
    except json.JSONDecodeError:
        start = cleaned.find('{')
        end = cleaned.rfind('}')
        if start != -1 and end > start:
            try:
                parsed = json.loads(cleaned[start : end + 1])
                return parsed if isinstance(parsed, dict) else None
            except json.JSONDecodeError:
                return None
        return None


def _http_post_json(url, payload, headers, timeout):
    body = json.dumps(payload).encode('utf-8')
    req = urllib.request.Request(url, data=body, headers=headers, method='POST')
    ssl_ctx = ssl.create_default_context(cafile=certifi.where())
    with urllib.request.urlopen(req, timeout=timeout, context=ssl_ctx) as resp:
        raw = resp.read().decode('utf-8')
        return json.loads(raw) if raw else {}


def call_llm_chat(system_prompt, messages, json_mode=False, temperature=0.2):
    """
    Call the configured LLM provider with strict PII stripping and error isolation.

    Returns (text_or_dict, provider_status, error_message_or_none).
    Never logs or leaks API keys or user PII.
    """
    status = get_ai_provider_status()
    if not status['configured']:
        return None, status, 'AI API key not configured'

    timeout = int(_cfg('AI_TIMEOUT_SECONDS', 20) or 20)
    max_tokens = int(_cfg('AI_MAX_TOKENS', 900) or 900)
    provider = status['provider']
    model = status['model']

    try:
        if provider in ('openai', 'openai_compatible'):
            api_key = str(_cfg('OPENAI_API_KEY', '') or '').strip()
            base_url = str(_cfg('AI_BASE_URL', '') or '').strip().rstrip('/') or 'https://api.openai.com/v1'
            url = f'{base_url}/chat/completions'
            payload = {
                'model': model,
                'messages': [{'role': 'system', 'content': system_prompt}, *messages],
                'temperature': temperature,
                'max_tokens': max_tokens,
            }
            if json_mode:
                payload['response_format'] = {'type': 'json_object'}

            resp = _http_post_json(
                url,
                payload,
                headers={
                    'Content-Type': 'application/json',
                    'Authorization': f'Bearer {api_key}',
                },
                timeout=timeout,
            )
            content = (
                resp.get('choices', [{}])[0]
                .get('message', {})
                .get('content', '')
                .strip()
            )
        elif provider == 'gemini':
            api_key = str(_cfg('GEMINI_API_KEY', '') or '').strip()
            url = (
                f'https://generativelanguage.googleapis.com/v1beta/models/'
                f'{model}:generateContent?key={api_key}'
            )
            contents = []
            for m in messages:
                role = 'model' if m.get('role') == 'assistant' else 'user'
                contents.append({'role': role, 'parts': [{'text': str(m.get('content', ''))}]})
            gen_cfg = {
                'temperature': temperature,
                'maxOutputTokens': max_tokens,
            }
            if json_mode:
                gen_cfg['responseMimeType'] = 'application/json'
            payload = {
                'systemInstruction': {'parts': [{'text': system_prompt}]},
                'contents': contents,
                'generationConfig': gen_cfg,
            }
            resp = _http_post_json(
                url,
                payload,
                headers={'Content-Type': 'application/json'},
                timeout=timeout,
            )
            parts = resp.get('candidates', [{}])[0].get('content', {}).get('parts', [])
            content = ''.join(str(p.get('text', '')) for p in parts).strip()
        else:
            return None, status, f'Unsupported AI provider: {provider}'

        if json_mode:
            parsed = _extract_json_object(content)
            if parsed is None:
                return None, status, 'AI response did not return valid JSON.'
            return parsed, status, None

        if not content:
            return None, status, 'AI provider returned an empty response.'
        return content, status, None

    except urllib.error.HTTPError as exc:
        logger.warning('AI provider HTTP error (%s): status %s', provider, exc.code)
        return None, status, f'AI provider returned HTTP {exc.code}.'
    except (urllib.error.URLError, TimeoutError) as exc:
        logger.warning('AI provider network/timeout error (%s): %s', provider, type(exc).__name__)
        return None, status, 'AI provider request timed out or failed to connect.'
    except Exception as exc:  # noqa: BLE001
        logger.warning('Unexpected AI provider error (%s): %s', provider, type(exc).__name__)
        return None, status, 'Unexpected AI provider failure.'


def generate_structured_json(system_prompt, user_payload, temperature=0.2):
    """Send sanitized structured financial data and request a validated JSON object."""
    sanitized = strip_pii(user_payload)
    messages = [{'role': 'user', 'content': json.dumps(sanitized, ensure_ascii=False)}]
    return call_llm_chat(system_prompt, messages, json_mode=True, temperature=temperature)
