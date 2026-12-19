from __future__ import annotations

import csv
import io
import math
from datetime import datetime, time, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import Transaction, User, utcnow
from ..schemas import (
    BulkDeleteRequest,
    BulkDeleteResponse,
    TransactionCreate,
    TransactionListResponse,
    TransactionOut,
    TransactionUpdate,
)
from ..services.audit import log_audit
from ..services.ml_engine import MLDataError, ml_engine

router = APIRouter(prefix="/api/transactions", tags=["transactions"])

AUTO_CATEGORY_VALUES = {"", "auto", "auto (ml)", "auto-ml", "otomatis"}


def _build_filters(
    user_id: int,
    *,
    tx_type: str | None = None,
    category: str | None = None,
    payment_method: str | None = None,
    source: str | None = None,
    is_anomaly: bool | None = None,
    min_amount: float | None = None,
    max_amount: float | None = None,
    start_date: datetime | None = None,
    end_date: datetime | None = None,
    search: str | None = None,
) -> list:
    filters = [Transaction.user_id == user_id]
    if tx_type:
        filters.append(Transaction.type == tx_type)
    if category:
        filters.append(Transaction.category == category)
    if payment_method:
        filters.append(Transaction.payment_method == payment_method)
    if source:
        filters.append(Transaction.source == source)
    if is_anomaly is not None:
        filters.append(Transaction.is_anomaly.is_(is_anomaly))
    if min_amount is not None:
        filters.append(Transaction.amount >= min_amount)
    if max_amount is not None:
        filters.append(Transaction.amount <= max_amount)
    if start_date is not None:
        filters.append(Transaction.transaction_date >= start_date)
    if end_date is not None:
        end_exclusive = (
            end_date + timedelta(days=1) if end_date.time() == time.min else end_date
        )
        filters.append(Transaction.transaction_date < end_exclusive)
    if search:
        pattern = f"%{search.strip()}%"
        filters.append(
            or_(
                Transaction.title.ilike(pattern),
                Transaction.notes.ilike(pattern),
                Transaction.tags.ilike(pattern),
            )
        )
    return filters


def _order_by(sort: str):
    mapping = {
        "newest": (Transaction.transaction_date.desc(), Transaction.id.desc()),
        "oldest": (Transaction.transaction_date.asc(), Transaction.id.asc()),
        "date_desc": (Transaction.transaction_date.desc(), Transaction.id.desc()),
        "date_asc": (Transaction.transaction_date.asc(), Transaction.id.asc()),
        "amount_desc": (Transaction.amount.desc(), Transaction.id.desc()),
        "amount_asc": (Transaction.amount.asc(), Transaction.id.asc()),
        "anomaly_desc": (Transaction.anomaly_score.desc(), Transaction.transaction_date.desc()),
        "anomaly_asc": (Transaction.anomaly_score.asc(), Transaction.transaction_date.desc()),
    }
    return mapping.get(sort, mapping["newest"])


def _summary(db: Session, filters: list) -> tuple[float, float, int]:
    row = db.execute(
        select(
            func.coalesce(
                func.sum(case((Transaction.type == "income", Transaction.amount), else_=0.0)),
                0.0,
            ),
            func.coalesce(
                func.sum(case((Transaction.type == "expense", Transaction.amount), else_=0.0)),
                0.0,
            ),
            func.count(Transaction.id),
        ).where(*filters)
    ).one()
    return float(row[0] or 0.0), float(row[1] or 0.0), int(row[2] or 0)


def _ml_prepare(
    db: Session,
    user: User,
    title: str,
    tx_type: str,
    amount: float,
    category: str,
    moment: datetime,
) -> tuple[str, float, bool, float, str | None]:
    resolved_category = (category or "").strip()
    confidence = 0.0
    if resolved_category.lower() in AUTO_CATEGORY_VALUES:
        try:
            prediction = ml_engine.predict_category(db, user.id, title, tx_type)
            resolved_category = prediction["category"]
            confidence = float(prediction["confidence"])
        except MLDataError:
            resolved_category = "Lainnya"

    try:
        scoring = ml_engine.score_transaction(
            db, user.id, float(amount), resolved_category, moment
        )
        return (
            resolved_category,
            confidence,
            bool(scoring["is_anomaly"]),
            float(scoring["anomaly_score"]),
            scoring["anomaly_reason"] or None,
        )
    except MLDataError:
        return resolved_category, confidence, False, 0.0, None


def _snapshot(row: Transaction) -> dict:
    return {
        "title": row.title,
        "amount": row.amount,
        "type": row.type,
        "category": row.category,
        "payment_method": row.payment_method,
        "notes": row.notes,
        "tags": row.tags,
        "transaction_date": row.transaction_date.isoformat(),
        "source": row.source,
    }


@router.get("", response_model=TransactionListResponse)
def list_transactions(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=200),
    tx_type: Literal["income", "expense"] | None = Query(None, alias="type"),
    category: str | None = None,
    payment_method: str | None = None,
    source: str | None = None,
    is_anomaly: bool | None = None,
    min_amount: float | None = Query(None, ge=0),
    max_amount: float | None = Query(None, ge=0),
    start_date: datetime | None = None,
    end_date: datetime | None = None,
    search: str | None = Query(None, max_length=200),
    sort: str = "newest",
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TransactionListResponse:
    filters = _build_filters(
        user.id,
        tx_type=tx_type,
        category=category,
        payment_method=payment_method,
        source=source,
        is_anomaly=is_anomaly,
        min_amount=min_amount,
        max_amount=max_amount,
        start_date=start_date,
        end_date=end_date,
        search=search,
    )
    income, expense, total = _summary(db, filters)
    rows = db.scalars(
        select(Transaction)
        .where(*filters)
        .order_by(*_order_by(sort))
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()

    return TransactionListResponse(
        items=[TransactionOut.model_validate(row) for row in rows],
        total_count=total,
        filtered_income=round(income, 2),
        filtered_expense=round(expense, 2),
        filtered_net=round(income - expense, 2),
        page=page,
        page_size=page_size,
        pages=math.ceil(total / page_size) if total else 0,
    )


@router.get("/export")
def export_transactions(
    tx_type: Literal["income", "expense"] | None = Query(None, alias="type"),
    category: str | None = None,
    payment_method: str | None = None,
    source: str | None = None,
    is_anomaly: bool | None = None,
    min_amount: float | None = Query(None, ge=0),
    max_amount: float | None = Query(None, ge=0),
    start_date: datetime | None = None,
    end_date: datetime | None = None,
    search: str | None = Query(None, max_length=200),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    filters = _build_filters(
        user.id,
        tx_type=tx_type,
        category=category,
        payment_method=payment_method,
        source=source,
        is_anomaly=is_anomaly,
        min_amount=min_amount,
        max_amount=max_amount,
        start_date=start_date,
        end_date=end_date,
        search=search,
    )
    income, expense, total = _summary(db, filters)
    rows = db.scalars(
        select(Transaction).where(*filters).order_by(Transaction.transaction_date.desc())
    ).all()

    def line(values: list) -> str:
        buffer = io.StringIO()
        writer = csv.writer(buffer)
        writer.writerow(values)
        return buffer.getvalue()

    def generate():
        yield "\ufeff"
        yield line(["E-LPG Rayhan AI - Laporan Keuangan Pribadi"])
        yield line(["Dibuat", utcnow().strftime("%Y-%m-%d %H:%M:%S")])
        yield line(["Total Pemasukan", f"{income:.2f}"])
        yield line(["Total Pengeluaran", f"{expense:.2f}"])
        yield line(["Arus Kas Bersih", f"{income - expense:.2f}"])
        yield line(["Jumlah Transaksi", total])
        yield line([])
        yield line(
            [
                "Tanggal",
                "Jenis",
                "Kategori",
                "Judul",
                "Metode",
                "Sumber",
                "Jumlah",
                "Catatan",
                "Tags",
                "Anomali",
                "Skor Anomali",
                "Alasan Anomali",
            ]
        )
        for row in rows:
            yield line(
                [
                    row.transaction_date.strftime("%Y-%m-%d %H:%M"),
                    row.type,
                    row.category,
                    row.title,
                    row.payment_method,
                    row.source,
                    f"{row.amount:.2f}",
                    row.notes or "",
                    row.tags or "",
                    "YA" if row.is_anomaly else "TIDAK",
                    f"{row.anomaly_score:.4f}",
                    row.anomaly_reason or "",
                ]
            )

    filename = f"e-lpg-rayhan-{utcnow().strftime('%Y%m%d-%H%M')}.csv"
    return StreamingResponse(
        generate(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("", response_model=TransactionOut, status_code=status.HTTP_201_CREATED)
def create_transaction(
    payload: TransactionCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TransactionOut:
    moment = payload.transaction_date or utcnow()
    category, confidence, is_anomaly, anomaly_score, anomaly_reason = _ml_prepare(
        db, user, payload.title, payload.type, payload.amount, payload.category, moment
    )
    row = Transaction(
        user_id=user.id,
        title=payload.title.strip(),
        amount=float(payload.amount),
        type=payload.type,
        category=category,
        payment_method=payload.payment_method,
        notes=payload.notes,
        tags=payload.tags,
        transaction_date=moment,
        source=payload.source,
        is_anomaly=is_anomaly,
        anomaly_score=anomaly_score,
        anomaly_reason=anomaly_reason,
        ml_confidence=confidence,
    )
    db.add(row)
    db.flush()
    log_audit(
        db,
        user.id,
        "CREATE_TRANSACTION",
        "Transaction",
        row.id,
        {"after": _snapshot(row), "auto_category_confidence": confidence},
    )
    db.commit()
    db.refresh(row)
    return TransactionOut.model_validate(row)


@router.get("/{transaction_id}", response_model=TransactionOut)
def get_transaction(
    transaction_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TransactionOut:
    row = db.scalar(
        select(Transaction).where(
            Transaction.id == transaction_id, Transaction.user_id == user.id
        )
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Transaksi tidak ditemukan.")
    return TransactionOut.model_validate(row)


@router.put("/{transaction_id}", response_model=TransactionOut)
@router.patch("/{transaction_id}", response_model=TransactionOut)
def update_transaction(
    transaction_id: int,
    payload: TransactionUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TransactionOut:
    row = db.scalar(
        select(Transaction).where(
            Transaction.id == transaction_id, Transaction.user_id == user.id
        )
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Transaksi tidak ditemukan.")

    before = _snapshot(row)
    updates = payload.model_dump(exclude_unset=True)
    ml_relevant = any(
        field in updates for field in ("title", "amount", "type", "category", "transaction_date")
    )

    for field, value in updates.items():
        if field == "transaction_date":
            if value is not None:
                row.transaction_date = value
            continue
        if value is not None:
            setattr(row, field, value)

    if ml_relevant:
        category, confidence, is_anomaly, score, reason = _ml_prepare(
            db,
            user,
            row.title,
            row.type,
            float(row.amount),
            row.category,
            row.transaction_date,
        )
        row.category = category
        row.ml_confidence = confidence
        row.is_anomaly = is_anomaly
        row.anomaly_score = score
        row.anomaly_reason = reason
        row.is_reviewed = False

    after = _snapshot(row)
    log_audit(
        db,
        user.id,
        "UPDATE_TRANSACTION",
        "Transaction",
        row.id,
        {"before": before, "after": after},
    )
    db.commit()
    db.refresh(row)
    return TransactionOut.model_validate(row)


@router.delete("/{transaction_id}")
def delete_transaction(
    transaction_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    row = db.scalar(
        select(Transaction).where(
            Transaction.id == transaction_id, Transaction.user_id == user.id
        )
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Transaksi tidak ditemukan.")
    snapshot = _snapshot(row)
    log_audit(
        db,
        user.id,
        "DELETE_TRANSACTION",
        "Transaction",
        row.id,
        {"deleted": snapshot},
    )
    db.delete(row)
    db.commit()
    return {"deleted": 1, "id": transaction_id, "transaction": snapshot}


@router.post("/bulk-delete", response_model=BulkDeleteResponse)
def bulk_delete(
    payload: BulkDeleteRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BulkDeleteResponse:
    rows = db.scalars(
        select(Transaction).where(
            Transaction.user_id == user.id, Transaction.id.in_(payload.ids)
        )
    ).all()
    if not rows:
        raise HTTPException(status_code=404, detail="Tidak ada transaksi yang cocok.")

    deleted_ids: list[int] = []
    for row in rows:
        snapshot = _snapshot(row)
        log_audit(
            db,
            user.id,
            "BULK_DELETE_TRANSACTION",
            "Transaction",
            row.id,
            {"deleted": snapshot},
        )
        db.delete(row)
        deleted_ids.append(row.id)
    db.commit()
    return BulkDeleteResponse(deleted=len(deleted_ids), ids=deleted_ids)
