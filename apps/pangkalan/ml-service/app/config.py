from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

SERVICE_DIR = Path(__file__).resolve().parent.parent
PROJECT_ROOT = SERVICE_DIR.parent

# Laravel's .env is the source of truth for the database connection, then the
# ML service can override values in ml-service/.env.
load_dotenv(PROJECT_ROOT / ".env")
load_dotenv(SERVICE_DIR / ".env", override=True)


def _bool(name: str, default: bool = False) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on", "y"}


def _int(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, str(default)))
    except (TypeError, ValueError):
        return default


def _float(name: str, default: float) -> float:
    try:
        return float(os.getenv(name, str(default)))
    except (TypeError, ValueError):
        return default


class Settings:
    service_name = "e-lpg-rayhan-ml"
    version = "1.0.0"

    service_token = os.getenv("ML_SERVICE_TOKEN", "").strip()
    data_mode = os.getenv("ML_DATA_MODE", "auto").strip().lower()
    demo_fallback = _bool("ML_DEMO_FALLBACK", True)
    auto_train = _bool("ML_AUTO_TRAIN", True)

    min_real_days = _int("ML_MIN_REAL_DAYS", 60)
    min_real_orders = _int("ML_MIN_REAL_ORDERS", 120)
    min_real_customers = _int("ML_MIN_REAL_CUSTOMERS", 30)

    forecast_horizon = max(3, min(60, _int("ML_FORECAST_HORIZON", 14)))
    lead_time_days = max(1, min(30, _int("ML_LEAD_TIME_DAYS", 3)))
    review_period_days = max(1, min(30, _int("ML_REVIEW_PERIOD_DAYS", 7)))
    service_level = min(0.999, max(0.5, _float("ML_SERVICE_LEVEL", 0.95)))
    anomaly_contamination = min(0.3, max(0.01, _float("ML_ANOMALY_CONTAMINATION", 0.08)))

    cache_ttl_seconds = max(30, _int("ML_CACHE_TTL", 300))
    demo_days = max(90, min(365, _int("ML_DEMO_DAYS", 180)))
    demo_customers = max(20, min(200, _int("ML_DEMO_CUSTOMERS", 64)))
    random_seed = _int("ML_RANDOM_SEED", 42)

    timezone_name = os.getenv("APP_TIMEZONE", "Asia/Jakarta") or "Asia/Jakarta"
    artifact_dir = Path(os.getenv("ML_ARTIFACT_DIR", str(SERVICE_DIR / "artifacts")))

    db_host = os.getenv("ML_DB_HOST") or os.getenv("DB_HOST", "127.0.0.1")
    db_port = _int("ML_DB_PORT", _int("DB_PORT", 3306))
    db_name = os.getenv("ML_DB_DATABASE") or os.getenv("DB_DATABASE", "gas_rayhan")
    db_user = os.getenv("ML_DB_USERNAME") or os.getenv("DB_USERNAME", "root")
    db_password = os.getenv("ML_DB_PASSWORD")
    if db_password is None:
        db_password = os.getenv("DB_PASSWORD", "")


settings = Settings()
settings.artifact_dir.mkdir(parents=True, exist_ok=True)
