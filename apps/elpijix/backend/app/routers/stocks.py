"""Cylinder inventory CRUD, multi-pangkalan stock, restock, and adjustment."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import joinedload

from fastapi import APIRouter, HTTPException, Query

from ..models import CylinderOrder, CylinderStock
from ..schemas import (
    RestockRequest,
    StockAdjustRequest,
    StockAggregate,
    StockCreate,
    StockOut,
    StockUpdate,
    Variant,
)
from ..security import CurrentUser, DbSession, OperatorUser
from ..services.common import log_action
from ..services.ml_engine import invalidate_bundle

router = APIRouter(prefix="/stocks", tags=["Cylinder Stock"])

LPG_VARIANTS = ("LPG 3 kg (Melon)", "Bright Gas 5.5 kg", "Elpiji 12 kg")

SHORT_LABELS = {
    "LPG 3 kg (Melon)": "Melon 3 kg",
    "Bright Gas 5.5 kg": "Bright Gas 5.5 kg",
    "Elpiji 12 kg": "Elpiji 12 kg",
    "Non-Tabung / Operasional": "Operasional",
}
WEIGHT_KG = {"LPG 3 kg (Melon)": 3.0, "Bright Gas 5.5 kg": 5.5, "Elpiji 12 kg": 12.0}


def _refresh_stock_metrics(row: CylinderStock) -> None:
    """Keep derived display fields in sync after any quantity change."""
    if not row.short_label:
        row.short_label = SHORT_LABELS.get(row.variant, "Operasional")
    if not row.weight_kg:
        row.weight_kg = WEIGHT_KG.get(row.variant, 0.0)
    row.fill_percent = (
        round(row.full_cylinders / row.max_capacity * 100, 2) if row.max_capacity > 0 else 0.0
    )


@router.get("", response_model=list[StockOut])
@router.get("/", response_model=list[StockOut], include_in_schema=False)
def list_stocks(
    user: CurrentUser,
    db: DbSession,
    variant: str | None = None,
    pangkalan: str | None = None,
) -> list[CylinderStock]:
    statement = select(CylinderStock).order_by(
        CylinderStock.is_primary.desc(), CylinderStock.pangkalan_name, CylinderStock.variant
    )
    if variant:
        statement = statement.where(CylinderStock.variant == variant)
    if pangkalan:
        statement = statement.where(CylinderStock.pangkalan_name.ilike(f"%{pangkalan}%"))
    return list(db.execute(statement).scalars().all())


@router.get("/summary", response_model=list[StockAggregate])
def stock_summary(user: CurrentUser, db: DbSession) -> list[StockAggregate]:
    rows = db.execute(select(CylinderStock)).scalars().all()
    result: list[StockAggregate] = []
    for variant in LPG_VARIANTS:
        matching = [row for row in rows if row.variant == variant]
        full = sum(row.full_cylinders for row in matching)
        empty = sum(row.empty_cylinders for row in matching)
        max_capacity = sum(row.max_capacity for row in matching)
        price = matching[0].unit_price if matching else 0.0
        result.append(
            StockAggregate(
                variant=variant,
                full_cylinders=full,
                empty_cylinders=empty,
                max_capacity=max_capacity,
                unit_price=price,
                low_stock=full < max(12, max_capacity * 0.15),
                pangkalan_count=len(matching),
            )
        )
    return result


@router.post("", response_model=StockOut, status_code=201)
@router.post("/", response_model=StockOut, status_code=201, include_in_schema=False)
def create_stock(payload: StockCreate, db: DbSession, user: OperatorUser) -> CylinderStock:
    row = CylinderStock(**payload.model_dump())
    _refresh_stock_metrics(row)
    db.add(row)
    db.flush()
    log_action(db, user, "stock.create", "cylinder_stock", row.id, payload.model_dump())
    db.commit()
    db.refresh(row)
    invalidate_bundle()
    return row


@router.get("/{stock_id}", response_model=StockOut)
def read_stock(stock_id: int, db: DbSession, user: CurrentUser) -> CylinderStock:
    row = db.get(CylinderStock, stock_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Stok tidak ditemukan.")
    return row


@router.patch("/{stock_id}", response_model=StockOut)
@router.put("/{stock_id}", response_model=StockOut, include_in_schema=False)
def update_stock(stock_id: int, payload: StockUpdate, db: DbSession, user: OperatorUser) -> CylinderStock:
    row = db.get(CylinderStock, stock_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Stok tidak ditemukan.")
    fields = payload.model_fields_set
    for field in (
        "full_cylinders",
        "empty_cylinders",
        "max_capacity",
        "unit_price",
        "pangkalan_name",
        "district",
        "address",
        "latitude",
        "longitude",
    ):
        if field in fields:
            value = getattr(payload, field)
            if value is not None:
                setattr(row, field, value)
    if (row.latitude is None) != (row.longitude is None):
        raise HTTPException(status_code=422, detail="Koordinat pangkalan harus diisi berpasangan.")
    if row.full_cylinders < 0 or row.empty_cylinders < 0:
        raise HTTPException(status_code=422, detail="Jumlah tabung tidak boleh negatif.")
    _refresh_stock_metrics(row)
    db.flush()
    log_action(db, user, "stock.update", "cylinder_stock", row.id, {"fields": sorted(fields)})
    db.commit()
    db.refresh(row)
    invalidate_bundle()
    return row


@router.post("/restock", response_model=StockOut)
def restock(payload: RestockRequest, db: DbSession, user: OperatorUser) -> CylinderStock:
    statement = select(CylinderStock)
    if payload.stock_id is not None:
        statement = statement.where(CylinderStock.id == payload.stock_id)
    elif payload.variant is not None:
        statement = statement.where(CylinderStock.variant == payload.variant).order_by(
            CylinderStock.is_primary.desc(), CylinderStock.full_cylinders
        )
    row = db.execute(statement).scalars().first()
    if row is None:
        raise HTTPException(status_code=404, detail="Stok tidak ditemukan.")
    new_full = row.full_cylinders + payload.full_delta
    new_empty = row.empty_cylinders + payload.empty_delta
    if new_full < 0 or new_empty < 0:
        raise HTTPException(status_code=422, detail="Perubahan stok membuat jumlah tabung negatif.")
    row.full_cylinders = new_full
    row.empty_cylinders = new_empty
    _refresh_stock_metrics(row)
    db.flush()
    log_action(
        db,
        user,
        "stock.restock",
        "cylinder_stock",
        row.id,
        {
            "variant": row.variant,
            "full_delta": payload.full_delta,
            "empty_delta": payload.empty_delta,
            "reason": payload.reason,
            "full_after": row.full_cylinders,
            "empty_after": row.empty_cylinders,
        },
    )
    db.commit()
    db.refresh(row)
    invalidate_bundle()
    return row


@router.post("/{stock_id}/adjust", response_model=StockOut)
def adjust_stock(
    stock_id: int, payload: StockAdjustRequest, db: DbSession, user: OperatorUser
) -> CylinderStock:
    """Apply audited signed deltas to one pangkalan's cylinder stock."""
    row = db.get(CylinderStock, stock_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Stok tidak ditemukan.")
    new_full = row.full_cylinders + payload.delta_full
    new_empty = row.empty_cylinders + payload.delta_empty
    if new_full < 0 or new_empty < 0:
        raise HTTPException(status_code=422, detail="Perubahan stok membuat jumlah tabung negatif.")
    row.full_cylinders = new_full
    row.empty_cylinders = new_empty
    _refresh_stock_metrics(row)
    db.flush()
    log_action(
        db,
        user,
        "stock.adjust",
        "cylinder_stock",
        row.id,
        {
            "variant": row.variant,
            "delta_full": payload.delta_full,
            "delta_empty": payload.delta_empty,
            "reason": payload.reason,
            "fill_percent": row.fill_percent,
            "full_after": row.full_cylinders,
            "empty_after": row.empty_cylinders,
        },
    )
    db.commit()
    db.refresh(row)
    invalidate_bundle()
    return row


@router.delete("/{stock_id}", status_code=204)
def delete_stock(stock_id: int, db: DbSession, user: OperatorUser) -> None:
    row = db.get(CylinderStock, stock_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Stok tidak ditemukan.")
    referenced = db.execute(
        select(CylinderOrder.id).where(CylinderOrder.stock_id == stock_id).limit(1)
    ).scalar_one_or_none()
    if referenced is not None:
        raise HTTPException(
            status_code=409,
            detail="Stok sudah punya riwayat pesanan. Nonaktifkan daripada menghapus.",
        )
    db.delete(row)
    log_action(db, user, "stock.delete", "cylinder_stock", stock_id, {"variant": row.variant})
    db.commit()
    invalidate_bundle()
