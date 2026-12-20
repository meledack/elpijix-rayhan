"""Cylinder order lifecycle with quota checks, stock sync, and sales ledger."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from ..geo import eta_minutes_for, haversine_km
from ..models import (
    CylinderOrder,
    CylinderStock,
    OrderTrackingPoint,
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
    stock = order.stock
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
        "destination_lat": order.destination_lat,
        "destination_lon": order.destination_lon,
        "origin_lat": stock.latitude if stock else None,
        "origin_lon": stock.longitude if stock else None,
        "courier_name": order.courier_name or "",
        "courier_lat": order.courier_lat,
        "courier_lon": order.courier_lon,
        "courier_accuracy_m": order.courier_accuracy_m,
        "courier_located_at": order.courier_located_at,
        "dispatched_at": order.dispatched_at,
        "notes": order.notes,
        "pangkalan_name": stock.pangkalan_name if stock else None,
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
    destination_lat: float | None = None,
    destination_lon: float | None = None,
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
        destination_lat=destination_lat,
        destination_lon=destination_lon,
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
    now = datetime.now(timezone.utc)
    order.updated_at = now
    if new_status == "Diantar":
        order.dispatched_at = order.dispatched_at or now
        if not order.courier_name:
            order.courier_name = actor.full_name
            order.courier_id = actor.id
    if new_status in {"Dibatalkan"} and order.cylinder_variant == "LPG 3 kg (Melon)":
        if order.warga is not None:
            order.warga.used_subsidy_quota = max(0, int(order.warga.used_subsidy_quota or 0) - order.quantity)
    db.commit()
    db.refresh(order)
    return order


def list_tracking_points(db: Session, order_id: int, limit: int = 300) -> list[OrderTrackingPoint]:
    """Ambil jejak GPS terbaru (maks. ``limit``) dalam urutan waktu naik."""
    rows = db.execute(
        select(OrderTrackingPoint)
        .where(OrderTrackingPoint.order_id == order_id)
        .order_by(OrderTrackingPoint.recorded_at.desc(), OrderTrackingPoint.id.desc())
        .limit(limit)
    ).scalars().all()
    return list(reversed(rows))


def build_tracking_payload(
    order: CylinderOrder,
    points: list[OrderTrackingPoint],
    now: datetime | None = None,
) -> dict[str, Any]:
    """Gabungkan posisi kurir, titik tujuan, jejak, serta estimasi jarak/ETA jujur."""
    current = now or datetime.now(timezone.utc)
    distance_km: float | None = None
    distance_source: str | None = None
    eta_note = ""

    destination_ready = order.destination_lat is not None and order.destination_lon is not None
    courier_ready = order.courier_lat is not None and order.courier_lon is not None
    origin_ready = (
        order.stock is not None
        and order.stock.latitude is not None
        and order.stock.longitude is not None
    )

    if order.status in {"Selesai", "Dibatalkan"}:
        eta_note = (
            "Pesanan sudah selesai diantar."
            if order.status == "Selesai"
            else "Pesanan dibatalkan."
        )
    elif not destination_ready:
        eta_note = "Titik tujuan belum ditetapkan oleh warga."
    elif order.status != "Diantar":
        eta_note = "Estimasi perjalanan tersedia setelah pesanan mulai diantar."
    elif courier_ready:
        distance_km = round(
            haversine_km(
                float(order.courier_lat),
                float(order.courier_lon),
                float(order.destination_lat),
                float(order.destination_lon),
            ),
            2,
        )
        distance_source = "courier"
        eta_note = (
            "Estimasi garis lurus dari posisi GPS kurir ke tujuan "
            "(asumsi kecepatan kota 18 km/jam)."
        )
    elif origin_ready:
        distance_km = round(
            haversine_km(
                float(order.stock.latitude),
                float(order.stock.longitude),
                float(order.destination_lat),
                float(order.destination_lon),
            ),
            2,
        )
        distance_source = "pangkalan"
        eta_note = (
            "GPS kurir belum dibagikan; estimasi dari pangkalan ke tujuan "
            "(garis lurus, asumsi 18 km/jam)."
        )

    eta_minutes = eta_minutes_for(distance_km)
    return {
        "order": serialize_order(order),
        "points": [
            {
                "latitude": point.latitude,
                "longitude": point.longitude,
                "accuracy_m": point.accuracy_m,
                "recorded_at": point.recorded_at,
            }
            for point in points
        ],
        "distance_km": distance_km,
        "eta_minutes": eta_minutes,
        "distance_source": distance_source,
        "eta_note": eta_note,
        "server_time": current,
    }


def update_courier_location(
    db: Session,
    order: CylinderOrder,
    actor: User,
    latitude: float,
    longitude: float,
    accuracy_m: float | None = None,
) -> CylinderOrder:
    """Simpan posisi GPS kurir (hanya saat pesanan berstatus Diantar)."""
    if order.status != "Diantar":
        raise HTTPException(
            status_code=409,
            detail="Lokasi kurir hanya dapat dibagikan saat pesanan berstatus Diantar.",
        )
    now = datetime.now(timezone.utc)
    first_fix = order.courier_located_at is None
    order.courier_id = actor.id
    order.courier_name = actor.full_name
    order.courier_lat = round(float(latitude), 7)
    order.courier_lon = round(float(longitude), 7)
    order.courier_accuracy_m = round(float(accuracy_m), 1) if accuracy_m is not None else None
    order.courier_located_at = now
    order.updated_at = now
    db.add(
        OrderTrackingPoint(
            order_id=order.id,
            actor_id=actor.id,
            latitude=order.courier_lat,
            longitude=order.courier_lon,
            accuracy_m=order.courier_accuracy_m,
            recorded_at=now,
        )
    )
    if first_fix:
        log_action(
            db,
            actor,
            "order.tracking_start",
            "cylinder_order",
            order.id,
            {"order_code": order.order_code, "courier": actor.full_name},
        )
    db.commit()
    db.refresh(order)
    return order


def update_destination(
    db: Session,
    order: CylinderOrder,
    actor: User,
    latitude: float,
    longitude: float,
) -> CylinderOrder:
    """Tetapkan/perbarui titik tujuan pengantaran untuk pesanan aktif."""
    if order.status in {"Selesai", "Dibatalkan"}:
        raise HTTPException(
            status_code=409,
            detail="Titik tujuan tidak bisa diubah untuk pesanan yang sudah selesai atau dibatalkan.",
        )
    order.destination_lat = round(float(latitude), 7)
    order.destination_lon = round(float(longitude), 7)
    order.updated_at = datetime.now(timezone.utc)
    log_action(
        db,
        actor,
        "order.destination",
        "cylinder_order",
        order.id,
        {"order_code": order.order_code},
    )
    db.commit()
    db.refresh(order)
    return order
