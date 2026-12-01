import hashlib
import hmac
import secrets
import time

from app.accounts_db import account_db


SESSION_SECONDS = 12 * 60 * 60


def hash_password(password):

    salt = secrets.token_bytes(16)

    digest = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=32768,
        r=8,
        p=1,
        maxmem=128 * 1024 * 1024,
        dklen=32
    )

    return (
        "scrypt$"
        + salt.hex()
        + "$"
        + digest.hex()
    )


def verify_password(password, stored):

    try:

        algorithm, salt, expected = stored.split("$")

        if algorithm != "scrypt":
            return False

        actual = hashlib.scrypt(
            password.encode("utf-8"),
            salt=bytes.fromhex(salt),
            n=32768,
            r=8,
            p=1,
            maxmem=128 * 1024 * 1024,
            dklen=32
        )

        return hmac.compare_digest(
            actual,
            bytes.fromhex(expected)
        )

    except (ValueError, TypeError):

        return False


def token_digest(token):

    return hashlib.sha256(
        token.encode("utf-8")
    ).hexdigest()


def create_session(user_id):

    token = secrets.token_urlsafe(48)

    now = int(time.time())

    expires = now + SESSION_SECONDS

    with account_db() as conn:

        conn.execute(
            "DELETE FROM sessions WHERE expires_at <= ?",
            (now,)
        )

        conn.execute(
            """
            INSERT INTO sessions
            (token_hash, user_id, expires_at)
            VALUES (?, ?, ?)
            """,
            (
                token_digest(token),
                user_id,
                expires
            )
        )

    return token, expires


def get_session_user(token):

    if not token or len(token) > 256:
        return None

    with account_db() as conn:

        row = conn.execute(
            """
            SELECT u.id, u.name, u.email,
                   u.role, u.created_at
            FROM sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.token_hash = ?
              AND s.expires_at > ?
              AND u.active = 1
            """,
            (
                token_digest(token),
                int(time.time())
            )
        ).fetchone()

    return dict(row) if row else None


def revoke_session(token):

    with account_db() as conn:

        conn.execute(
            "DELETE FROM sessions WHERE token_hash = ?",
            (token_digest(token),)
        )


def bearer_token(value):

    parts = value.split(None, 1)

    if len(parts) != 2:
        return ""

    if parts[0].lower() != "bearer":
        return ""

    return parts[1].strip()
