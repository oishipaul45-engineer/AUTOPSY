import os
import hmac

from app.security_config import PRODUCTION

ACCESS_REQUIRED = PRODUCTION or (
    os.getenv(
        "AUTOPSY_REQUIRE_ACCESS", "false"
    ).lower() == "true"
)

ACCESS_KEY = os.getenv(
    "AUTOPSY_ACCESS_KEY", ""
)

if ACCESS_REQUIRED and len(ACCESS_KEY) < 32:

    raise RuntimeError(
        "A strong AUTOPSY_ACCESS_KEY is required."
    )


PUBLIC_POST_PATHS = {
    "/api/offline/diagnose",
    "/api/offline/afa",
    "/api/afpm/predict",
    "/api/afpm/predict-v2",
    "/api/investigate/prepare"
}

PUBLIC_GET_PATHS = {
    "/",
    "/health",
    "/api/offline/status",
    "/api/afpm/metrics",
    "/api/arena/models",
    "/api/validation/cases",
    "/api/access/status"
}


def requires_access(method, path):

    if path in {
        "/api/accounts/github/config",
        "/api/accounts/github/start",
        "/api/accounts/github/callback",
        "/api/accounts/github/exchange",
        "/api/accounts/signup",
        "/api/accounts/login",
        "/api/accounts/me",
        "/api/accounts/logout"
    }:
        return False


    if method == "OPTIONS":
        return False

    if method in ("GET", "HEAD"):
        return (
            path.startswith("/api/")
            and path not in PUBLIC_GET_PATHS
        )

    if method == "POST":
        return (
            path.startswith("/api/")
            and path not in PUBLIC_POST_PATHS
        )

    return path.startswith("/api/")


def valid_access_key(value):

    if not ACCESS_KEY or not value:
        return False

    return hmac.compare_digest(
        value.encode("utf-8"),
        ACCESS_KEY.encode("utf-8")
    )
