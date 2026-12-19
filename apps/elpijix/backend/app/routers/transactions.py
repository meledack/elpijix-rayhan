"""Full transaction CRUD, filters, bulk delete, summaries, and CSV export."""

from __future__ import annotations

import csv
import io
from datetime import date, datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, HTTPException, Query, Response
from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import joinedload

from ..models import Transaction, User
from ..schemas import (
    BulkDeleteRequest,
    BulkDeleteResponse,
    ReviewAnomalyRequest,
    ReviewAnomalyResponse,
    TransactionCreate,
    TransactionOut,
    TransactionPage,
    TransactionSummary,
    TransactionUpdate,
)
from ..security import CurrentUser, DbSession
from ..services.common import (
    day_start,
    infer_category,
    local_datetime,
    local_now,
    log_action,
    scoped_transactions,
    to_local,
)
from ..services.ml_engine import invalidate_bundle
from ..services.serialization import serialize_transaction

router = APIRouter(prefix="/transactions", tags=["Transactions"])


def _user_name(db: DbSession, user_id: int) -> str | None:
    owner = db.get(User, user_id)
    return owner.full_name if owner else None


def _check_mutation(user: User, row: Transaction) -> None:
    if user.role != "warga" and user.role != "admin" and user.role != "petugas":
        raise HTTPException(status_code=403, detail="Peran tidak diizinkan.")
    if user.role == "warga" and row.user_id != user.id:
        raise HTTPException(status_code=403, detail="Transaksi ini bukan milik akun Anda.")


def _apply_filters(
    statement,
    user: User,
    *,
    search: str | None = None,
    type: str | None = None,
    category: str | None = None,
    cylinder_variant: str | None = None,
    payment_method: str | None = None,
    source: str | None = None,
    anomaly: bool | None = None,
    anomaly_reviewed: bool | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
):
    if search and search.strip():
        pattern = f"%{search.strip().lower()}%"
        statement = statement.where(
            or_(
                func.lower(Transaction.title).like(pattern),
                func.lower(Transaction.counterparty_name).like(pattern),
                func.lower(func.coalesce(Transaction.notes, "")).like(pattern),
                func.lower(Transaction.category).like(pattern),
            )
        )
    if type in {"income", "expense"}:
        statement = statement.where(Transaction.type == type)
    if category:
        statement = statement.where(Transaction.category == category)
    if cylinder_variant:
        statement = statement.where(Transaction.cylinder_variant == cylinder_variant)
    if payment_method:
        statement = statement.where(Transaction.payment_method == payment_method)
    if source:
        statement = statement.where(Transaction.source == source)
    if anomaly is not None:
        statement = statement.where(Transaction.is_anomaly.is_(anomaly))
    if anomaly_reviewed is not None:
        statement = statement.where(Transaction.is_anomaly_reviewed.is_(anomaly_reviewed))
    if date_from:
        statement = statement.where(Transaction.transaction_date >= day_start(date_from))
    if date_to:
        statement = statement.where(
            Transaction.transaction_date < day_start(date_to + timedelta(days=1))
        )
    return statement


@router.get("", response_model=TransactionPage)
@router.get("/", response_model=TransactionPage, include_in_schema=False)
def list_transactions(
    user: CurrentUser,
    db: DbSession,
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=200),
    search: str | None = None,
    type: str | None = Query(default=None, pattern="^(income|expense)$"),
    category: str | None = None,
    cylinder_variant: str | None = None,
    payment_method: str | None = None,
    source: str | None = None,
    anomaly: bool | None = None,
    anomaly_reviewed: bool | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    sort: str = "newest",
) -> TransactionPage:
    statement = scoped_transactions(user)
    statement = _apply_filters(
        statement,
        user,
        search=search,
        type=type,
        category=category,
        cylinder_variant=cylinder_variant,
        payment_method=payment_method,
        source=source,
        anomaly=anomaly,
        anomaly_reviewed=anomaly_reviewed,
        date_from=date_from,
        date_to=date_to,
    )
    matching_ids_statement = statement.order_by(None).with_only_columns(
        Transaction.id, maintain_column_froms=True
    )
    matching_ids = [int(row[0]) for row in db.execute(matching_ids_statement).all()]
    total = len(matching_ids)
    totals = {"income": 0.0, "expense": 0.0, "net": 0.0}
    if matching_ids:
        totals_rows = db.execute(
            select(Transaction.type, func.coalesce(func.sum(Transaction.amount), 0.0))
            .where(Transaction.id.in_(matching_ids))
            .group_by(Transaction.type)
        ).all()
        totals.update({tx_type: float(amount) for tx_type, amount in totals_rows})
        totals["net"] = totals["income"] - totals["expense"]
    order_by = {
        "newest": Transaction.transaction_date.desc(),
        "oldest": Transaction.transaction_date.asc(),
        "amount_desc": Transaction.amount.desc(),
        "amount_asc": Transaction.amount.asc(),
        "anomaly": Transaction.anomaly_score.desc(),
        "title": Transaction.title.asc(),
    }.get(sort, Transaction.transaction_date.desc())
    rows = db.execute(
        statement.options(joinedload(Transaction.user))
        .order_by(order_by, Transaction.id.desc())
        .limit(page_size)
        .offset((page - 1) * page_size)
    ).scalars().unique().all()
    items = [TransactionOut.model_validate(serialize_transaction(row)) for row in rows]
    return TransactionPage(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        totals={key: round(value, 2) for key, value in totals.items()},
    )


@router.post("", response_model=TransactionOut, status_code=201)
@router.post("/", response_model=TransactionOut, status_code=201, include_in_schema=False)
def create_transaction(payload: TransactionCreate, db: DbSession, user: CurrentUser) -> TransactionOut:
    category = payload.category or infer_category(
        payload.title, payload.type, payload.cylinder_variant
    )
    row = Transaction(
        user_id=user.id,
        title=payload.title.strip(),
        amount=payload.amount,
        type=payload.type,
        category=category,
        cylinder_variant=payload.cylinder_variant,
        cylinder_qty=payload.cylinder_qty,
        payment_method=payload.payment_method,
        counterparty_name=payload.counterparty_name.strip(),
        notes=payload.notes,
        tags=payload.tags,
        source=payload.source,
        transaction_date=(
            local_datetime(payload.transaction_date)
            if payload.transaction_date
            else datetime.now(timezone.utc)
        ),
        ml_confidence=0.78 if payload.category is None else 1.0,
    )
    db.add(row)
    db.flush()
    log_action(
        db,
        user,
        "transaction.create",
        "transaction",
        row.id,
        {"title": row.title, "amount": row.amount, "type": row.type, "category": row.category},
    )
    db.commit()
    db.refresh(row)
    invalidate_bundle()
    return TransactionOut.model_validate(serialize_transaction(row, user.full_name))


@router.get("/summary", response_model=TransactionSummary)
def transaction_summary(user: CurrentUser, db: DbSession) -> TransactionSummary:
    scope = scoped_transactions(user).subquery()
    totals = db.execute(
        select(scope.c.type, func.coalesce(func.sum(scope.c.amount), 0.0), func.count(scope.c.id))
        .group_by(scope.c.type)
    ).all()
    totals_map = {tx_type: float(amount) for tx_type, amount, _ in totals}
    count = sum(int(row[2]) for row in totals)
    income = totals_map.get("income", 0.0)
    expense = totals_map.get("expense", 0.0)
    anomaly_count = db.execute(
        select(func.count(Transaction.id)).where(Transaction.is_anomaly.is_(True))
    ).scalar_one()
    scope_filters = [Transaction.user_id == user.id] if user.role == "warga" else []
    by_category_rows = db.execute(
        select(Transaction.category, func.coalesce(func.sum(Transaction.amount), 0.0), func.count(Transaction.id))
        .where(*scope_filters)
        .group_by(Transaction.category)
        .order_by(func.sum(Transaction.amount).desc())
    ).all()
    by_variant_rows = db.execute(
        select(Transaction.cylinder_variant, func.coalesce(func.sum(Transaction.cylinder_qty), 0.0))
        .where(*scope_filters)
        .group_by(Transaction.cylinder_variant)
        .order_by(func.sum(Transaction.cylinder_qty).desc())
    ).all()
    if user.role == "warga":
        anomaly_count = db.execute(
            select(func.count(Transaction.id)).where(
                Transaction.user_id == user.id, Transaction.is_anomaly.is_(True)
            )
        ).scalar_one()
    return TransactionSummary(
        income=round(income, 2),
        expense=round(expense, 2),
        net=round(income - expense, 2),
        count=count,
        anomaly_count=int(anomaly_count),
        by_category=[
            {"name": name, "value": round(float(value), 2), "count": int(count_)}
            for name, value, count_ in by_category_rows
        ],
        by_variant=[{"name": name, "value": int(value)} for name, value in by_variant_rows],
    )


@router.post("/bulk-delete", response_model=BulkDeleteResponse)
def bulk_delete(payload: BulkDeleteRequest, db: DbSession, user: CurrentUser) -> BulkDeleteResponse:
    ids = sorted(set(payload.ids))
    statement = select(Transaction).where(Transaction.id.in_(ids))
    if user.role == "warga":
        statement = statement.where(Transaction.user_id == user.id)
    rows = db.execute(statement).scalars().all()
    for row in rows:
        db.delete(row)
    db.flush()
    log_action(
        db,
        user,
        "transaction.bulk_delete",
        "transaction",
        None,
        {"requested": len(ids), "deleted": len(rows), "ids": ids[:50]},
    )
    db.commit()
    invalidate_bundle()
    return BulkDeleteResponse(deleted=len(rows))


@router.get("/export.csv", response_class=Response)
@router.get("/export", response_class=Response, include_in_schema=False)
def export_csv(
    user: CurrentUser,
    db: DbSession,
    type: str | None = Query(default=None, pattern="^(income|expense)$"),
    category: str | None = None,
    search: str | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
) -> Response:
    statement = _apply_filters(
        scoped_transactions(user),
        user,
        type=type,
        category=category,
        search=search,
        date_from=date_from,
        date_to=date_to,
    ).order_by(Transaction.transaction_date.asc())
    rows = db.execute(statement.options(joinedload(Transaction.user))).scalars().unique().all()
    output = io.StringIO()
    writer = csv.writer(output, delimiter=",", lineterminator="\n")
    writer.writerow(
        [
            "ID",
            "Tanggal",
            "Jenis",
            "Judul",
            "Kategori",
            "Nominal IDR",
            "Varian Tabung",
            "Jumlah Tabung",
            "Metode Pembayaran",
            "Pelanggan / Vendor",
            "Sumber",
            "Anomali",
            "Skor Anomali",
            "Alasan Anomali",
            "Catatan",
            "Pengguna",
        ]
    )
    for row in rows:
        local_dt = to_local(row.transaction_date)
        writer.writerow(
            [
                row.id,
                local_dt.strftime("%Y-%m-%d %H:%M"),
                "Pemasukan" if row.type == "income" else "Pengeluaran",
                row.title,
                row.category,
                round(row.amount, 2),
                row.cylinder_variant,
                row.cylinder_qty,
                row.payment_method,
                row.counterparty_name,
                row.source,
                "Ya" if row.is_anomaly else "Tidak",
                round(row.anomaly_score, 3),
                row.anomaly_reason or "",
                row.notes or "",
                row.user.full_name if row.user else "",
            ]
        )
    log_action(db, user, "transaction.export_csv", "transaction", None, {"rows": len(rows)})
    db.commit()
    filename = f"elpijix-laporan-keuangan-{local_now().date().isoformat()}.csv"
    return Response(
        content=("\ufeff" + output.getvalue()).encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/{transaction_id}", response_model=TransactionOut)
def read_transaction(transaction_id: int, db: DbSession, user: CurrentUser) -> TransactionOut:
    row = db.execute(
        select(Transaction)
        .options(joinedload(Transaction.user))
        .where(Transaction.id == transaction_id)
    ).scalar_one_or_none()
    if row is None:
        raise HTTPException(status_code=404, detail="Transaksi tidak ditemukan.")
    _check_mutation(user, row)
    return TransactionOut.model_validate(serialize_transaction(row))


@router.patch("/{transaction_id}", response_model=TransactionOut)
@router.put("/{transaction_id}", response_model=TransactionOut, include_in_schema=False)
def update_transaction(
    transaction_id: int, payload: TransactionUpdate, db: DbSession, user: CurrentUser
) -> TransactionOut:
    row = db.get(Transaction, transaction_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Transaksi tidak ditemukan.")
    _check_mutation(user, row)
    fields = payload.model_fields_set
    for field in (
        "title",
        "amount",
        "type",
        "category",
        "cylinder_variant",
        "cylinder_qty",
        "payment_method",
        "counterparty_name",
        "notes",
        "tags",
    ):
        if field in fields:
            value = getattr(payload, field)
            if isinstance(value, str):
                value = value.strip()
            if field == "notes":
                setattr(row, field, value)
            elif field == "counterparty_name":
                if value is not None:
                    setattr(row, field, value)
            elif value is not None:
                setattr(row, field, value)
    if "transaction_date" in fields and payload.transaction_date:
        row.transaction_date = local_datetime(payload.transaction_date)
    db.flush()
    log_action(
        db,
        user,
        "transaction.update",
        "transaction",
        row.id,
        {"fields": sorted(fields), "title": row.title},
    )
    db.commit()
    db.refresh(row)
    invalidate_bundle()
    return TransactionOut.model_validate(serialize_transaction(row, _user_name(db, row.user_id)))


@router.patch("/{transaction_id}/dismiss-anomaly", response_model=ReviewAnomalyResponse)
@router.post("/{transaction_id}/dismiss-anomaly", response_model=ReviewAnomalyResponse, include_in_schema=False)
def dismiss_anomaly_review(
    transaction_id: int,
    payload: ReviewAnomalyRequest,
    db: DbSession,
    user: CurrentUser,
) -> ReviewAnomalyResponse:
    row = db.get(Transaction, transaction_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Transaksi tidak ditemukan.")
    _check_mutation(user, row)
    row.is_anomaly_reviewed = payload.reviewed
    db.flush()
    log_action(
        db,
        user,
        "anomaly.review" if payload.reviewed else "anomaly.reopen",
        "transaction",
        row.id,
        {"title": row.title, "reviewed": payload.reviewed},
    )
    db.commit()
    db.refresh(row)
    invalidate_bundle()
    return ReviewAnomalyResponse(
        id=row.id, is_anomaly=row.is_anomaly, is_reviewed=row.is_anomaly_reviewed
    )


@router.delete("/{transaction_id}", status_code=204)
def delete_transaction(transaction_id: int, db: DbSession, user: CurrentUser) -> Response:
    row = db.get(Transaction, transaction_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Transaksi tidak ditemukan.")
    _check_mutation(user, row)
    snapshot = serialize_transaction(row, _user_name(db, row.user_id))
    db.delete(row)
    log_action(
        db,
        user,
        "transaction.delete",
        "transaction",
        transaction_id,
        {"title": snapshot["title"], "amount": snapshot["amount"]},
    )
    db.commit()
    invalidate_bundle()
    return Response(status_code=204)
