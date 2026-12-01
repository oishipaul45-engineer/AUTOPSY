import re
import sqlite3
import secrets

from datetime import datetime, timezone
from uuid import uuid4

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, Field

from app.accounts_db import account_db
from app.account_security import (
    hash_password,
    verify_password,
    create_session,
    get_session_user,
    revoke_session,
    bearer_token
)

from app.account_quota import usage_status


router = APIRouter(prefix="/api/accounts")

DUMMY_HASH = hash_password(
    secrets.token_urlsafe(32)
)


class SignupRequest(BaseModel):

    name: str = Field(min_length=2, max_length=100)

    email: str = Field(
        min_length=5, max_length=254
    )

    password: str = Field(
        min_length=10, max_length=128
    )


class LoginRequest(BaseModel):

    email: str = Field(
        min_length=5, max_length=254
    )

    password: str = Field(
        min_length=1, max_length=128
    )


def normalize_email(email):

    return email.strip().lower()


def require_user(authorization):

    token = bearer_token(authorization)

    user = get_session_user(token)

    if not user:
        raise HTTPException(
            401, "Please sign in."
        )

    return user


@router.post("/signup", status_code=201)
def signup(request: SignupRequest):

    name = request.name.strip()

    email = normalize_email(request.email)

    if len(name) < 2:
        raise HTTPException(
            400, "Enter a valid name."
        )

    if not re.fullmatch(
        r"[^@\s]+@[^@\s]+\.[^@\s]+",
        email
    ):
        raise HTTPException(
            400, "Enter a valid email address."
        )

    user_id = str(uuid4())

    password_hash = hash_password(
        request.password
    )

    try:

        with account_db() as conn:

            conn.execute(
                """
                INSERT INTO users
                (id, name, email, password_hash,
                 role, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    user_id,
                    name,
                    email,
                    password_hash,
                    "member",
                    datetime.now(
                        timezone.utc
                    ).isoformat()
                )
            )

    except sqlite3.IntegrityError:

        raise HTTPException(
            409, "Unable to register this account."
        )

    token, expires = create_session(user_id)

    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_at": expires
    }


@router.post("/login")
def login(request: LoginRequest):

    email = normalize_email(request.email)

    with account_db() as conn:

        row = conn.execute(
            "SELECT * FROM users WHERE email = ?",
            (email,)
        ).fetchone()

    stored_hash = (
        row["password_hash"]
        if row else DUMMY_HASH
    )

    valid = verify_password(
        request.password,
        stored_hash
    )

    if not row or not valid or not row["active"]:

        raise HTTPException(
            401, "Invalid email or password."
        )

    token, expires = create_session(row["id"])

    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_at": expires
    }


@router.get("/me")
def me(authorization: str = Header(default="")):

    user = require_user(authorization)

    return {
        "user": user,
        "usage": usage_status(user["id"])
    }


@router.post("/logout")
def logout(
    authorization: str = Header(default="")
):

    token = bearer_token(authorization)

    if token:
        revoke_session(token)

    return {"logged_out": True}
