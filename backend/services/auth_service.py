from datetime import datetime, timedelta, timezone
import hashlib
import re
import secrets
from bson import ObjectId
from bson.errors import InvalidId
from email_validator import EmailNotValidError, validate_email
from flask import current_app, has_app_context
from pymongo.errors import DuplicateKeyError
from werkzeug.security import check_password_hash, generate_password_hash
from database.mongodb import get_db
from services.email_service import is_email_configured, send_verification_code_email


def utc_now():
    return datetime.now(timezone.utc)


def serialize_user(user_doc):
    """Return only safe public profile fields. Never include password_hash."""
    return {
        'id': str(user_doc['_id']),
        'name': user_doc['name'],
        'email': user_doc['email'],
        'email_verified': bool(user_doc.get('email_verified', False)),
    }


def _cfg_bool(key, default=False):
    if has_app_context():
        val = current_app.config.get(key)
        if val is not None:
            return bool(val)
    return default


def _cfg_int(key, default):
    if has_app_context():
        val = current_app.config.get(key)
        if val is not None:
            try:
                return int(val)
            except (TypeError, ValueError):
                return default
    return default


def _is_email_verification_required():
    return _cfg_bool('REQUIRE_EMAIL_VERIFICATION', default=is_email_configured())


def _hash_verification_code(email, code):
    return hashlib.sha256(f'{email}:{code}'.encode('utf-8')).hexdigest()


def validate_name(name):
    if not isinstance(name, str):
        return None, 'Name must be a string.'
    cleaned = name.strip()
    if len(cleaned) < 2 or len(cleaned) > 80:
        return None, 'Name must be between 2 and 80 characters.'
    return cleaned, None


def validate_and_normalize_email(email):
    if not isinstance(email, str) or not email.strip():
        return None, 'Email address is required.'
    check_mx = _cfg_bool('EMAIL_CHECK_MX', default=False) and not _cfg_bool('TESTING', default=False)
    try:
        info = validate_email(email.strip().lower(), check_deliverability=check_mx)
        return info.normalized.lower(), None
    except EmailNotValidError:
        return None, 'Please provide a valid, deliverable email address in lowercase.'


def validate_password_complexity(password):
    if not isinstance(password, str) or not password:
        return 'Password is required.'
    if len(password) < 8:
        return 'Password must be at least 8 characters long.'
    if not re.search(r'[A-Z]', password):
        return 'Password must contain at least one uppercase letter.'
    if not re.search(r'[a-z]', password):
        return 'Password must contain at least one lowercase letter.'
    if not re.search(r'\d', password):
        return 'Password must contain at least one number.'
    return None


def _issue_verification_code(user_id, norm_email, user_name):
    """Generate a 6-digit OTP, store only its SHA-256 hash in MongoDB, and send email."""
    exp_minutes = _cfg_int('EMAIL_VERIFICATION_EXPIRES_MINUTES', 10)
    code = f'{secrets.randbelow(1_000_000):06d}'
    now = utc_now()
    db = get_db()
    db.email_verification_codes.update_one(
        {'email': norm_email},
        {
            '$set': {
                'user_id': str(user_id),
                'email': norm_email,
                'code_hash': _hash_verification_code(norm_email, code),
                'attempts': 0,
                'used': False,
                'created_at': now,
                'expires_at': now + timedelta(minutes=exp_minutes),
            }
        },
        upsert=True,
    )
    send_verification_code_email(norm_email, user_name, code, expires_minutes=exp_minutes)


def register_user(name, email, password):
    """Validate, hash password, insert user, and send verification OTP when configured."""
    clean_name, name_err = validate_name(name)
    if name_err:
        return None, {}, name_err, 400

    norm_email, email_err = validate_and_normalize_email(email)
    if email_err:
        return None, {}, email_err, 400

    pw_err = validate_password_complexity(password)
    if pw_err:
        return None, {}, pw_err, 400

    verification_required = _is_email_verification_required()
    email_ready = is_email_configured()
    if verification_required and not email_ready:
        return (
            None,
            {'verification_required': True, 'email_sent': False, 'email_delivery_configured': False},
            'Email confirmation is enabled, but email delivery (SMTP or Resend) is not configured on the server yet.',
            503,
        )

    db = get_db()
    if db.users.find_one({'email': norm_email}, {'_id': 1}):
        return None, {}, 'An account with this email already exists.', 409

    now = utc_now()
    user_doc = {
        'name': clean_name,
        'email': norm_email,
        'password_hash': generate_password_hash(password),
        'created_at': now,
        'updated_at': now,
        'is_active': True,
        'email_verified': False,
    }

    try:
        result = db.users.insert_one(user_doc)
        user_doc['_id'] = result.inserted_id
    except DuplicateKeyError:
        return None, {}, 'An account with this email already exists.', 409

    if verification_required:
        try:
            _issue_verification_code(user_doc['_id'], norm_email, clean_name)
        except RuntimeError as exc:
            # Never leave a newly registered account stranded if verification email failed
            if hasattr(db.users, 'delete_one'):
                db.users.delete_one({'_id': user_doc['_id']})
            return (
                None,
                {'verification_required': True, 'email_sent': False, 'email_delivery_configured': True},
                str(exc),
                503,
            )

    meta = {
        'verification_required': verification_required,
        'email_sent': verification_required,
        'email_delivery_configured': email_ready,
    }
    return serialize_user(user_doc), meta, None, 201


def authenticate_user(email, password):
    """Verify user credentials without leaking whether an email is registered."""
    norm_email, email_err = validate_and_normalize_email(email)
    if email_err or not isinstance(password, str) or not password:
        return None, None, 'Email and password are required.', 400

    db = get_db()
    user_doc = db.users.find_one({'email': norm_email})

    if not user_doc or not check_password_hash(user_doc.get('password_hash', ''), password):
        return None, None, 'Invalid email or password.', 401

    if not user_doc.get('is_active', True):
        return None, None, 'Account is inactive. Please contact support.', 403

    if _is_email_verification_required() and not user_doc.get('email_verified', False):
        if is_email_configured():
            try:
                _issue_verification_code(user_doc['_id'], norm_email, user_doc.get('name', 'there'))
            except RuntimeError:
                pass
        return (
            None,
            {'code': 'EMAIL_NOT_VERIFIED', 'verification_required': True, 'email': norm_email},
            'Please confirm your email address using the 6-digit code sent to your inbox.',
            403,
        )

    return serialize_user(user_doc), None, None, 200


def verify_email_code(email, code):
    """Verify a 6-digit email OTP, mark email_verified=True, and return user profile."""
    norm_email, email_err = validate_and_normalize_email(email)
    if email_err:
        return None, email_err, 400

    clean_code = str(code or '').strip()
    if not re.fullmatch(r'\d{6}', clean_code):
        return None, 'Please enter the 6-digit confirmation code sent to your email.', 400

    db = get_db()
    record = db.email_verification_codes.find_one({'email': norm_email})
    if not record or record.get('used'):
        return None, 'Invalid or expired verification code. Please request a new code.', 400

    expires_at = record.get('expires_at')
    if expires_at and expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if not expires_at or expires_at < utc_now():
        return None, 'Verification code has expired. Please request a new code.', 400

    attempts = int(record.get('attempts', 0) or 0)
    if attempts >= 5:
        return None, 'Too many invalid attempts. Please request a new confirmation code.', 429

    expected_hash = record.get('code_hash', '')
    provided_hash = _hash_verification_code(norm_email, clean_code)
    if not secrets.compare_digest(expected_hash, provided_hash):
        next_attempts = attempts + 1
        db.email_verification_codes.update_one(
            {'email': norm_email},
            {'$set': {'attempts': next_attempts, 'used': next_attempts >= 5}},
        )
        return None, 'Incorrect confirmation code. Please check your email and try again.', 400

    db.email_verification_codes.update_one(
        {'email': norm_email},
        {'$set': {'used': True, 'verified_at': utc_now()}},
    )
    db.users.update_one(
        {'email': norm_email},
        {'$set': {'email_verified': True, 'updated_at': utc_now()}},
    )
    user_doc = db.users.find_one({'email': norm_email})
    if not user_doc:
        return None, 'User account not found.', 404
    return serialize_user(user_doc), None, 200


def resend_verification_code(email):
    """Send a fresh 6-digit confirmation code for unverified active accounts."""
    norm_email, email_err = validate_and_normalize_email(email)
    if email_err:
        return False, email_err, 400

    if not is_email_configured():
        return False, 'Email delivery (SMTP or Resend) is not configured on the server yet.', 503

    db = get_db()
    user_doc = db.users.find_one({'email': norm_email, 'is_active': True})
    if user_doc and not user_doc.get('email_verified', False):
        try:
            _issue_verification_code(user_doc['_id'], norm_email, user_doc.get('name', 'there'))
        except RuntimeError as exc:
            return False, str(exc), 503

    return True, None, 200


def get_user_by_id(user_id):
    """Fetch a safe user profile by ObjectId string."""
    try:
        oid = ObjectId(user_id)
    except (InvalidId, TypeError):
        return None, 'Invalid user identifier.', 401

    db = get_db()
    user_doc = db.users.find_one({'_id': oid})
    if not user_doc:
        return None, 'User account not found.', 404
    if not user_doc.get('is_active', True):
        return None, 'Account is inactive.', 403

    return serialize_user(user_doc), None, 200


def revoke_token(jti, token_type, user_id, exp_timestamp):
    """Store a revoked JWT ID (jti) in MongoDB until its natural expiration."""
    if not jti:
        return
    db = get_db()
    expires_at = (
        datetime.fromtimestamp(exp_timestamp, tz=timezone.utc)
        if exp_timestamp
        else utc_now() + timedelta(days=7)
    )
    db.revoked_tokens.update_one(
        {'jti': jti},
        {
            '$setOnInsert': {
                'jti': jti,
                'token_type': token_type,
                'user_id': str(user_id),
                'revoked_at': utc_now(),
                'expires_at': expires_at,
            }
        },
        upsert=True,
    )


def is_token_revoked(jti):
    """Check whether a JWT ID has been revoked."""
    if not jti:
        return True
    try:
        db = get_db()
        return db.revoked_tokens.find_one({'jti': jti}, {'_id': 1}) is not None
    except RuntimeError:
        return False


def change_user_password(user_id, current_password, new_password):
    """Verify current password, enforce complexity on new password, and update hash."""
    if not isinstance(current_password, str) or not current_password:
        return 'Current password is required.', 400

    pw_err = validate_password_complexity(new_password)
    if pw_err:
        return pw_err, 400

    if current_password == new_password:
        return 'New password must be different from your current password.', 400

    try:
        oid = ObjectId(user_id)
    except (InvalidId, TypeError):
        return 'Invalid user identifier.', 401

    db = get_db()
    user_doc = db.users.find_one({'_id': oid})
    if not user_doc:
        return 'User account not found.', 404

    if not check_password_hash(user_doc.get('password_hash', ''), current_password):
        return 'Current password is incorrect.', 401

    db.users.update_one(
        {'_id': oid},
        {
            '$set': {
                'password_hash': generate_password_hash(new_password),
                'updated_at': utc_now(),
            }
        },
    )
    return None, 200


def _hash_reset_token(raw_token):
    return hashlib.sha256(raw_token.encode('utf-8')).hexdigest()


def create_password_reset_request(email, expires_minutes=15):
    """
    Generate a reset token and store ONLY its SHA-256 hash in MongoDB.
    Never exposes raw tokens to callers; prevents user enumeration.
    """
    norm_email, email_err = validate_and_normalize_email(email)
    if email_err:
        return email_err, 400

    db = get_db()
    user_doc = db.users.find_one({'email': norm_email, 'is_active': True}, {'_id': 1})
    if user_doc:
        raw_token = secrets.token_urlsafe(32)
        token_hash = _hash_reset_token(raw_token)
        now = utc_now()
        db.password_reset_tokens.insert_one({
            'user_id': user_doc['_id'],
            'token_hash': token_hash,
            'used': False,
            'created_at': now,
            'expires_at': now + timedelta(minutes=expires_minutes),
        })

    return None, 200


def reset_password_with_token(raw_token, new_password):
    """Verify hashed reset token and update user password."""
    if not isinstance(raw_token, str) or not raw_token.strip():
        return 'Reset token is required.', 400

    pw_err = validate_password_complexity(new_password)
    if pw_err:
        return pw_err, 400

    token_hash = _hash_reset_token(raw_token.strip())
    db = get_db()
    record = db.password_reset_tokens.find_one({'token_hash': token_hash, 'used': False})

    if not record:
        return 'Invalid or expired password reset token.', 400

    expires_at = record.get('expires_at')
    if expires_at and expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if not expires_at or expires_at < utc_now():
        return 'Invalid or expired password reset token.', 400

    db.users.update_one(
        {'_id': record['user_id']},
        {
            '$set': {
                'password_hash': generate_password_hash(new_password),
                'updated_at': utc_now(),
            }
        },
    )
    db.password_reset_tokens.update_one({'_id': record['_id']}, {'$set': {'used': True}})
    return None, 200
