"""Cylinder order lifecycle with quota checks, stock sync, and sales ledger."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from ..models import (
    CylinderOrder,
    CylinderStock,
    Transaction,
    User,
    category_for_variant,
    generate_order_code,
)
from .common import local_now, log_action, quota_payload

ORDER_FLOW: dict[str, set[str]] = {
    "Menunggu": {"Diproses", "Dibatalkan"},
    "Diproses": {"Diantar", "Dibatalkan"},
    "Diantar": {"Selesai", "Dibatalkan"},
    "Selesai": set(),
    "Dibatalkan": set(),
}


def serialize_order(order: CylinderOrder) -> dict[str, Any]:
    return {
        "id": order.id,
        "order_code": order.order_code,
        "warga_id": order.warga_id,
        "warga_name": order.warga_name,
        "nik_verified": order.nik_verified,
        "stock_id": order.stock_id,
        "cylinder_variant": order.cylinder_variant,
        "quantity": order.quantity,
        "total_price": order.total_price,
        "payment_method": order.payment_method,
        "status": order.status,
        "delivery_address": order.delivery_address,
        "notes": order.notes,
        "pangkalan_name": order.stock.pangkalan_name if order.stock else None,
        "created_at": order.created_at,
        "updated_at": order.updated_at,
        "completed_at": order.completed_at,
    }


def pick_stock(db: Session, variant: str, qty: int, stock_id: int | None) -> CylinderStock:
    if stock_id is not None:
        stock = db.get(CylinderStock, stock_id)
        if stock is None:
            raise HTTPException(status_code=404, detail="Stok pangkalan tidak ditemukan.")
        if stock.variant != variant:
            raise HTTPException(status_code=422, detail="Varian tabung tidak sesuai dengan stok.")
    else:
        stock = db.execute(
            select(CylinderStock)
            .where(CylinderStock.variant == variant, CylinderStock.full_cylinders >= qty)
            .order_by(CylinderStock.is_primary.desc(), CylinderStock.full_cylinders.desc())
        ).scalars().first()
        if stock is None:
            raise HTTPException(
                status_code=409,
                detail=f"Stok {variant} di semua pangkalan belum mencukupi.",
            )
    if stock.full_cylinders < qty:
        raise HTTPException(
            status_code=409,
            detail=f"Stok tabung isi {variant} hanya tersisa {stock.full_cylinders}.",
        )
    return stock


def create_order(
    db: Session,
    user: User,
    variant: str,
    qty: int,
    delivery_address: str,
    payment_method: str,
    stock_id: int | None = None,
    notes: str | None = None,
) -> CylinderOrder:
    if user.role != "warga":
        raise HTTPException(status_code=403, detail="Pemesanan tabung dilakukan dari akun warga.")
    if variant == "Non-Tabung / Operasional":
        raise HTTPException(status_code=422, detail="Pilih varian tabung LPG untuk pesanan.")
    if variant == "LPG 3 kg (Melon)":
        quota = quota_payload(db, user)
        if quota["total"] <= 0:
            raise HTTPException(
                status_code=409,
                detail="Kuota subsidi bulanan belum aktif. Hubungi petugas pangkalan.",
            )
        if quota["used"] + qty > quota["total"]:
            raise HTTPException(
                status_code=409,
                detail=(
                    f"Kuota subsidi tersisa {quota['remaining']} tabung. "
                    "Kurangi jumlah pesanan atau pilih varian non-subsidi."
                ),
            )
        quota_used = quota["used"]
    stock = pick_stock(db, variant, qty, stock_id)
    order = CylinderOrder(
        order_code=generate_order_code(),
        warga_id=user.id,
        warga_name=user.full_name,
        nik_verified=False,
        stock_id=stock.id,
        cylinder_variant=variant,
        quantity=qty,
        total_price=round(stock.unit_price * qty, 2),
        payment_method=payment_method,
        status="Menunggu",
        delivery_address=delivery_address,
        notes=notes,
    )
    db.add(order)
    db.flush()
    if variant == "LPG 3 kg (Melon)":
        user.used_subsidy_quota = int(quota_used) + qty
    log_action(
        db,
        user,
        "order.create",
        "cylinder_order",
        order.id,
        {
            "cylinder_variant": variant,
            "quantity": qty,
            "total": order.total_price,
            "pangkalan": stock.pangkalan_name,
        },
    )
    db.commit()
    db.refresh(order)
    return order


def advance_order(db: Session, order_id: int, new_status: str, actor: User) -> CylinderOrder:
    order = db.execute(
        select(CylinderOrder)
        .options(joinedload(CylinderOrder.warga), joinedload(CylinderOrder.stock))
        .where(CylinderOrder.id == order_id)
        .with_for_update()
    ).scalar_one_or_none()
    if order is None:
        raise HTTPException(status_code=404, detail="Pesanan tidak ditemukan.")
    if actor.role == "warga" and order.warga_id != actor.id:
        raise HTTPException(status_code=403, detail="Pesanan ini bukan milik akun Anda.")
    if order.status == new_status:
        return order
    if new_status not in ORDER_FLOW.get(order.status, set()):
        raise HTTPException(
            status_code=409,
            detail=f"Status tidak bisa berpindah dari {order.status} ke {new_status}.",
        )
    if actor.role == "warga" and new_status not in {"Dibatalkan"}:
        raise HTTPException(
            status_code=403,
            detail="Warga hanya dapat membatalkan pesanan. Petugas memproses pengiriman.",
        )
    if order.status == "Selesai":
        raise HTTPException(status_code=409, detail="Pesanan sudah selesai.")

    if new_status == "Selesai":
        stock = db.execute(
            select(CylinderStock)
            .where(CylinderStock.id == order.stock_id)
            .with_for_update()
        ).scalar_one()
        if stock.full_cylinders < order.quantity:
            raise HTTPException(
                status_code=409,
                detail="Stok fisik tidak mencukupi untuk menyelesaikan pesanan ini.",
            )
        stock.full_cylinders -= order.quantity
        stock.empty_cylinders += order.quantity
        stock.fill_percent = (
            round(stock.full_cylinders / stock.max_capacity * 100, 2) if stock.max_capacity else 0.0
        )
        stock.updated_at = datetime.now(timezone.utc)
        category = category_for_variant(order.cylinder_variant)
        transaction = Transaction(
            user_id=actor.id,
            title=f"Penjualan {order.quantity} Tabung {order.cylinder_variant} - {order.warga.full_name}",
            amount=order.total_price,
            type="income",
            category=category,
            cylinder_variant=order.cylinder_variant,
            cylinder_qty=order.quantity,
            payment_method=order.payment_method,
            counterparty_name=order.warga.full_name,
            notes=f"Pesanan #{order.id} · {order.delivery_address}",
            tags=["pesanan-warga", "otomatis"],
            ml_confidence=0.96,
            source="manual",
            transaction_date=datetime.now(timezone.utc),
            order_id=order.id,
        )
        db.add(transaction)
        db.flush()
        order.completed_at = datetime.now(timezone.utc)
        log_action(
            db,
            actor,
            "order.complete",
            "cylinder_order",
            order.id,
            {
                "transaction_id": transaction.id,
                "stock_after": stock.full_cylinders,
                "quantity": order.quantity,
            },
        )
    else:
        log_action(
            db,
            actor,
            "order.status",
            "cylinder_order",
            order.id,
            {"from": order.status, "to": new_status},
        )
    order.status = new_status
    order.updated_at = datetime.now(timezone.utc)
    if new_status in {"Dibatalkan"} and order.cylinder_variant == "LPG 3 kg (Melon)":
        if order.warga is not None:
            order.warga.used_subsidy_quota = max(0, int(order.warga.used_subsidy_quota or 0) - order.quantity)
    db.commit()
    db.refresh(order)
    return order
