"""Admin-only sales analytics overview."""

from __future__ import annotations

from fastapi import APIRouter

from ..schemas import DashboardOverview
from ..security import AdminUser, DbSession
from ..services.dashboard import build_dashboard

router = APIRouter(prefix="/analytics", tags=["Analytics"])


@router.get("/overview", response_model=DashboardOverview)
def analytics_overview(user: AdminUser, db: DbSession) -> DashboardOverview:
    return build_dashboard(user, db)
