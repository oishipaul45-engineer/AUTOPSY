import os
import re
from pathlib import Path
from dotenv import load_dotenv
from google import genai

env_path = Path(".env")
load_dotenv(env_path)

key = os.getenv("GEMINI_API_KEY")

if not key:
    raise RuntimeError("API key missing.")

client = genai.Client(api_key=key)

candidates = [
    "gemini-3.1-flash-lite",
    "gemini-3.5-flash-lite",
    "gemini-2.5-flash",
    "gemini-3.5-flash",
    "gemini-3.6-flash",
    "gemini-4-hydrogen"
]

print("\nTESTING GEMINI MODELS")
print("-------------------------")

try:
    for model in candidates:
        print(f"\nTesting: {model}")

        try:
            response = client.models.generate_content(
                model=model,
                contents="Reply with the word READY only."
            )

            if not (response.text or "").strip():
                print("Empty response.")
                continue

            print("MODEL WORKING:", model)

            content = env_path.read_text(
                encoding="utf-8-sig"
            )

            content = re.sub(
                r"(?m)^GEMINI_MODEL=.*(?:\n|$)",
                "",
                content
            )

            content = (
                content.rstrip()
                + f"\nGEMINI_MODEL={model}\n"
            )

            env_path.write_text(
                content,
                encoding="utf-8"
            )

            print("MODEL SAVED TO .env")
            print("GEMINI CONFIGURATION SUCCESSFUL")
            break

        except Exception as error:
            code = getattr(error, "code", "unknown")
            print("Unavailable. Error code:", code)

            if str(code) == "429":
                print("Quota or rate limit reached.")
    else:
        print("NO WORKING MODEL FOUND")
finally:
    client.close()
