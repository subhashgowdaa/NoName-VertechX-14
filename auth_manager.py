import hashlib
import secrets
import uuid

from contextlib import closing
from datetime import datetime, timezone, timedelta
from werkzeug.security import (
    generate_password_hash,
    check_password_hash
)
from database import get_connection


def hash_password(password):
    if not isinstance(password, str) or len(password) < 12:
        raise ValueError(
            "Password must contain at least 12 characters."
        )

    return generate_password_hash(password, method="scrypt")


def verify_password(password_hash, password):
    return check_password_hash(password_hash, password)


def hash_token(token):
    return hashlib.sha256(
        token.encode("utf-8")
    ).hexdigest()


def create_user(name, email, password, role,
                trustee_id=None, centre_id=None):

    if role not in ("admin", "trustee", "centre"):
        raise ValueError("Invalid user role.")

    if not name.strip() or "@" not in email:
        raise ValueError("Invalid name or email.")

    user_id = uuid.uuid4().hex

    with closing(get_connection()) as conn:
        with conn:
            conn.execute("""
                INSERT INTO users (
                    user_id, name, email,
                    password_hash, role,
                    trustee_id, centre_id, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                user_id,
                name.strip(),
                email.strip().lower(),
                hash_password(password),
                role,
                trustee_id,
                centre_id,
                datetime.now(timezone.utc).isoformat()
            ))

    return user_id


def authenticate(email, password):

    with closing(get_connection()) as conn:
        user = conn.execute("""
            SELECT * FROM users
            WHERE email = ?
        """, (email.strip().lower(),)).fetchone()

    if user is None or not verify_password(
        user["password_hash"], password
    ):
        return None

    token = secrets.token_urlsafe(32)

    now = datetime.now(timezone.utc)
    expires = now + timedelta(hours=8)

    with closing(get_connection()) as conn:
        with conn:
            conn.execute("""
                INSERT INTO auth_sessions (
                    token_hash, user_id,
                    created_at, expires_at
                )
                VALUES (?, ?, ?, ?)
            """, (
                hash_token(token),
                user["user_id"],
                now.isoformat(),
                expires.isoformat()
            ))

    return token


def get_session_user(token):

    if not token or not isinstance(token, str):
        return None

    with closing(get_connection()) as conn:
        user = conn.execute("""
            SELECT
                u.user_id, u.name, u.email,
                u.role, u.trustee_id, u.centre_id
            FROM auth_sessions s
            JOIN users u ON u.user_id = s.user_id
            WHERE s.token_hash = ?
            AND s.expires_at > ?
        """, (
            hash_token(token),
            datetime.now(timezone.utc).isoformat()
        )).fetchone()

    return dict(user) if user else None


def revoke_session(token):

    with closing(get_connection()) as conn:
        with conn:
            conn.execute("""
                DELETE FROM auth_sessions
                WHERE token_hash = ?
            """, (hash_token(token),))


if __name__ == "__main__":

    password = secrets.token_urlsafe(24)
    protected = hash_password(password)

    assert protected != password
    print("SUCCESS: Password hashing verified")

    assert verify_password(protected, password)
    print("SUCCESS: Correct password accepted")

    assert not verify_password(protected, "wrong-password")
    print("SUCCESS: Incorrect password rejected")

    token = secrets.token_urlsafe(32)

    assert len(hash_token(token)) == 64
    assert hash_token(token) != token

    print("SUCCESS: Session token hashing verified")
    print("SUCCESS: Authentication module ready")
