import hashlib
import re
import secrets
from datetime import datetime, timedelta, timezone
from bson import ObjectId
from bson.errors import InvalidId
from email_validator import EmailNotValidError, validate_email
from pymongo.errors import DuplicateKeyError
from werkzeug.security import check_password_hash, generate_password_hash
from database.mongodb import get_db


def utc_now():
    return datetime.now(timezone.utc)


def serialize_user(user_doc):
    """Return only safe public profile fields. Never include password_hash."""
    return {
        'id': str(user_doc['_id']),
        'name': user_doc['name'],
        'email': user_doc['email'],
    }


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
    try:
        info = validate_email(email.strip(), check_deliverability=False)
        return info.normalized.lower(), None
    except EmailNotValidError:
        return None, 'Please provide a valid email address.'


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


def register_user(name, email, password):
    """Validate, hash password, and insert a new user into MongoDB."""
    clean_name, name_err = validate_name(name)
    if name_err:
        return None, name_err, 400

    norm_email, email_err = validate_and_normalize_email(email)
    if email_err:
        return None, email_err, 400

    pw_err = validate_password_complexity(password)
    if pw_err:
        return None, pw_err, 400

    db = get_db()
    if db.users.find_one({'email': norm_email}, {'_id': 1}):
        return None, 'An account with this email already exists.', 409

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
        return None, 'An account with this email already exists.', 409

    return serialize_user(user_doc), None, 201


def authenticate_user(email, password):
    """Verify user credentials without leaking whether an email is registered."""
    norm_email, email_err = validate_and_normalize_email(email)
    if email_err or not isinstance(password, str) or not password:
        return None, 'Email and password are required.', 400

    db = get_db()
    user_doc = db.users.find_one({'email': norm_email})

    if not user_doc or not check_password_hash(user_doc.get('password_hash', ''), password):
        return None, 'Invalid email or password.', 401

    if not user_doc.get('is_active', True):
        return None, 'Account is inactive. Please contact support.', 403

    return serialize_user(user_doc), None, 200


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
