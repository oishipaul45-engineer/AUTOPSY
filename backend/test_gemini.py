import os
from dotenv import load_dotenv
from google import genai

load_dotenv()

api_key = os.getenv("GEMINI_API_KEY")

if not api_key:
    raise RuntimeError("GEMINI_API_KEY not found in .env")

client = genai.Client(api_key=api_key)

print("\nAUTOPSY / GEMINI CONNECTION TEST")
print("--------------------------------")

models = list(client.models.list())

available = []

for model in models:
    actions = model.supported_actions or []

    if (
        "gemini" in model.name.lower()
        and "generateContent" in actions
    ):
        name = model.name.replace("models/", "")
        available.append(name)

        print(name)

print("--------------------------------")

if not available:
    raise RuntimeError("No compatible Gemini models found.")

print("GEMINI API CONNECTION SUCCESSFUL")
