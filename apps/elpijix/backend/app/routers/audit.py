"""Immutable-style audit trail queries for CRUD, LISA, order, and stock changes."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import joinedload

from fastapi import APIRouter, Query

from ..models import AuditLog
from ..schemas import AuditOut
from ..security import CurrentUser, DbSession

router = APIRouter(prefix="/audit", tags=["Audit Trail"])


@router.get("", response_model=list[AuditOut])
@router.get("/", response_model=list[AuditOut], include_in_schema=False)
def list_audit(
    user: CurrentUser,
    db: DbSession,
    entity: str | None = None,
    action: str | None = None,
    limit: int = Query(default=100, ge=1, le=500),
) -> list[AuditOut]:
    statement = select(AuditLog).options(joinedload(AuditLog.user)).order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
    if user.role != "admin":
        statement = statement.where(AuditLog.user_id == user.id)
    if entity:
        statement = statement.where(AuditLog.entity == entity)
    if action:
        statement = statement.where(AuditLog.action == action)
    rows = db.execute(statement.limit(limit)).scalars().all()
    return [
        AuditOut.model_validate(row).model_copy(update={"user_name": row.user.full_name if row.user else None})
        for row in rows
    ]


@router.get("/audit-trail", response_model=list[AuditOut], include_in_schema=False)
def audit_trail(user: CurrentUser, db: DbSession) -> list[AuditOut]:
    return list_audit(user, db, limit=100)
