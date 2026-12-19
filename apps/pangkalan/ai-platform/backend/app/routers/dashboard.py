from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import User
from ..services.dashboard import build_dashboard

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])

PERIOD_MAP = {
    "7D": 7,
    "7": 7,
    "30D": 30,
    "30": 30,
    "90D": 90,
    "90": 90,
    "ALL": 0,
    "all": 0,
    "0": 0,
}


@router.get("")
def dashboard(
    period: str = "30D",
    auto_process: bool = True,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    period_days = PERIOD_MAP.get(period.upper() if period else "30D", 30)
    return build_dashboard(db, user, period_days=period_days, auto_process=auto_process)
