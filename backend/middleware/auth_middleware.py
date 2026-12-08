from functools import wraps
from bson import ObjectId
from bson.errors import InvalidId
from flask import g, jsonify
from flask_jwt_extended import get_jwt_identity, verify_jwt_in_request
from services.auth_service import get_user_by_id


def parse_object_id(raw_id):
    """Validate and convert a string ID into a MongoDB ObjectId."""
    try:
        return ObjectId(str(raw_id)), None
    except (InvalidId, TypeError):
        return None, (jsonify({'success': False, 'message': 'Invalid resource identifier.'}), 400)


def require_auth(fn):
    """
    Protect financial endpoints with JWT verification and active-user validation.
    Sets g.current_user_id and g.current_user strictly from the verified JWT.
    """
    @wraps(fn)
    def wrapper(*args, **kwargs):
        verify_jwt_in_request()
        user_id = get_jwt_identity()
        user, err, status = get_user_by_id(user_id)
        if err:
            return jsonify({'success': False, 'message': err}), status
        g.current_user_id = user['id']
        g.current_user = user
        return fn(*args, **kwargs)

    return wrapper
