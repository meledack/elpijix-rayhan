from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from .. import __version__
from ..config import settings
from ..constants import (
    ALL_CATEGORIES,
    EMOTION_STATES,
    INTENT_TYPES,
    NAV_STYLE_LABELS,
    NAV_STYLES,
    PAYMENT_METHODS,
    SOURCE_LABELS,
    SOURCES,
)
from ..database import get_db

router = APIRouter(prefix="/api", tags=["meta"])


@router.get("/meta")
def meta() -> dict:
    return {
        "app_name": settings.app_name,
        "brand": "E-LPG Rayhan",
        "version": __version__,
        "categories": ALL_CATEGORIES,
        "payment_methods": PAYMENT_METHODS,
        "sources": [{"value": value, "label": SOURCE_LABELS[value]} for value in SOURCES],
        "nav_styles": [
            {"value": value, "label": NAV_STYLE_LABELS[value]} for value in NAV_STYLES
        ],
        "intent_types": INTENT_TYPES,
        "emotion_states": EMOTION_STATES,
        "currency": "IDR",
        "llm_configured": bool(settings.llm_api_key),
    }


@router.get("/health")
def health(db: Session = Depends(get_db)) -> dict:
    db.execute(text("SELECT 1"))
    return {
        "status": "ok",
        "app": settings.app_name,
        "version": __version__,
        "environment": settings.app_env,
        "llm_configured": bool(settings.llm_api_key),
    }
