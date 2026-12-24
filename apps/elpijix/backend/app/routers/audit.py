"""Immutable-style audit trail queries for CRUD, LISA, order, and stock changes."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import joinedload

from fastapi import APIRouter, Query

from ..models import AuditLog
from ..schemas import AuditOut
from ..security import AdminUser, DbSession

router = APIRouter(prefix="/audit", tags=["Audit Trail"])


def _serialize_audit(row: AuditLog) -> AuditOut:
    detail = row.detail
    if not isinstance(detail, dict):
        detail = {"fields": detail} if isinstance(detail, list) else {"value": detail}
    return AuditOut(
        id=row.id,
        user_id=row.user_id,
        user_name=row.user.full_name if row.user else None,
        action=row.action,
        entity=row.entity,
        entity_id=row.entity_id,
        detail=detail,
        created_at=row.created_at,
    )


@router.get("", response_model=list[AuditOut])
@router.get("/", response_model=list[AuditOut], include_in_schema=False)
def list_audit(
    user: AdminUser,
    db: DbSession,
    entity: str | None = None,
    action: str | None = None,
    limit: int = Query(default=100, ge=1, le=500),
) -> list[AuditOut]:
    statement = (
        select(AuditLog)
        .options(joinedload(AuditLog.user))
        .order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
    )
    if entity:
        statement = statement.where(AuditLog.entity == entity)
    if action:
        statement = statement.where(AuditLog.action == action)
    rows = db.execute(statement.limit(limit)).scalars().all()
    return [_serialize_audit(row) for row in rows]


@router.get("/audit-trail", response_model=list[AuditOut], include_in_schema=False)
def audit_trail(user: AdminUser, db: DbSession) -> list[AuditOut]:
    return list_audit(user, db, limit=100)
