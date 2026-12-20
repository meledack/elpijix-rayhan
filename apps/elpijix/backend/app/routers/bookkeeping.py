"""Excel (.xlsx) bookkeeping export guarded by API key or admin session."""

from __future__ import annotations

from datetime import date, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import select
from sqlalchemy.orm import joinedload

from ..models import Transaction, User
from ..security import DbSession, require_bookkeeping_access
from ..services.bookkeeping_xlsx import build_bookkeeping_workbook
from ..services.common import day_start, local_now, log_action

router = APIRouter(tags=["Bookkeeping"])

XLSX_MEDIA_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


@router.get("/bookkeeping/export.xlsx", response_class=Response)
@router.get("/transactions/export.xlsx", response_class=Response, include_in_schema=False)
@router.get("/bookkeeping/export", response_class=Response, include_in_schema=False)
def export_bookkeeping_xlsx(
    db: DbSession,
    actor: Annotated[User | None, Depends(require_bookkeeping_access)],
    type: str | None = Query(default=None, pattern="^(income|expense)$"),
    category: str | None = Query(default=None, max_length=120),
    date_from: date | None = None,
    date_to: date | None = None,
) -> Response:
    """Download an Excel workbook with Harian / Mingguan / Bulanan / Detail sheets.

    Access: ``X-API-Key`` matching ``BOOKKEEPING_API_KEY`` (falls back to the
    profit-prediction / Groq key when unset) or an admin JWT session.
    """
    if date_from and date_to and date_from > date_to:
        raise HTTPException(status_code=422, detail="Tanggal mulai tidak boleh setelah tanggal akhir.")

    statement = select(Transaction).options(joinedload(Transaction.user))
    if type:
        statement = statement.where(Transaction.type == type)
    if category:
        statement = statement.where(Transaction.category == category)
    if date_from:
        statement = statement.where(Transaction.transaction_date >= day_start(date_from))
    if date_to:
        statement = statement.where(Transaction.transaction_date < day_start(date_to + timedelta(days=1)))
    statement = statement.order_by(Transaction.transaction_date.asc(), Transaction.id.asc())
    rows = db.execute(statement).scalars().unique().all()

    content = build_bookkeeping_workbook(
        rows,
        date_from=date_from,
        date_to=date_to,
        generated_at=local_now(),
    )
    log_action(
        db,
        actor,
        "bookkeeping.export_xlsx",
        "transaction",
        None,
        {
            "rows": len(rows),
            "type": type,
            "category": category,
            "date_from": date_from.isoformat() if date_from else None,
            "date_to": date_to.isoformat() if date_to else None,
            "via": "admin_session" if actor is not None else "api_key",
        },
    )
    db.commit()

    filename = f"elpijix-pembukuan-{local_now().date().isoformat()}.xlsx"
    return Response(
        content=content,
        media_type=XLSX_MEDIA_TYPE,
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-store",
        },
    )
