"""ELPIJI-X FastAPI application."""

from __future__ import annotations

import os
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Any
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from .config import DATA_DIR, settings
from .database import SessionLocal, engine, init_db
from .models import (
    ALL_CATEGORIES,
    CYLINDER_PRICES,
    CYLINDER_VARIANTS,
    EXPENSE_CATEGORIES,
    INCOME_CATEGORIES,
    NAV_STYLES,
    ORDER_STATUSES,
    PAYMENT_METHODS,
    ROLES,
    SOURCES,
)
from .routers import ai, audit, auth, bookkeeping, chat, dashboard, ml, orders, planning, stocks, transactions
from .seed import seed_if_empty
from .services.ml_engine import ML_BACKEND, MODEL_VERSION, build_bundle, invalidate_bundle


def _remove_own_stale_ml_cache() -> None:
    """Remove only ELPIJI-X-owned stale joblib/pickle artifacts, never user DBs."""
    artifact_dir = DATA_DIR / "artifacts"
    artifact_dir.mkdir(parents=True, exist_ok=True)
    for pattern in ("*.joblib", "*.pkl", "*.pickle"):
        for artifact in artifact_dir.glob(pattern):
            artifact.unlink(missing_ok=True)


def _sqlite_target_paths() -> list[Path]:
    """Return the SQLite database file and its WAL/SHM sidecar paths."""
    url = settings.database_url
    if not url.startswith("sqlite"):
        return []
    rest = url[len("sqlite:"):]
    if "///" in rest:
        raw_path = rest.split("///", 1)[1]
    elif "//" in rest:
        raw_path = rest.split("//", 1)[1]
    else:
        return []
    raw_path = raw_path.split("?", 1)[0]
    path = Path(raw_path)
    return [path, Path(f"{path}-wal"), Path(f"{path}-shm")]


def _remove_legacy_database_files() -> None:
    """Explicitly delete any existing SQLite database files and sidecars.

    Unrelated legacy databases must never survive initialization, so the
    configured SQLite file plus every ``*.db`` / ``*.db-wal`` / ``*.db-shm``
    file under the ELPIJI-X data directory is removed.
    """
    targets: set[Path] = set()
    directories: list[Path] = [DATA_DIR]
    for path in _sqlite_target_paths():
        targets.add(path)
        parent = path.parent
        if parent not in directories:
            directories.append(parent)
    for directory in directories:
        for pattern in ("*.db", "*.db-wal", "*.db-shm"):
            for candidate in directory.glob(pattern):
                targets.add(candidate)
    for target in targets:
        for suffix in ("", "-wal", "-shm"):
            candidate = Path(str(target) + suffix) if suffix else target
            try:
                candidate.unlink()
            except (FileNotFoundError, IsADirectoryError, PermissionError, OSError):
                pass


def _reset_database_requested() -> bool:
    """Destructive opt-in: wipe & reseed the demo DB on startup only when set."""
    return os.getenv("ELPIJI_RESET_DB", "").strip().lower() in {"1", "true", "yes", "on"}


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncGenerator[None, None]:
    _remove_own_stale_ml_cache()
    if _reset_database_requested():
        _remove_legacy_database_files()
    init_db()
    with SessionLocal() as db:
        seed_if_empty(db)
        if os.getenv("ELPIJI_SKIP_ML_WARMUP", "").lower() not in {"1", "true", "yes"}:
            try:
                invalidate_bundle()
                build_bundle(db, scan=True)
            except Exception:
                # The lazy ML endpoints can rebuild after a transient machine
                # policy/dependency issue; seeding and auth remain available.
                invalidate_bundle()
    yield
    engine.dispose()


app = FastAPI(
    title="ELPIJI-X",
    description=(
        "Smart LPG Gas Distribution, Cylinder Inventory & Financial Management. "
        "Multi-role Warga / Petugas Pangkalan / Admin with four-pillar ML and LISA AI."
    ),
    version=settings.app_version,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins),
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-API-Key"],
    expose_headers=["Content-Disposition"],
)

for registered_router in (
    auth.router,
    bookkeeping.router,
    transactions.router,
    stocks.router,
    orders.router,
    planning.router,
    dashboard.router,
    ml.router,
    chat.router,
    ai.router,
    audit.router,
):
    app.include_router(registered_router, prefix=settings.api_prefix)


@app.get("/api/health", tags=["System"])
def health() -> dict[str, Any]:
    database_status = "ok"
    journal_mode = "unknown"
    try:
        with SessionLocal() as db:
            db.execute(text("SELECT 1")).scalar_one()
            if settings.database_url.startswith("sqlite"):
                journal_mode = str(db.execute(text("PRAGMA journal_mode")).scalar_one())
    except Exception:
        database_status = "error"
    return {
        "status": "ok" if database_status == "ok" else "degraded",
        "app": "ELPIJI-X",
        "version": settings.app_version,
        "model_version": MODEL_VERSION,
        "engine": ML_BACKEND,
        "database": database_status,
        "journal_mode": journal_mode,
        "time": datetime.now(timezone.utc).isoformat(),
        "llm_configured": bool(settings.llm_api_key and settings.llm_enabled),
        "offline_fallback": True,
    }


@app.get("/api/meta", tags=["System"])
def meta() -> dict[str, Any]:
    return {
        "name": "ELPIJI-X",
        "domain": "Distribusi Gas LPG",
        "roles": list(ROLES),
        "variants": list(CYLINDER_VARIANTS),
        "prices": CYLINDER_PRICES,
        "income_categories": list(INCOME_CATEGORIES),
        "expense_categories": list(EXPENSE_CATEGORIES),
        "categories": list(ALL_CATEGORIES),
        "payment_methods": list(PAYMENT_METHODS),
        "order_statuses": list(ORDER_STATUSES),
        "sources": list(SOURCES),
        "nav_styles": list(NAV_STYLES),
        "nav_tabs": [
            {"to": "/app", "label": "Dashboard"},
            {"to": "/app/transactions", "label": "Transaksi & Stok"},
            {"to": "/app/tracking", "label": "Lacak Pengantaran"},
            {"to": "/app/lisa", "label": "LISA AI"},
            {"to": "/app/ml", "label": "Prediksi ML"},
            {"to": "/app/planning", "label": "Perencanaan"},
        ],
        "delivery_tracking": {
            "list_endpoint": "/api/orders",
            "tracking_endpoint": "/api/orders/{order_id}/tracking",
            "location_endpoint": "/api/orders/{order_id}/location",
            "destination_endpoint": "/api/orders/{order_id}/destination",
            "location_roles": ["petugas", "admin"],
            "location_status": "Diantar",
            "estimate": "garis lurus 18 km/jam (bukan rute jalan)",
        },
        "bookkeeping_export": {
            "endpoint": "/api/bookkeeping/export.xlsx",
            "method": "GET",
            "auth_header": "X-API-Key",
            "api_key_configured": bool(settings.bookkeeping_api_key),
            "admin_session_allowed": True,
            "format": "xlsx",
            "sheets": ["Ringkasan", "Harian", "Mingguan", "Bulanan", "Detail"],
        },
    }


@app.get("/", tags=["System"])
def root() -> dict[str, str]:
    return {"name": "ELPIJI-X", "docs": "/docs", "health": "/api/health"}
