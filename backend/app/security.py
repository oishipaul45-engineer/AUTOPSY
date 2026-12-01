from app.access import (
    ACCESS_REQUIRED,
    requires_access,
    valid_access_key
)

import time

from starlette.concurrency import run_in_threadpool
from app.account_security import bearer_token, get_session_user
from app.account_quota import consume_experiment

from collections import deque
from threading import Lock

from starlette.responses import JSONResponse

from app.security_config import (
    PRODUCTION,
    MAX_REQUEST_BYTES,
    REQUESTS_PER_MINUTE,
    EXPERIMENTS_PER_MINUTE,
    EXPERIMENTS_PER_HOUR,
    ENABLE_CLOUD_EXPERIMENTS,
    AUTH_REQUESTS_PER_MINUTE
)


LOCAL_POST_PATHS = {
    "/api/accounts/signup",
    "/api/accounts/login",
    "/api/accounts/github/exchange",
    "/api/accounts/logout",

    "/api/offline/diagnose",
    "/api/offline/afa",
    "/api/afa/plans",
    "/api/afpm/predict",
    "/api/afpm/predict-v2",
    "/api/investigate/prepare"
}


class SlidingWindow:

    def __init__(self, limit, seconds):

        self.limit = limit
        self.seconds = seconds
        self.events = {}
        self.lock = Lock()
        self.last_cleanup = 0

    def allow(self, key):

        now = time.monotonic()

        with self.lock:

            if now - self.last_cleanup > self.seconds:

                for item in list(self.events):

                    queue = self.events[item]

                    while queue and (
                        now - queue[0] >= self.seconds
                    ):
                        queue.popleft()

                    if not queue:
                        del self.events[item]

                self.last_cleanup = now

            if (
                key not in self.events
                and len(self.events) >= 10000
            ):
                return False

            queue = self.events.setdefault(
                key, deque()
            )

            while queue and (
                now - queue[0] >= self.seconds
            ):
                queue.popleft()

            if len(queue) >= self.limit:
                return False

            queue.append(now)

            return True


class SecurityMiddleware:

    def __init__(self, app):

        self.app = app

        self.requests = SlidingWindow(
            REQUESTS_PER_MINUTE, 60
        )

        self.authentication = SlidingWindow(AUTH_REQUESTS_PER_MINUTE, 60)

        self.experiments = SlidingWindow(
            EXPERIMENTS_PER_MINUTE, 60
        )

        self.global_experiments = SlidingWindow(
            EXPERIMENTS_PER_HOUR, 3600
        )

    async def __call__(
        self, scope, receive, send
    ):

        if scope["type"] != "http":

            await self.app(
                scope, receive, send
            )

            return

        async def secure_send(message):

            if message["type"] == "http.response.start":

                headers = list(
                    message.get("headers", [])
                )

                headers.extend([
                    (
                        b"x-content-type-options",
                        b"nosniff"
                    ),
                    (
                        b"x-frame-options",
                        b"DENY"
                    ),
                    (
                        b"referrer-policy",
                        b"no-referrer"
                    ),
                    (
                        b"cache-control",
                        b"no-store"
                    )
                ])

                if PRODUCTION:

                    headers.append((
                        b"strict-transport-security",
                        b"max-age=31536000"
                    ))

                message["headers"] = headers

            await send(message)

        async def reject(status, detail):

            response = JSONResponse(
                {"detail": detail},
                status_code=status
            )

            await response(
                scope, receive, secure_send
            )

        method = scope.get("method", "GET")

        path = scope.get(
            "path", "/"
        ).rstrip("/") or "/"

        client = scope.get("client")

        address = (
            client[0] if client else "unknown"
        )

        if method != "OPTIONS":

            if not self.requests.allow(address):

                await reject(
                    429,
                    "Request limit exceeded."
                )

                return

        auth_paths = {
            '/api/accounts/signup', '/api/accounts/login',
            '/api/accounts/github/start', '/api/accounts/github/callback',
            '/api/accounts/github/exchange',
        }
        if method != 'OPTIONS' and path in auth_paths:
            if not self.authentication.allow(address):
                await reject(429, 'Authentication rate limit exceeded.')
                return

        headers = dict(scope.get('headers', []))
        access_key = headers.get(b'x-autopsy-access-key', b'').decode('utf-8', errors='replace')
        admin = valid_access_key(access_key)
        cloud_experiment = (
            method == 'POST' and path.startswith('/api/')
            and path not in LOCAL_POST_PATHS
        )
        private_investigation = (
            path == '/api/v2/history' or path.startswith('/api/v2/history/')
            or path == '/api/v2/jobs' or path.startswith('/api/v2/jobs/')
            or path == '/api/afa/plans' or path.startswith('/api/afa/plans/')
        )
        user = None
        if not admin and (cloud_experiment or private_investigation):
            authorization = headers.get(b'authorization', b'').decode('utf-8', errors='replace')
            token = bearer_token(authorization)
            user = await run_in_threadpool(get_session_user, token)
        if (cloud_experiment or private_investigation) and not (admin or user):
            await reject(401, 'Please sign in or use administrator access.')
            return
        if ACCESS_REQUIRED and requires_access(method, path) and not (admin or (user and (cloud_experiment or private_investigation))):
            await reject(401, 'Researcher access required.')
            return
        if private_investigation:
            scope.setdefault('state', {})['investigation_principal'] = {
                'admin': admin, 'user_id': user['id'] if user else None
            }

        if cloud_experiment:

            if not ENABLE_CLOUD_EXPERIMENTS:

                await reject(
                    403,
                    "Cloud experiments are disabled."
                )

                return

            if not self.experiments.allow(address):

                await reject(
                    429,
                    "Experiment rate limit exceeded."
                )

                return

            if not self.global_experiments.allow(
                "global"
            ):

                await reject(
                    429,
                    "Server experiment limit exceeded."
                )

                return

        headers = dict(
            scope.get("headers", [])
        )

        declared = headers.get(
            b"content-length"
        )

        if declared is not None:

            try:

                size = int(declared)

                if size < 0:
                    raise ValueError()

            except ValueError:

                await reject(
                    400,
                    "Invalid content length."
                )

                return

            if size > MAX_REQUEST_BYTES:

                await reject(
                    413,
                    "Request body too large."
                )

                return

        if method in ("POST", "PUT", "PATCH"):

            chunks = []
            total = 0

            while True:

                message = await receive()

                if message["type"] == "http.disconnect":
                    return

                chunk = message.get("body", b"")

                total += len(chunk)

                if total > MAX_REQUEST_BYTES:

                    await reject(
                        413,
                        "Request body too large."
                    )

                    return

                chunks.append(chunk)

                if not message.get("more_body", False):
                    break

            body = b"".join(chunks)
            if cloud_experiment and user and not (path.startswith('/api/afa/plans/') and path.endswith('/execute')):
                allowed = await run_in_threadpool(consume_experiment, user['id'])
                if not allowed:
                    await reject(429, 'Daily cloud experiment limit reached. Resets at 00:00 UTC.')
                    return
            delivered = False

            async def replay_receive():

                nonlocal delivered

                if not delivered:

                    delivered = True

                    return {
                        "type": "http.request",
                        "body": body,
                        "more_body": False
                    }

                return await receive()

            await self.app(
                scope,
                replay_receive,
                secure_send
            )

        else:

            await self.app(
                scope,
                receive,
                secure_send
            )
