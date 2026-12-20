"""Citizen order lifecycle for LPG cylinder variants."""

from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import joinedload

from fastapi import APIRouter, HTTPException, Query

from ..models import CylinderOrder
from ..schemas import (
    CourierLocationUpdate,
    DestinationUpdate,
    OrderCreate,
    OrderOut,
    OrderPage,
    OrderStatus,
    OrderStatusUpdate,
    OrderTrackingOut,
)
from ..security import CurrentUser, DbSession, OperatorUser
from ..services.orders import (
    advance_order,
    build_tracking_payload,
    create_order,
    list_tracking_points,
    serialize_order,
    update_courier_location,
    update_destination,
)

router = APIRouter(prefix="/orders", tags=["Cylinder Orders"])

NEXT_STATUS = {
    "Menunggu": "Diproses",
    "Diproses": "Diantar",
    "Diantar": "Selesai",
    "Selesai": "Selesai",
    "Dibatalkan": "Dibatalkan",
}


def _load_order(db: DbSession, order_id: int) -> CylinderOrder:
    order = db.execute(
        select(CylinderOrder)
        .options(joinedload(CylinderOrder.warga), joinedload(CylinderOrder.stock))
        .where(CylinderOrder.id == order_id)
    ).scalar_one_or_none()
    if order is None:
        raise HTTPException(status_code=404, detail="Pesanan tidak ditemukan.")
    return order


@router.get("", response_model=OrderPage)
@router.get("/", response_model=OrderPage, include_in_schema=False)
def list_orders(
    user: CurrentUser,
    db: DbSession,
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=100),
    status: str | None = None,
    variant: str | None = None,
    search: str | None = None,
) -> OrderPage:
    statement = select(CylinderOrder).options(
        joinedload(CylinderOrder.warga), joinedload(CylinderOrder.stock)
    )
    if user.role == "warga":
        statement = statement.where(CylinderOrder.warga_id == user.id)
    if status:
        statement = statement.where(CylinderOrder.status == status)
    if variant:
        statement = statement.where(CylinderOrder.cylinder_variant == variant)
    if search and search.strip():
        pattern = f"%{search.strip().lower()}%"
        statement = statement.where(
            func.lower(CylinderOrder.delivery_address).like(pattern)
            | func.lower(CylinderOrder.cylinder_variant).like(pattern)
            | func.lower(CylinderOrder.notes).like(pattern)
        )
    matching_ids_statement = statement.order_by(None).with_only_columns(
        CylinderOrder.id, maintain_column_froms=True
    )
    matching_ids = [int(row[0]) for row in db.execute(matching_ids_statement).all()]
    rows = db.execute(
        statement.order_by(CylinderOrder.created_at.desc(), CylinderOrder.id.desc())
        .limit(page_size)
        .offset((page - 1) * page_size)
    ).scalars().unique().all()
    return OrderPage(
        items=[OrderOut.model_validate(serialize_order(row)) for row in rows],
        total=len(matching_ids),
        page=page,
        page_size=page_size,
    )


@router.post("", response_model=OrderOut, status_code=201)
@router.post("/", response_model=OrderOut, status_code=201, include_in_schema=False)
def create(payload: OrderCreate, db: DbSession, user: CurrentUser) -> OrderOut:
    order = create_order(
        db=db,
        user=user,
        variant=payload.cylinder_variant,
        qty=payload.quantity,
        delivery_address=payload.delivery_address,
        payment_method=payload.payment_method,
        stock_id=payload.stock_id,
        notes=payload.notes,
        destination_lat=payload.destination_lat,
        destination_lon=payload.destination_lon,
    )
    order = _load_order(db, order.id)
    return OrderOut.model_validate(serialize_order(order))


@router.get("/{order_id}", response_model=OrderOut)
def read(order_id: int, db: DbSession, user: CurrentUser) -> OrderOut:
    order = _load_order(db, order_id)
    if user.role == "warga" and order.warga_id != user.id:
        raise HTTPException(status_code=403, detail="Pesanan ini bukan milik akun Anda.")
    return OrderOut.model_validate(serialize_order(order))


@router.get("/{order_id}/tracking", response_model=OrderTrackingOut)
def read_tracking(order_id: int, db: DbSession, user: CurrentUser) -> OrderTrackingOut:
    order = _load_order(db, order_id)
    if user.role == "warga" and order.warga_id != user.id:
        raise HTTPException(status_code=403, detail="Pesanan ini bukan milik akun Anda.")
    points = list_tracking_points(db, order.id)
    return OrderTrackingOut.model_validate(build_tracking_payload(order, points))


@router.post("/{order_id}/location", response_model=OrderTrackingOut)
def share_location(
    order_id: int,
    payload: CourierLocationUpdate,
    db: DbSession,
    user: OperatorUser,
) -> OrderTrackingOut:
    current = _load_order(db, order_id)
    update_courier_location(
        db,
        current,
        user,
        payload.latitude,
        payload.longitude,
        payload.accuracy_m,
    )
    order = _load_order(db, order_id)
    points = list_tracking_points(db, order.id)
    return OrderTrackingOut.model_validate(build_tracking_payload(order, points))


@router.post("/{order_id}/destination", response_model=OrderTrackingOut)
def set_destination(
    order_id: int,
    payload: DestinationUpdate,
    db: DbSession,
    user: CurrentUser,
) -> OrderTrackingOut:
    current = _load_order(db, order_id)
    if user.role == "warga" and current.warga_id != user.id:
        raise HTTPException(status_code=403, detail="Pesanan ini bukan milik akun Anda.")
    update_destination(db, current, user, payload.latitude, payload.longitude)
    order = _load_order(db, order_id)
    points = list_tracking_points(db, order.id)
    return OrderTrackingOut.model_validate(build_tracking_payload(order, points))


@router.post("/{order_id}/advance", response_model=OrderOut)
def advance(order_id: int, db: DbSession, user: OperatorUser) -> OrderOut:
    current = _load_order(db, order_id)
    if current.status in {"Selesai", "Dibatalkan"}:
        return OrderOut.model_validate(serialize_order(current))
    new_status = NEXT_STATUS.get(current.status, "Menunggu")
    order = advance_order(db, order_id, new_status, user)
    order = _load_order(db, order.id)
    return OrderOut.model_validate(serialize_order(order))


@router.patch("/{order_id}/status", response_model=OrderOut)
@router.post("/{order_id}/status", response_model=OrderOut, include_in_schema=False)
def update_status(
    order_id: int, payload: OrderStatusUpdate, db: DbSession, user: OperatorUser
) -> OrderOut:
    order = advance_order(db, order_id, payload.status, user)
    order = _load_order(db, order.id)
    return OrderOut.model_validate(serialize_order(order))


@router.post("/{order_id}/cancel", response_model=OrderOut)
def cancel(order_id: int, db: DbSession, user: CurrentUser) -> OrderOut:
    order = advance_order(db, order_id, "Dibatalkan", user)
    order = _load_order(db, order.id)
    return OrderOut.model_validate(serialize_order(order))


@router.patch("/{order_id}/cancel", response_model=OrderOut, include_in_schema=False)
def cancel_patch(order_id: int, db: DbSession, user: CurrentUser) -> OrderOut:
    return cancel(order_id, db, user)
