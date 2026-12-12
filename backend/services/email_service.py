"""Email delivery service for account verification codes and password resets."""

from email.message import EmailMessage
import json
import logging
import os
import smtplib
import ssl
import urllib.error
import urllib.request

from flask import current_app, has_app_context

logger = logging.getLogger(__name__)


def _cfg(key, default=''):
    if has_app_context():
        val = current_app.config.get(key)
        if val is not None and val != '':
            return val
    return os.getenv(key, default)


def is_email_configured():
    """Return True only when an actual email transport (Resend or SMTP) is configured."""
    resend_key = str(_cfg('RESEND_API_KEY', '')).strip()
    smtp_host = str(_cfg('SMTP_HOST', '')).strip()
    smtp_user = str(_cfg('SMTP_USER', '')).strip()
    smtp_password = str(_cfg('SMTP_PASSWORD', '')).strip()
    if resend_key:
        return True
    if smtp_host and (smtp_user and smtp_password or smtp_host in ('localhost', '127.0.0.1')):
        return True
    return False


def send_email(to_email, subject, text_body, html_body=None):
    """Send an email via Resend API or SMTP. Raises RuntimeError if unconfigured or failed."""
    resend_key = str(_cfg('RESEND_API_KEY', '')).strip()
    from_email = str(_cfg('EMAIL_FROM', '') or _cfg('SMTP_FROM', '') or _cfg('SMTP_USER', '')).strip()

    if resend_key:
        sender = from_email or 'FinMind AI <onboarding@resend.dev>'
        payload = {
            'from': sender,
            'to': [to_email],
            'subject': subject,
            'text': text_body,
        }
        if html_body:
            payload['html'] = html_body
        req = urllib.request.Request(
            'https://api.resend.com/emails',
            data=json.dumps(payload).encode('utf-8'),
            headers={
                'Authorization': f'Bearer {resend_key}',
                'Content-Type': 'application/json',
            },
            method='POST',
        )
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                if resp.status >= 400:
                    raise RuntimeError(f'Email provider returned HTTP {resp.status}.')
            return True
        except urllib.error.HTTPError as exc:
            logger.error('Resend email delivery failed with HTTP %s', exc.code)
            raise RuntimeError('Email delivery provider rejected the request.') from exc
        except Exception as exc:
            logger.error('Resend email delivery error: %s', type(exc).__name__)
            raise RuntimeError('Unable to reach email delivery service.') from exc

    smtp_host = str(_cfg('SMTP_HOST', '')).strip()
    smtp_port = int(_cfg('SMTP_PORT', 587) or 587)
    smtp_user = str(_cfg('SMTP_USER', '')).strip()
    smtp_password = str(_cfg('SMTP_PASSWORD', '')).strip()
    use_ssl = str(_cfg('SMTP_USE_SSL', 'false')).strip().lower() in ('1', 'true', 'yes')

    if not smtp_host or not (smtp_user and smtp_password or smtp_host in ('localhost', '127.0.0.1')):
        raise RuntimeError('Email delivery service is not configured.')

    msg = EmailMessage()
    msg['Subject'] = subject
    msg['From'] = from_email or smtp_user or 'no-reply@finmind.ai'
    msg['To'] = to_email
    msg.set_content(text_body)
    if html_body:
        msg.add_alternative(html_body, subtype='html')

    context = ssl.create_default_context()
    try:
        if use_ssl or smtp_port == 465:
            with smtplib.SMTP_SSL(smtp_host, smtp_port, timeout=15, context=context) as server:
                if smtp_user and smtp_password:
                    server.login(smtp_user, smtp_password)
                server.send_message(msg)
        else:
            with smtplib.SMTP(smtp_host, smtp_port, timeout=15) as server:
                server.ehlo()
                if server.has_extn('starttls'):
                    server.starttls(context=context)
                    server.ehlo()
                if smtp_user and smtp_password:
                    server.login(smtp_user, smtp_password)
                server.send_message(msg)
        return True
    except Exception as exc:
        logger.error('SMTP email delivery error: %s', type(exc).__name__)
        raise RuntimeError('Failed to send confirmation email via SMTP.') from exc


def send_verification_code_email(to_email, user_name, code, expires_minutes=10):
    """Deliver a 6-digit account verification code without logging the code."""
    safe_name = user_name or 'there'
    subject = f'{code} is your FinMind AI verification code'
    text_body = (
        f'Hi {safe_name},\n\n'
        f'Use this 6-digit code to verify your FinMind AI account:\n\n'
        f'    {code}\n\n'
        f'This code expires in {expires_minutes} minutes. '
        f'If you did not create a FinMind AI account, you can ignore this email.\n'
    )
    html_body = (
        f'<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;'
        f'border:1px solid #e5eae7;border-radius:12px;color:#172b25">'
        f'<h2 style="margin:0 0 8px;color:#167d5a">FinMind AI</h2>'
        f'<p style="margin:0 0 16px;font-size:14px">Hi {safe_name}, confirm your email address with the code below:</p>'
        f'<div style="font-size:28px;font-weight:700;letter-spacing:6px;text-align:center;'
        f'background:#e4f4eb;color:#167d5a;padding:16px;border-radius:10px;margin:16px 0">{code}</div>'
        f'<p style="margin:0;font-size:12px;color:#64748b">This code expires in {expires_minutes} minutes. '
        f'Never share this code with anyone.</p>'
        f'</div>'
    )
    return send_email(to_email, subject, text_body, html_body)
