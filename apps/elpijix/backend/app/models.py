"""Normalized relational model for the ELPIJI-X LPG distribution platform."""

from __future__ import annotations

from datetime import date, datetime, timezone
from typing import Any
from uuid import uuid4

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    event,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


ROLE_ADMIN = "admin"
ROLE_PETUGAS = "petugas"
ROLE_WARGA = "warga"
ROLES = (ROLE_ADMIN, ROLE_PETUGAS, ROLE_WARGA)

CYLINDER_VARIANTS = (
    "LPG 3 kg (Melon)",
    "Bright Gas 5.5 kg",
    "Elpiji 12 kg",
    "Non-Tabung / Operasional",
)

CYLINDER_THEME_COLORS = {
    "LPG 3 kg (Melon)": "#16A34A",
    "Bright Gas 5.5 kg": "#DB2777",
    "Elpiji 12 kg": "#0284C7",
    "Non-Tabung / Operasional": "#475569",
}

CYLINDER_PRICES = {
    "LPG 3 kg (Melon)": 20_000.0,
    "Bright Gas 5.5 kg": 95_000.0,
    "Elpiji 12 kg": 195_000.0,
    "Non-Tabung / Operasional": 0.0,
}

INCOME_CATEGORIES = (
    "Penjualan LPG 3 kg (Melon)",
    "Penjualan Bright Gas 5.5 kg",
    "Penjualan Elpiji 12 kg",
    "Deposit & Tukar Tabung",
    "Insentif & Margin Distribusi",
)

EXPENSE_CATEGORIES = (
    "Penebusan LO Pertamina / SPPBE",
    "Operasional Armada & BBM Truk",
    "Bongkar Muat & Upah Petugas",
    "Perawatan Katup, Seal & Uji Tabung",
    "Retribusi & Keamanan Pangkalan",
)

ALL_CATEGORIES = INCOME_CATEGORIES + EXPENSE_CATEGORIES

PAYMENT_METHODS = (
    "QRIS",
    "Tunai / Cash",
    "Transfer Bank",
    "SeaBank",
    "GoPay",
    "DANA",
)

SOURCES = ("manual", "ai_chat", "recurring", "seed")
ORDER_STATUSES = ("Menunggu", "Diproses", "Diantar", "Selesai", "Dibatalkan")
NAV_STYLES = (
    "liquid_glass",
    "neon_lens",
    "bounce",
    "neon_wave",
    "spotlight",
    "floating_button",
)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(190), unique=True, index=True, nullable=False)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(16), index=True, nullable=False, default=ROLE_WARGA)
    organization_name: Mapped[str] = mapped_column(String(190), nullable=False, default="")
    nik_masked: Mapped[str | None] = mapped_column(String(30), nullable=True)
    avatar_initials: Mapped[str] = mapped_column(String(4), nullable=False, default="EX")
    monthly_income_target: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    monthly_expense_limit: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    monthly_subsidy_quota: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    used_subsidy_quota: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    preferred_nav_style: Mapped[str] = mapped_column(
        String(32), nullable=False, default="floating_button"
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)

    transactions: Mapped[list["Transaction"]] = relationship(back_populates="user")
    orders: Mapped[list["CylinderOrder"]] = relationship(
        back_populates="warga", foreign_keys="CylinderOrder.warga_id"
    )
    goals: Mapped[list["SavingsGoal"]] = relationship(back_populates="user")
    budgets: Mapped[list["CategoryBudget"]] = relationship(back_populates="user")
    recurring_rules: Mapped[list["RecurringRule"]] = relationship(back_populates="user")
    chat_messages: Mapped[list["ChatMessage"]] = relationship(back_populates="user")
    audit_logs: Mapped[list["AuditLog"]] = relationship(back_populates="user")

    __table_args__ = (
        Index("ix_users_role_org", "role", "organization_name"),
        CheckConstraint("role IN ('warga', 'petugas', 'admin')", name="ck_users_role"),
    )


class Transaction(Base):
    __tablename__ = "transactions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(220), nullable=False)
    amount: Mapped[float] = mapped_column(Float, nullable=False)
    type: Mapped[str] = mapped_column(String(12), index=True, nullable=False)
    category: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    cylinder_variant: Mapped[str] = mapped_column(
        String(40), index=True, nullable=False, default="Non-Tabung / Operasional"
    )
    cylinder_qty: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    payment_method: Mapped[str] = mapped_column(String(30), nullable=False, default="Tunai / Cash")
    counterparty_name: Mapped[str] = mapped_column(String(190), nullable=False, default="")
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    tags: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    is_anomaly: Mapped[bool] = mapped_column(Boolean, index=True, nullable=False, default=False)
    is_anomaly_reviewed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    anomaly_score: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    anomaly_reason: Mapped[str | None] = mapped_column(String(320), nullable=True)
    ml_confidence: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    source: Mapped[str] = mapped_column(String(20), index=True, nullable=False, default="manual")
    transaction_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    order_id: Mapped[int | None] = mapped_column(
        ForeignKey("cylinder_orders.id", ondelete="SET NULL"), nullable=True, index=True
    )

    user: Mapped[User] = relationship(back_populates="transactions")
    order: Mapped["CylinderOrder | None"] = relationship(back_populates="transaction")

    __table_args__ = (
        Index("ix_transactions_user_date", "user_id", "transaction_date"),
        Index("ix_transactions_type_date", "type", "transaction_date"),
        Index("ix_transactions_category_date", "category", "transaction_date"),
        CheckConstraint("anomaly_score >= 0 AND anomaly_score <= 1", name="ck_transactions_anomaly_score"),
    )


class CylinderStock(Base):
    __tablename__ = "cylinder_stocks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    variant: Mapped[str] = mapped_column(String(40), index=True, nullable=False)
    full_cylinders: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    empty_cylinders: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    max_capacity: Mapped[int] = mapped_column(Integer, nullable=False, default=200)
    unit_price: Mapped[float] = mapped_column(Float, nullable=False)
    weight_kg: Mapped[float] = mapped_column(Float, nullable=False, default=3.0)
    short_label: Mapped[str] = mapped_column(String(60), nullable=False, default="")
    fill_percent: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    theme_color: Mapped[str] = mapped_column(String(20), nullable=False, default=CYLINDER_THEME_COLORS.get("Non-Tabung / Operasional", "#475569"))
    pangkalan_name: Mapped[str] = mapped_column(String(190), index=True, nullable=False)
    district: Mapped[str] = mapped_column(String(120), nullable=False, default="Palembang")
    address: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    is_primary: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=now_utc, onupdate=now_utc
    )

    orders: Mapped[list["CylinderOrder"]] = relationship(back_populates="stock")

    __table_args__ = (
        Index("ix_stocks_variant_pangkalan", "variant", "pangkalan_name", unique=True),
    )


class CylinderOrder(Base):
    __tablename__ = "cylinder_orders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    order_code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False, default="")
    warga_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    warga_name: Mapped[str] = mapped_column(String(190), nullable=False, default="")
    nik_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    stock_id: Mapped[int] = mapped_column(ForeignKey("cylinder_stocks.id", ondelete="RESTRICT"))
    cylinder_variant: Mapped[str] = mapped_column(String(40), index=True, nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    total_price: Mapped[float] = mapped_column(Float, nullable=False)
    payment_method: Mapped[str] = mapped_column(String(30), nullable=False, default="QRIS")
    status: Mapped[str] = mapped_column(String(20), index=True, nullable=False, default="Menunggu")
    delivery_address: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    destination_lat: Mapped[float | None] = mapped_column(Float, nullable=True)
    destination_lon: Mapped[float | None] = mapped_column(Float, nullable=True)
    courier_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    courier_name: Mapped[str] = mapped_column(String(190), nullable=False, default="")
    courier_lat: Mapped[float | None] = mapped_column(Float, nullable=True)
    courier_lon: Mapped[float | None] = mapped_column(Float, nullable=True)
    courier_accuracy_m: Mapped[float | None] = mapped_column(Float, nullable=True)
    courier_located_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    dispatched_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=now_utc, onupdate=now_utc
    )
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    warga: Mapped[User] = relationship(
        back_populates="orders", foreign_keys=[warga_id]
    )
    courier: Mapped[User | None] = relationship(foreign_keys=[courier_id])
    stock: Mapped[CylinderStock] = relationship(back_populates="orders")
    transaction: Mapped[Transaction | None] = relationship(
        back_populates="order", uselist=False, foreign_keys="Transaction.order_id"
    )

    __table_args__ = (Index("ix_orders_status_created", "status", "created_at"),)


class OrderTrackingPoint(Base):
    """Riwayat posisi GPS kurir untuk satu pesanan (jejak perjalanan)."""

    __tablename__ = "order_tracking_points"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    order_id: Mapped[int] = mapped_column(
        ForeignKey("cylinder_orders.id", ondelete="CASCADE"), index=True, nullable=False
    )
    actor_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    accuracy_m: Mapped[float | None] = mapped_column(Float, nullable=True)
    recorded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=now_utc, index=True
    )

    __table_args__ = (
        Index("ix_order_tracking_order_recorded", "order_id", "recorded_at"),
    )


class SavingsGoal(Base):
    __tablename__ = "savings_goals"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(190), nullable=False)
    target_amount: Mapped[float] = mapped_column(Float, nullable=False)
    current_amount: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    deadline: Mapped[date | None] = mapped_column(Date, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)

    user: Mapped[User] = relationship(back_populates="goals")


class CategoryBudget(Base):
    __tablename__ = "category_budgets"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    category: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    monthly_limit: Mapped[float] = mapped_column(Float, nullable=False)
    month: Mapped[str] = mapped_column(String(7), index=True, nullable=False)
    status: Mapped[str] = mapped_column(String(12), nullable=False, default="safe")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)

    user: Mapped[User] = relationship(back_populates="budgets")

    __table_args__ = (
        Index("ix_budgets_user_category_month", "user_id", "category", "month", unique=True),
        CheckConstraint(
            "status IN ('safe', 'warning', 'exceeded')",
            name="ck_category_budgets_status",
        ),
    )


class RecurringRule(Base):
    __tablename__ = "recurring_rules"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(190), nullable=False)
    amount: Mapped[float] = mapped_column(Float, nullable=False)
    type: Mapped[str] = mapped_column(String(12), nullable=False, default="expense")
    category: Mapped[str] = mapped_column(String(80), nullable=False)
    cylinder_variant: Mapped[str] = mapped_column(
        String(40), nullable=False, default="Non-Tabung / Operasional"
    )
    cylinder_qty: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    payment_method: Mapped[str] = mapped_column(String(30), nullable=False, default="Tunai / Cash")
    counterparty_name: Mapped[str] = mapped_column(String(190), nullable=False, default="")
    frequency: Mapped[str] = mapped_column(String(12), nullable=False, default="monthly")
    next_due: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    last_run_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)

    __table_args__ = (
        CheckConstraint(
            "frequency IN ('daily', 'weekly', 'monthly')",
            name="ck_recurring_frequency",
        ),
    )

    user: Mapped[User] = relationship(back_populates="recurring_rules")


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    session_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    role: Mapped[str] = mapped_column(String(16), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    intent_type: Mapped[str] = mapped_column(String(48), nullable=False, default="general")
    action_payload: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    emotion_state: Mapped[str] = mapped_column(String(16), nullable=False, default="neutral")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)

    user: Mapped[User] = relationship(back_populates="chat_messages")

    __table_args__ = (
        Index("ix_chat_user_session_created", "user_id", "session_id", "created_at"),
        CheckConstraint(
            "emotion_state IN ('neutral', 'happy', 'thinking', 'alert', 'sarcastic')",
            name="ck_chat_emotion_state",
        ),
    )


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    action: Mapped[str] = mapped_column(String(48), nullable=False)
    entity: Mapped[str] = mapped_column(String(48), nullable=False)
    entity_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    detail: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)

    user: Mapped[User | None] = relationship(back_populates="audit_logs")

    __table_args__ = (Index("ix_audit_entity_created", "entity", "created_at"),)


@event.listens_for(AuditLog, "before_update")
def _audit_before_update(mapper: Any, connection: Any, target: AuditLog) -> None:
    """AuditLog entries are immutable."""
    raise RuntimeError("AuditLog entries are immutable.")


@event.listens_for(AuditLog, "before_delete")
def _audit_before_delete(mapper: Any, connection: Any, target: AuditLog) -> None:
    """AuditLog entries are immutable."""
    raise RuntimeError("AuditLog entries are immutable.")


def generate_order_code() -> str:
    """Deterministic-unique order code for citizen cylinder orders."""
    return f"ELP-{uuid4().hex[:8].upper()}"


def category_for_variant(variant: str) -> str:
    mapping = {
        "LPG 3 kg (Melon)": "Penjualan LPG 3 kg (Melon)",
        "Bright Gas 5.5 kg": "Penjualan Bright Gas 5.5 kg",
        "Elpiji 12 kg": "Penjualan Elpiji 12 kg",
    }
    return mapping.get(variant, "Insentif & Margin Distribusi")
