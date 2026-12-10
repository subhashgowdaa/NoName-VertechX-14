from functools import wraps
from contextlib import closing

from flask import Blueprint, request, jsonify, g

from database import get_connection, add_audit_log
from auth_manager import (
    authenticate,
    get_session_user,
    revoke_session
)

auth_bp = Blueprint("auth", __name__)


def get_bearer_token():
    header = request.headers.get("Authorization", "")
    parts = header.split()

    if len(parts) != 2 or parts[0].lower() != "bearer":
        return None

    return parts[1]


def require_roles(*roles):

    def decorator(func):

        @wraps(func)
        def wrapper(*args, **kwargs):

            token = get_bearer_token()
            user = get_session_user(token)

            if user is None:
                return jsonify({
                    "success": False,
                    "error": "Authentication required"
                }), 401

            if roles and user["role"] not in roles:
                add_audit_log(
                    "ROLE_ACCESS_DENIED",
                    f'{user["email"]} | {request.path}'
                )

                return jsonify({
                    "success": False,
                    "error": "Access denied for this role"
                }), 403

            g.current_user = user
            g.auth_token = token

            return func(*args, **kwargs)

        return wrapper

    return decorator


@auth_bp.route("/api/auth/status")
def auth_status():

    with closing(get_connection()) as conn:
        count = conn.execute(
            "SELECT COUNT(*) FROM users"
        ).fetchone()[0]

    return jsonify({
        "hasRegisteredUsers": count > 0
    })


@auth_bp.route("/api/auth/login", methods=["POST"])
def login():

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Invalid JSON"}), 400

    email = data.get("email")
    password = data.get("password")

    if (
        not isinstance(email, str)
        or not isinstance(password, str)
        or not email.strip()
        or not password
        or len(email) > 254
        or len(password) > 1024
    ):
        return jsonify({
            "error": "Invalid credentials"
        }), 400

    token = authenticate(email, password)

    if token is None:
        add_audit_log(
            "LOGIN_DENIED",
            "Invalid credentials"
        )

        return jsonify({
            "success": False,
            "error": "Invalid email or password"
        }), 401

    user = get_session_user(token)

    add_audit_log(
        "LOGIN_SUCCESS",
        user["email"]
    )

    response = jsonify({
        "success": True,
        "token": token,
        "user": user
    })

    response.headers["Cache-Control"] = "no-store"

    return response


@auth_bp.route("/api/auth/me")
@require_roles()
def current_user():

    response = jsonify({
        "success": True,
        "user": g.current_user
    })

    response.headers["Cache-Control"] = "no-store"

    return response


@auth_bp.route("/api/auth/logout", methods=["POST"])
@require_roles()
def logout():

    revoke_session(g.auth_token)

    add_audit_log(
        "LOGOUT_SUCCESS",
        g.current_user["email"]
    )

    return jsonify({
        "success": True,
        "ok": True
    })
