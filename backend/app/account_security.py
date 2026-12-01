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
