import os
import json
import time
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError
from types import SimpleNamespace
from dotenv import load_dotenv

BASE = "https://openrouter.ai/api/v1"

load_dotenv(
    Path(__file__).resolve().parents[1] / ".env",
    override=True
)


class ProviderError(Exception):
    def __init__(self, code, message, retry_after=None):
        self.code = code
        self.retry_after = retry_after
        super().__init__(message)


def api_key():
    return os.getenv("OPENROUTER_API_KEY", "").strip()


def request(path, payload=None):
    key = api_key()

    if not key:
        raise ProviderError(401, "API key missing")

    req = Request(
        BASE + path,
        headers={
            "Authorization": "Bearer " + key,
            "Content-Type": "application/json"
        },
        data=(
            json.dumps(payload).encode("utf-8")
            if payload is not None else None
        )
    )

    try:
        with urlopen(req, timeout=45) as res:
            data = json.loads(res.read().decode("utf-8"))

    except HTTPError as error:
        retry_after = error.headers.get("Retry-After")
        raise ProviderError(
            error.code,
            f"OpenRouter HTTP {error.code}",
            retry_after
        ) from None

    except (URLError, TimeoutError):
        raise ProviderError(503, "Connection failed or timed out")

    except (ValueError, TypeError):
        raise ProviderError(502, "Invalid provider response")

    if data.get("error"):
        error = data["error"]

        raise ProviderError(
            error.get("code", 502),
            "OpenRouter returned a generation error"
        )

    return data


def free_models():
    if not api_key():
        return []

    return [
        "openrouter:openrouter/free",
        "openrouter:particle-ai/particle-1:free"
    ]


def generate(model, prompt):
    name = model.removeprefix("openrouter:")

    if name not in (
        "openrouter/free",
        "particle-ai/particle-1:free"
    ):
        raise ProviderError(400, "Unsupported model")

    payload = {
        "model": name,
        "messages": [
            {"role": "user", "content": prompt}
        ],
        "max_tokens": 512
    }

    for attempt in range(3):

        try:
            print(
                f"OpenRouter attempt {attempt + 1}: {name}",
                flush=True
            )

            data = request("/chat/completions", payload)

            choices = data.get("choices") or []

            if not choices:
                raise ProviderError(502, "No response choices")

            choice = choices[0]
            reason = choice.get("finish_reason", "")

            if choice.get("error") or reason == "error":
                raise ProviderError(502, "Upstream generation failed")

            output = (
                choice.get("message", {}).get("content") or ""
            )

            if not isinstance(output, str) or not output.strip():
                raise ProviderError(
                    502,
                    "Model returned no visible answer"
                )

            usage = data.get("usage") or {}

            actual_model = data.get("model")

            if not actual_model:
                if name == "openrouter/free":
                    raise ProviderError(
                        502, "Actual model identity missing"
                    )
                actual_model = name

            print(
                f"SUCCESS: {actual_model}",
                flush=True
            )

            return SimpleNamespace(
                text=output.strip(),
                actual_model=actual_model,
                usage_metadata=SimpleNamespace(
                    prompt_token_count=usage.get(
                        "prompt_tokens"
                    ),
                    candidates_token_count=usage.get(
                        "completion_tokens"
                    ),
                    total_token_count=usage.get(
                        "total_tokens"
                    )
                ),
                candidates=[
                    SimpleNamespace(
                        finish_reason=(
                            "MAX_TOKENS"
                            if reason == "length"
                            else reason
                        )
                    )
                ]
            )

        except ProviderError as error:

            print(
                f"FAILED: {error.code} - {error}",
                flush=True
            )

            try:
                code = int(error.code)
            except (ValueError, TypeError):
                raise error

            if attempt == 2:
                raise

            if code not in (429, 500, 502, 503, 504):
                raise

            if code == 429 and not error.retry_after:
                raise

            delay = 3 * (attempt + 1)

            if error.retry_after:
                try:
                    delay = max(
                        delay,
                        float(error.retry_after)
                    )
                except ValueError:
                    raise error

            if delay > 15:
                raise

            time.sleep(delay)
