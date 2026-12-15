import os
from pathlib import Path

from dotenv import load_dotenv
from google import genai

# Locate the project root (dawai-dost/)
PROJECT_ROOT = Path(__file__).resolve().parents[2]

# Load environment variables from the root .env file
load_dotenv(PROJECT_ROOT / ".env")

# Read API key without exposing it
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")

if not GEMINI_API_KEY:
    raise RuntimeError(
        "GEMINI_API_KEY not found. Check your root .env file."
    )

# Model configuration
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")

# NEW: optional second model used only after the primary keeps returning
# 5xx/429. Leave unset to disable. Every result records which model answered.
GEMINI_FALLBACK_MODEL = os.getenv("GEMINI_FALLBACK_MODEL") or None

# NEW: optional thinking level (minimal | low | medium | high). Unset = model default.
# Flash-Lite models default to minimal thinking, which is weak at multi-rule
# cross-field consistency. Try "medium" and watch for a 400 if unsupported.
GEMINI_THINKING_LEVEL = os.getenv("GEMINI_THINKING_LEVEL") or None

# NEW: per-request HTTP timeout.
GEMINI_TIMEOUT_SECONDS = float(os.getenv("GEMINI_TIMEOUT_SECONDS", "90"))


def get_client():
    """Create and return a Gemini API client."""
    return genai.Client(api_key=GEMINI_API_KEY)