import logging
from flask import Blueprint, current_app, jsonify, request
from flask_jwt_extended import (
    create_access_token,
    create_refresh_token,
    decode_token,
    get_jwt,
    get_jwt_identity,
    jwt_required,
)
from extensions import limiter
from services.auth_service import (
    authenticate_user,
    change_user_password,
    create_password_reset_request,
    get_user_by_id,
    register_user,
    resend_verification_code,
    reset_password_with_token,
    revoke_token,
    verify_email_code,
)
from services.email_service import is_email_configured

logger = logging.getLogger(__name__)

auth_bp = Blueprint('auth', __name__)


def _json_payload():
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else None


@auth_bp.post('/register')
@limiter.limit('10 per minute')
def register():
    data = _json_payload()
    if not data:
        return jsonify({'success': False, 'message': 'Invalid or missing JSON payload.'}), 400

    name = data.get('name') or data.get('fullName')
    email = data.get('email')
    password = data.get('password')

    try:
        user, meta, err, status = register_user(name, email, password)
        if err:
            return jsonify({'success': False, 'message': err, **(meta or {})}), status

        verification_required = bool(meta.get('verification_required'))
        message = (
            'Account created. Enter the 6-digit confirmation code sent to your email.'
            if verification_required
            else 'Account created successfully'
        )
        return jsonify({
            'success': True,
            'message': message,
            'user': user,
            **meta,
        }), 201
    except Exception as exc:
        logger.exception('Registration error: %s', exc)
        return jsonify({'success': False, 'message': 'Unable to create account right now.'}), 500


@auth_bp.post('/login')
@limiter.limit('10 per minute')
def login():
    data = _json_payload()
    if not data:
        return jsonify({'success': False, 'message': 'Invalid or missing JSON payload.'}), 400

    email = data.get('email')
    password = data.get('password')

    try:
        user, meta, err, status = authenticate_user(email, password)
        if err:
            return jsonify({'success': False, 'message': err, **(meta or {})}), status

        access_token = create_access_token(identity=user['id'])
        refresh_token = create_refresh_token(identity=user['id'])

        return jsonify({
            'success': True,
            'message': 'Login successful',
            'user': user,
            'access_token': access_token,
            'refresh_token': refresh_token,
        }), 200
    except Exception as exc:
        logger.exception('Login error: %s', exc)
        return jsonify({'success': False, 'message': 'Unable to complete sign in.'}), 500


@auth_bp.post('/verify-email')
@limiter.limit('15 per minute')
def verify_email():
    data = _json_payload()
    if not data:
        return jsonify({'success': False, 'message': 'Invalid or missing JSON payload.'}), 400

    email = data.get('email')
    code = data.get('code') or data.get('otp')
    user, err, status = verify_email_code(email, code)
    if err:
        return jsonify({'success': False, 'message': err}), status

    access_token = create_access_token(identity=user['id'])
    refresh_token = create_refresh_token(identity=user['id'])
    return jsonify({
        'success': True,
        'message': 'Email confirmed successfully! Signing you in.',
        'user': user,
        'access_token': access_token,
        'refresh_token': refresh_token,
    }), 200


@auth_bp.post('/resend-verification')
@limiter.limit('5 per minute')
def resend_verification():
    data = _json_payload()
    if not data:
        return jsonify({'success': False, 'message': 'Invalid or missing JSON payload.'}), 400

    ok, err, status = resend_verification_code(data.get('email'))
    if not ok:
        return jsonify({'success': False, 'message': err}), status

    return jsonify({
        'success': True,
        'email_delivery_configured': is_email_configured(),
        'message': 'If an unverified account matches this email, a fresh 6-digit code has been sent.',
    }), 200


@auth_bp.post('/refresh')
@limiter.limit('20 per minute')
@jwt_required(refresh=True)
def refresh():
    user_id = get_jwt_identity()
    user, err, status = get_user_by_id(user_id)
    if err:
        return jsonify({'success': False, 'message': err}), status

    access_token = create_access_token(identity=user['id'])
    return jsonify({
        'success': True,
        'access_token': access_token,
    }), 200


@auth_bp.post('/logout')
@jwt_required(verify_type=False)
def logout():
    jwt_data = get_jwt()
    user_id = get_jwt_identity()
    revoke_token(
        jti=jwt_data.get('jti'),
        token_type=jwt_data.get('type', 'access'),
        user_id=user_id,
        exp_timestamp=jwt_data.get('exp'),
    )

    # Also revoke refresh token if passed in body
    data = _json_payload() or {}
    refresh_raw = data.get('refresh_token')
    if isinstance(refresh_raw, str) and refresh_raw.strip():
        try:
            decoded = decode_token(refresh_raw.strip())
            if decoded.get('sub') == user_id:
                revoke_token(
                    jti=decoded.get('jti'),
                    token_type=decoded.get('type', 'refresh'),
                    user_id=user_id,
                    exp_timestamp=decoded.get('exp'),
                )
        except Exception:
            # Ignore invalid/expired refresh token passed during logout
            pass

    return jsonify({
        'success': True,
        'message': 'Logged out successfully',
    }), 200


@auth_bp.get('/me')
@jwt_required()
def me():
    user_id = get_jwt_identity()
    user, err, status = get_user_by_id(user_id)
    if err:
        return jsonify({'success': False, 'message': err}), status

    return jsonify({
        'success': True,
        'user': user,
    }), 200


@auth_bp.post('/change-password')
@limiter.limit('10 per minute')
@jwt_required()
def change_password():
    data = _json_payload()
    if not data:
        return jsonify({'success': False, 'message': 'Invalid or missing JSON payload.'}), 400

    user_id = get_jwt_identity()
    current_password = data.get('current_password') or data.get('currentPassword')
    new_password = data.get('new_password') or data.get('newPassword')

    err, status = change_user_password(user_id, current_password, new_password)
    if err:
        return jsonify({'success': False, 'message': err}), status

    return jsonify({
        'success': True,
        'message': 'Password updated successfully.',
    }), 200


@auth_bp.post('/forgot-password')
@limiter.limit('5 per minute')
def forgot_password():
    data = _json_payload()
    if not data:
        return jsonify({'success': False, 'message': 'Invalid or missing JSON payload.'}), 400

    email = data.get('email')
    expires_minutes = current_app.config.get('PASSWORD_RESET_EXPIRES_MINUTES', 15)
    err, status = create_password_reset_request(email, expires_minutes=expires_minutes)
    if err:
        return jsonify({'success': False, 'message': err}), status

    email_configured = current_app.config.get('EMAIL_DELIVERY_CONFIGURED', False)
    message = (
        'If an account matches this email, recovery instructions have been dispatched.'
        if email_configured
        else 'If an account matches this email, a time-limited reset token was generated. Email delivery (SMTP) is not configured in this environment yet.'
    )

    return jsonify({
        'success': True,
        'email_configured': email_configured,
        'message': message,
    }), 200


@auth_bp.post('/reset-password')
@limiter.limit('5 per minute')
def reset_password():
    data = _json_payload()
    if not data:
        return jsonify({'success': False, 'message': 'Invalid or missing JSON payload.'}), 400

    token = data.get('token')
    new_password = data.get('new_password') or data.get('newPassword')
    err, status = reset_password_with_token(token, new_password)
    if err:
        return jsonify({'success': False, 'message': err}), status

    return jsonify({
        'success': True,
        'message': 'Password has been reset successfully.',
    }), 200
