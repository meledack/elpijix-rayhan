"""Pytest fixtures sharing one isolated seeded ELPIJI-X test database."""

from __future__ import annotations

import os
from collections.abc import Generator
from pathlib import Path
from tempfile import mkdtemp

import pytest
from fastapi.testclient import TestClient

ROOT = Path(mkdtemp(prefix="elpijix-tests-", dir=os.getenv("TEMP", r"C:\Windows\Temp\opencode")))
DATA_DIR = ROOT / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)
DATABASE = ROOT / "test.db"

os.environ["ELPIJI_DATA_DIR"] = str(DATA_DIR)
os.environ["ELPIJI_DATABASE_URL"] = f"sqlite:///{DATABASE.as_posix()}"
os.environ["ELPIJI_SKIP_ML_WARMUP"] = "1"
os.environ["ELPIJI_JWT_SECRET"] = "tests-secret-not-for-production-32-bytes"
for _secret in (
    "DEEPSEEK_API_KEY",
    "OPENAI_API_KEY",
    "GROQ_API_KEY",
    "GROQ_DASHBOARD_KEY",
    "LLM_API_KEY",
    "LLM_BASE_URL",
    "LLM_MODEL",
    "BOOKKEEPING_API_KEY",
    "ELPIJI_ENABLE_DEMO_LOGIN",
):
    # Kosongkan (bukan hapus) agar _load_local_env(.env) memakai setdefault dan
    # nilai .env lokal tidak bocor ke test.
    os.environ[_secret] = ""
os.environ["ELPIJI_LLM_ENABLED"] = "0"
os.environ["PROFIT_PREDICTION_API_KEY"] = "test-profit-prediction-key-not-secret-0123456789"

from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client() -> Generator[TestClient, None, None]:
    with TestClient(app) as test_client:
        yield test_client


DEMO_EMAILS = {
    "admin": "admin@elpijix.id",
    "petugas": "petugas@elpijix.id",
    "warga": "warga@elpijix.id",
}


def _headers(client: TestClient, role: str) -> dict[str, str]:
    response = client.post(
        "/api/auth/login",
        json={"email": DEMO_EMAILS[role], "password": "demo1234", "role": role},
    )
    assert response.status_code == 200, response.text
    token = response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture(scope="session")
def admin_headers(client: TestClient) -> dict[str, str]:
    return _headers(client, "admin")


@pytest.fixture(scope="session")
def petugas_headers(client: TestClient) -> dict[str, str]:
    return _headers(client, "petugas")


@pytest.fixture(scope="session")
def warga_headers(client: TestClient) -> dict[str, str]:
    return _headers(client, "warga")
