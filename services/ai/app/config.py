from __future__ import annotations

import os
import re
from pathlib import Path
from dotenv import load_dotenv

SERVICE_ROOT = Path(__file__).resolve().parents[1]
REPOSITORY_ROOT = SERVICE_ROOT.parents[1]
load_dotenv(REPOSITORY_ROOT / ".env")
configured_model_path = Path(
    os.getenv("AI_DELAY_MODEL_PATH", SERVICE_ROOT / "models" / "delay_model.joblib")
)
MODEL_PATH = (
    configured_model_path
    if configured_model_path.is_absolute()
    else (REPOSITORY_ROOT / configured_model_path).resolve()
)
SYNTHETIC_DATA_PATH = SERVICE_ROOT / "data" / "synthetic_delay_projects.csv"
SERVICE_TOKEN = os.getenv("AI_INTERNAL_SERVICE_TOKEN", "")
OCR_PROVIDER = os.getenv("AI_OCR_PROVIDER", "tesseract").strip().lower()
TESSERACT_CMD = os.getenv("TESSERACT_CMD", "").strip()
LLM_PROVIDER = os.getenv("AI_LLM_PROVIDER", "disabled").strip().lower()
LLM_CHAT_COMPLETIONS_URL = os.getenv("AI_LLM_CHAT_COMPLETIONS_URL", "").strip()
LLM_API_KEY = os.getenv("AI_LLM_API_KEY", "")
LLM_MODEL = os.getenv("AI_LLM_MODEL", "")
LLM_TIMEOUT_SECONDS = float(os.getenv("AI_LLM_TIMEOUT_SECONDS", "12"))
MAX_DOCUMENT_BYTES = 10 * 1024 * 1024
MAX_EXTRACTED_CHARACTERS = 50_000


def validate_configuration() -> list[str]:
    issues: list[str] = []
    if len(SERVICE_TOKEN) < 32:
        issues.append("AI_INTERNAL_SERVICE_TOKEN must contain at least 32 characters")
    if re.search(r"replace-with|change-me|changeme|example", SERVICE_TOKEN, re.IGNORECASE):
        issues.append("AI_INTERNAL_SERVICE_TOKEN must not use a placeholder value")
    if OCR_PROVIDER not in {"tesseract", "disabled"}:
        issues.append("AI_OCR_PROVIDER must be tesseract or disabled")
    if LLM_PROVIDER not in {"disabled", "openai_compatible"}:
        issues.append("AI_LLM_PROVIDER must be disabled or openai_compatible")
    if LLM_PROVIDER == "openai_compatible" and not LLM_CHAT_COMPLETIONS_URL:
        issues.append("AI_LLM_CHAT_COMPLETIONS_URL is required when the LLM provider is enabled")
    if LLM_PROVIDER == "openai_compatible" and not LLM_MODEL:
        issues.append("AI_LLM_MODEL is required when the LLM provider is enabled")
    if LLM_TIMEOUT_SECONDS < 1 or LLM_TIMEOUT_SECONDS > 60:
        issues.append("AI_LLM_TIMEOUT_SECONDS must be between 1 and 60")
    return issues
