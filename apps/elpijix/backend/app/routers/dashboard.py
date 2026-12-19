"""Unified role-aware bento dashboard."""

from __future__ import annotations

from fastapi import APIRouter

from ..schemas import DashboardOverview
from ..security import CurrentUser, DbSession
from ..services.dashboard import build_dashboard

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("", response_model=DashboardOverview)
@router.get("/", response_model=DashboardOverview, include_in_schema=False)
def dashboard(user: CurrentUser, db: DbSession) -> DashboardOverview:
    return build_dashboard(user, db)


@router.get("/overview", response_model=DashboardOverview, include_in_schema=False)
def dashboard_overview(user: CurrentUser, db: DbSession) -> DashboardOverview:
    return build_dashboard(user, db)
