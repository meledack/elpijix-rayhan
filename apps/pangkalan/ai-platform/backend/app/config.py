from __future__ import annotations

from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BACKEND_DIR / "data"


class Settings(BaseSettings):
    """Runtime configuration with safe defaults so the app boots offline."""

    app_name: str = "E-LPG Rayhan AI"
    app_env: str = "development"
    database_url: str = f"sqlite:///{(DATA_DIR / 'elpg_rayhan.db').as_posix()}"

    jwt_secret: str = "elpg-rayhan-local-dev-secret-please-rotate"
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 60 * 24 * 7

    cors_origins: str = "*"

    llm_api_key: str = ""
    llm_base_url: str = "https://api.openai.com/v1"
    llm_model: str = "gpt-4o-mini"

    midtrans_server_key: str = ""
    midtrans_client_key: str = ""
    midtrans_is_production: bool = False
    xendit_secret_key: str = ""
    xendit_callback_token: str = ""
    payment_finish_url: str = "http://localhost:5173/app/payments"

    demo_email: str = "demo@elpgrayhan.test"
    demo_password: str = "demo12345"

    artifacts_dir: Path = DATA_DIR / "artifacts"

    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    @property
    def cors_list(self) -> list[str]:
        raw = (self.cors_origins or "*").strip()
        if raw == "*":
            return ["*"]
        return [item.strip() for item in raw.split(",") if item.strip()]

    @property
    def is_sqlite(self) -> bool:
        return self.database_url.startswith("sqlite")


settings = Settings()
DATA_DIR.mkdir(parents=True, exist_ok=True)
settings.artifacts_dir.mkdir(parents=True, exist_ok=True)
