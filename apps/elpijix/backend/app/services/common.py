"""Shared finance helpers: time windows, role scoping, audit, and budgets."""

from __future__ import annotations

from calendar import monthrange
from datetime import date, datetime, time, timedelta, timezone
from typing import Any, Iterable
from zoneinfo import ZoneInfo

from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

from ..config import settings
from ..models import (
    AuditLog,
    CategoryBudget,
    Transaction,
    User,
)

TZ = ZoneInfo(settings.timezone)


def local_now() -> datetime:
    return datetime.now(TZ)


def to_local(value: datetime) -> datetime:
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(TZ)


def month_key(value: date | datetime) -> str:
    return f"{value.year:04d}-{value.month:02d}"


def month_bounds(anchor: date | datetime) -> tuple[datetime, datetime]:
    year, month = anchor.year, anchor.month
    start = datetime(year, month, 1, tzinfo=TZ).astimezone(timezone.utc)
    if month == 12:
        end = datetime(year + 1, 1, 1, tzinfo=TZ).astimezone(timezone.utc)
    else:
        end = datetime(year, month + 1, 1, tzinfo=TZ).astimezone(timezone.utc)
    return start, end


def shift_month(anchor: date, delta: int) -> date:
    index = anchor.year * 12 + (anchor.month - 1) + delta
    year = index // 12
    month = index % 12 + 1
    day = min(anchor.day, monthrange(year, month)[1])
    return date(year, month, day)


def day_start(value: date) -> datetime:
    return datetime.combine(value, time.min, tzinfo=TZ).astimezone(timezone.utc)


def local_datetime(value: datetime) -> datetime:
    """Normalize an incoming wall-clock datetime to UTC for storage/querying."""
    if value.tzinfo is None:
        value = value.replace(tzinfo=TZ)
    return value.astimezone(timezone.utc)


def scoped_transactions(user: User) -> Select[tuple[Transaction]]:
    statement = select(Transaction)
    if user.role == "warga":
        statement = statement.where(Transaction.user_id == user.id)
    return statement


def can_manage(user: User) -> bool:
    return user.role in {"admin", "petugas"}


def log_action(
    db: Session,
    user: User | None,
    action: str,
    entity: str,
    entity_id: int | None = None,
    detail: dict[str, Any] | None = None,
) -> AuditLog:
    entry = AuditLog(
        user_id=user.id if user else None,
        action=action,
        entity=entity,
        entity_id=entity_id,
        detail=detail or {},
    )
    db.add(entry)
    db.flush()
    return entry


def infer_category(title: str, tx_type: str, variant: str) -> str:
    """Deterministic official-category fallback used before the ML classifier."""
    text = f" {title.lower()} "
    rules = [
        (("melon", "3kg", "3 kg", "subsidi"), "Penjualan LPG 3 kg (Melon)"),
        (("bright", "5.5", "5,5", "magenta"), "Penjualan Bright Gas 5.5 kg"),
        (("12kg", "12 kg", "elpiji 12"), "Penjualan Elpiji 12 kg"),
        (("deposit", "tukar tabung"), "Deposit & Tukar Tabung"),
        (("insentif", "margin", "bonus agen"), "Insentif & Margin Distribusi"),
        (("lo ", "sppbe", "penebusan"), "Penebusan LO Pertamina / SPPBE"),
        (("bbm", "truk", "armada", "solar", "bensin"), "Operasional Armada & BBM Truk"),
        (("upah", "bongkar", "muat", "kurir", "petugas"), "Bongkar Muat & Upah Petugas"),
        (("seal", "katup", "perawatan", "uji tabung", "kompresor"), "Perawatan Katup, Seal & Uji Tabung"),
        (("retribusi", "keamanan", "kebersihan"), "Retribusi & Keamanan Pangkalan"),
    ]
    for keywords, category in rules:
        if any(keyword in text for keyword in keywords):
            return category
    if tx_type == "expense":
        return "Operasional Armada & BBM Truk"
    if variant == "LPG 3 kg (Melon)":
        return "Penjualan LPG 3 kg (Melon)"
    if variant == "Bright Gas 5.5 kg":
        return "Penjualan Bright Gas 5.5 kg"
    if variant == "Elpiji 12 kg":
        return "Penjualan Elpiji 12 kg"
    return "Insentif & Margin Distribusi"


def budget_metrics(spent: float, limit: float) -> dict[str, Any]:
    percent = (spent / limit * 100.0) if limit > 0 else 0.0
    status = "safe"
    if percent >= 100:
        status = "exceeded"
    elif percent >= 80:
        status = "warning"
    return {
        "spent": round(spent, 2),
        "remaining": round(limit - spent, 2),
        "percent": round(percent, 1),
        "status": status,
    }


def enrich_budgets(db: Session, user: User, budgets: Iterable[CategoryBudget]) -> list[dict[str, Any]]:
    budget_list = list(budgets)
    if not budget_list:
        return []
    month = budget_list[0].month
    year, month_number = (int(part) for part in month.split("-"))
    start = datetime(year, month_number, 1, tzinfo=TZ).astimezone(timezone.utc)
    end = datetime(
        year + (month_number == 12), (month_number % 12) + 1, 1, tzinfo=TZ
    ).astimezone(timezone.utc)
    statement = (
        select(Transaction.category, func.coalesce(func.sum(Transaction.amount), 0.0))
        .where(
            Transaction.type == "expense",
            Transaction.transaction_date >= start,
            Transaction.transaction_date < end,
        )
        .group_by(Transaction.category)
    )
    if user.role == "warga":
        statement = statement.where(Transaction.user_id == user.id)
    spent_map = {category: float(total) for category, total in db.execute(statement).all()}
    enriched: list[dict[str, Any]] = []
    for budget in budget_list:
        metrics = budget_metrics(spent_map.get(budget.category, 0.0), budget.monthly_limit)
        budget.status = metrics["status"]
        enriched.append(
            {
                "id": budget.id,
                "user_id": budget.user_id,
                "category": budget.category,
                "monthly_limit": budget.monthly_limit,
                "month": budget.month,
                "created_at": budget.created_at,
                **metrics,
            }
        )
    return enriched


def quota_payload(db: Session, user: User) -> dict[str, Any]:
    if user.role != "warga":
        return {"applicable": False, "used": 0, "total": 0, "remaining": 0, "percent": 0.0}
    from ..models import CylinderOrder

    now = local_now()
    start, end = month_bounds(now)
    used = db.execute(
        select(func.coalesce(func.sum(CylinderOrder.quantity), 0)).where(
            CylinderOrder.warga_id == user.id,
            CylinderOrder.cylinder_variant == "LPG 3 kg (Melon)",
            CylinderOrder.status != "Dibatalkan",
            CylinderOrder.created_at >= start,
            CylinderOrder.created_at < end,
        )
    ).scalar_one()
    total = max(0, user.monthly_subsidy_quota)
    used_int = int(used or 0)
    return {
        "applicable": True,
        "used": used_int,
        "total": total,
        "remaining": max(0, total - used_int),
        "percent": round((used_int / total * 100.0) if total else 0.0, 1),
    }


def period_delta(current: float, previous: float) -> float:
    if previous == 0:
        return 100.0 if current > 0 else 0.0
    return round((current - previous) / abs(previous) * 100.0, 1)


def last_n_days(anchor: date, count: int) -> list[date]:
    return [anchor - timedelta(days=offset) for offset in range(count - 1, -1, -1)]
