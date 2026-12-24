"""Runtime configuration for the ELPIJI-X backend.

All values can be overridden with environment variables. The defaults are safe
for a local UAS/demo deployment and never contain production secrets.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path


BASE_DIR = Path(__file__).resolve().parent.parent


def _load_local_env(path: Path) -> None:
    """Minimal .env loader; existing environment always wins; values are never logged."""
    if not path.exists():
        return
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key:
            os.environ.setdefault(key, value)


_load_local_env(BASE_DIR / ".env")

DATA_DIR = Path(os.getenv("ELPIJI_DATA_DIR", BASE_DIR / "data")).resolve()


def _env_bool(name: str, default: bool = False) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _env_first(*names: str) -> str:
    for name in names:
        value = os.getenv(name)
        if value and value.strip():
            return value.strip()
    return ""


def _llm_default_base_url() -> str:
    if os.getenv("GROQ_API_KEY", "").strip():
        return "https://api.groq.com/openai/v1"
    if os.getenv("OPENAI_API_KEY", "").strip():
        return "https://api.openai.com/v1"
    return "https://api.deepseek.com/v1"


def _llm_default_model() -> str:
    if os.getenv("GROQ_API_KEY", "").strip():
        return "openai/gpt-oss-120b"
    if os.getenv("OPENAI_API_KEY", "").strip():
        return "gpt-4o-mini"
    return "deepseek-chat"


def _profit_prediction_api_key() -> str:
    """Guard key for GET /api/ml/profit-prediction.

    An explicit PROFIT_PREDICTION_API_KEY wins. When it is empty, reuse the
    shared Groq key (GROQ_API_KEY here; the same value as GROQ_DASHBOARD_KEY in
    pangkalan) so the existing multi-place key also covers profit prediction.
    """
    return _env_first("PROFIT_PREDICTION_API_KEY", "GROQ_API_KEY", "GROQ_DASHBOARD_KEY")


def _bookkeeping_api_key() -> str:
    """Guard key for GET /api/bookkeeping/export.xlsx (Excel bookkeeping).

    An explicit BOOKKEEPING_API_KEY wins; otherwise reuse the profit-prediction
    key chain so one operator key can cover both Excel/profit exports.
    """
    return _env_first(
        "BOOKKEEPING_API_KEY",
        "PROFIT_PREDICTION_API_KEY",
        "GROQ_API_KEY",
        "GROQ_DASHBOARD_KEY",
    )


_PLACEHOLDER_JWT_SECRET_MARKERS = (
    "replace-with",
    "change-before-production",
    "changeme",
    "change-me",
    "your-secret",
    "example-secret",
)


def _jwt_secret() -> str:
    """Required HS256 signing secret; fail fast instead of shipping a default."""
    raw = os.getenv("ELPIJI_JWT_SECRET", "").strip()
    if not raw:
        raise RuntimeError(
            "ELPIJI_JWT_SECRET wajib diisi (minimal 32 karakter acak) di environment "
            "atau file .env backend. Jangan memakai nilai contoh dari .env.example."
        )
    if len(raw) < 32:
        raise RuntimeError(
            "ELPIJI_JWT_SECRET terlalu pendek; gunakan minimal 32 karakter acak."
        )
    lowered = raw.lower()
    if any(marker in lowered for marker in _PLACEHOLDER_JWT_SECRET_MARKERS):
        raise RuntimeError(
            "ELPIJI_JWT_SECRET masih memakai nilai contoh/placeholder; "
            "ganti dengan secret acak yang unik."
        )
    return raw


@dataclass(frozen=True)
class Settings:
    app_name: str = "ELPIJI-X"
    app_version: str = "1.0.0"
    api_prefix: str = "/api"
    database_url: str = field(
        default_factory=lambda: os.getenv(
            "ELPIJI_DATABASE_URL",
            f"sqlite:///{(DATA_DIR / 'elpijix.db').as_posix()}",
        )
    )
    jwt_secret: str = field(default_factory=_jwt_secret)
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60 * 24 * 7
    cors_origins: tuple[str, ...] = field(
        default_factory=lambda: tuple(
            origin.strip()
            for origin in os.getenv(
                "ELPIJI_CORS_ORIGINS",
                "http://localhost:5173,http://127.0.0.1:5173,"
                "http://localhost:5180,http://127.0.0.1:5180,"
                "http://localhost:4173,http://127.0.0.1:4173,"
                "http://localhost:8080,http://127.0.0.1:8080,"
                "http://10.0.2.2:5173,capacitor://localhost,https://localhost,http://localhost",
            ).split(",")
            if origin.strip()
        )
    )
    llm_api_key: str = field(
        default_factory=lambda: _env_first(
            "LLM_API_KEY", "GROQ_API_KEY", "DEEPSEEK_API_KEY", "OPENAI_API_KEY"
        )
    )
    llm_base_url: str = field(
        default_factory=lambda: _env_first("LLM_BASE_URL", "DEEPSEEK_BASE_URL")
        or _llm_default_base_url()
    )
    llm_model: str = field(
        default_factory=lambda: _env_first("LLM_MODEL", "DEEPSEEK_MODEL")
        or _llm_default_model()
    )
    llm_enabled: bool = field(default_factory=lambda: _env_bool("ELPIJI_LLM_ENABLED", True))
    profit_prediction_api_key: str = field(default_factory=_profit_prediction_api_key)
    bookkeeping_api_key: str = field(default_factory=_bookkeeping_api_key)
    llm_timeout_seconds: float = 45.0
    demo_password: str = "demo1234"
    demo_login_enabled: bool = field(
        default_factory=lambda: _env_bool("ELPIJI_ENABLE_DEMO_LOGIN", False)
    )
    bridge_secret: str = field(
        default_factory=lambda: os.getenv("ELPIJI_BRIDGE_SECRET", "").strip()
    )
    bridge_token_leeway_seconds: int = 15
    laravel_bridge_url: str = field(
        default_factory=lambda: os.getenv("ELPIJI_LARAVEL_URL", "").strip()
    )
    bridge_timeout_seconds: float = field(
        default_factory=lambda: float(os.getenv("ELPIJI_BRIDGE_TIMEOUT", "2.5") or 2.5)
    )
    schema_version: str = "elpijix_schema_v4"
    seed_days: int = 180
    timezone: str = "Asia/Jakarta"


settings = Settings()

DATA_DIR.mkdir(parents=True, exist_ok=True)
( DATA_DIR / "artifacts").mkdir(parents=True, exist_ok=True)
