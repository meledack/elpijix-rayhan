from __future__ import annotations

import logging
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError

from . import __version__
from .config import settings
from .database import Base, SessionLocal, engine
from .models import User
from .routers import (
    auth,
    budgets,
    chat,
    dashboard,
    goals,
    meta,
    ml,
    notes,
    pangkalan,
    payments,
    recurring,
    reports,
    transactions,
)
from .seed import seed_database
from .services.ml_engine import ml_engine
from .services.recurring_service import process_due_rules

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
logger = logging.getLogger("elpg-rayhan")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        result = seed_database(db)
        logger.info("Seeder: %s", result.get("message"))
        demo = db.scalar(select(User).where(User.email == settings.demo_email))
        if demo is not None:
            recurring_result = process_due_rules(db, demo.id)
            if recurring_result.get("processed"):
                logger.info("Recurring: %s", recurring_result.get("message"))
            try:
                ml_engine.ensure_models(db, demo.id)
                logger.info("ML demo siap untuk user_id=%s", demo.id)
            except Exception as exc:  # noqa: BLE001 - startup must not crash
                logger.warning("ML demo belum siap: %s", exc)
    finally:
        db.close()
    yield


app = FastAPI(
    title=f"{settings.app_name} API",
    version=__version__,
    description=(
        "Backend keuangan pribadi E-LPG Rayhan AI: autentikasi JWT, CRUD transaksi, "
        "budget, target tabungan, recurring, dashboard telemetri, 4 pilar ML, dan LISA."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_list,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition", "X-Process-Time-Ms"],
)


@app.middleware("http")
async def add_process_time(request: Request, call_next):
    started = time.perf_counter()
    response = await call_next(request)
    response.headers["X-Process-Time-Ms"] = f"{(time.perf_counter() - started) * 1000:.1f}"
    return response


@app.exception_handler(SQLAlchemyError)
async def sqlalchemy_error_handler(_request: Request, exc: SQLAlchemyError):
    logger.exception("Database error: %s", exc)
    return JSONResponse(
        status_code=500,
        content={"detail": "Terjadi kesalahan database. Silakan coba lagi."},
    )


@app.exception_handler(Exception)
async def unhandled_error_handler(_request: Request, exc: Exception):
    logger.exception("Unhandled error: %s", exc)
    return JSONResponse(
        status_code=500,
        content={"detail": "Terjadi kesalahan tak terduga pada server."},
    )


for router in (
    meta.router,
    auth.router,
    transactions.router,
    budgets.router,
    goals.router,
    recurring.router,
    dashboard.router,
    ml.router,
    chat.router,
    reports.router,
    payments.router,
    notes.router,
    pangkalan.router,
):
    app.include_router(router)


@app.get("/")
def index() -> dict:
    return {
        "app": settings.app_name,
        "brand": "E-LPG Rayhan",
        "version": __version__,
        "docs": "/docs",
        "health": "/api/health",
        "demo_login": "/api/auth/demo-login",
    }
