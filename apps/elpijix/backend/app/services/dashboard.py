"""Role-aware unified bento dashboard telemetry."""

from __future__ import annotations

import logging
import math
from datetime import date, datetime, timedelta, timezone
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import joinedload

from ..models import CategoryBudget, CylinderOrder, CylinderStock, SavingsGoal, Transaction, User
from ..schemas import DashboardOverview, GoalOut, OrderOut, TransactionOut, UserOut
from ..security import CurrentUser, DbSession
from ..services.common import (
    day_start,
    enrich_budgets,
    last_n_days,
    local_now,
    month_bounds,
    month_key,
    period_delta,
    quota_payload,
    shift_month,
)
from ..services.orders import serialize_order
from ..services.serialization import serialize_goal, serialize_transaction
from ..services.v12_bridge import fetch_laravel_snapshot

logger = logging.getLogger("elpijix.dashboard")

MONTHS_ID = ("Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des")
DAYS_ID = ("Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min")
LPG_VARIANTS = ("LPG 3 kg (Melon)", "Bright Gas 5.5 kg", "Elpiji 12 kg")


def _scope(user: User):
    return [Transaction.user_id == user.id] if user.role == "warga" else []


def _sum_amount(
    db: DbSession,
    user: User,
    tx_type: str,
    start: datetime,
    end: datetime,
) -> float:
    conditions = [
        Transaction.type == tx_type,
        Transaction.transaction_date >= start,
        Transaction.transaction_date < end,
        *_scope(user),
    ]
    return float(db.execute(select(func.coalesce(func.sum(Transaction.amount), 0.0)).where(*conditions)).scalar_one())


def _sum_qty(db: DbSession, user: User, start: datetime, end: datetime) -> int:
    return int(
        db.execute(
            select(func.coalesce(func.sum(Transaction.cylinder_qty), 0)).where(
                Transaction.type == "income",
                Transaction.transaction_date >= start,
                Transaction.transaction_date < end,
                *_scope(user),
            )
        ).scalar_one()
    )


def _count_orders(db: DbSession, user: User, status: str | None = None) -> int:
    conditions = []
    if user.role == "warga":
        conditions.append(CylinderOrder.warga_id == user.id)
    if status:
        conditions.append(CylinderOrder.status == status)
    return int(db.execute(select(func.count(CylinderOrder.id)).where(*conditions)).scalar_one())


def _active_alerts(db: DbSession, user: User) -> list[dict[str, Any]]:
    conditions = [Transaction.is_anomaly.is_(True), Transaction.is_anomaly_reviewed.is_(False)]
    if user.role == "warga":
        conditions.append(Transaction.user_id == user.id)
    rows = db.execute(
        select(Transaction)
        .options(joinedload(Transaction.user))
        .where(*conditions)
        .order_by(Transaction.anomaly_score.desc(), Transaction.transaction_date.desc())
        .limit(8)
    ).scalars().all()
    items = []
    for row in rows:
        score = max(0.0, min(1.0, float(row.anomaly_score)))
        items.append(
            {
                "id": row.id,
                "title": row.title,
                "amount": row.amount,
                "type": row.type,
                "category": row.category,
                "cylinder_variant": row.cylinder_variant,
                "cylinder_qty": row.cylinder_qty,
                "transaction_date": row.transaction_date,
                "anomaly_score": round(score, 3),
                "anomaly_reason": row.anomaly_reason,
                "severity": "critical" if score >= 0.9 else "high" if score >= 0.75 else "medium",
                "is_reviewed": row.is_anomaly_reviewed,
                "user_name": row.user.full_name if row.user else None,
            }
        )
    return items


def _stock_summary(db: DbSession) -> list[dict[str, Any]]:
    rows = db.execute(select(CylinderStock)).scalars().all()
    output = []
    for variant in LPG_VARIANTS:
        matching = [row for row in rows if row.variant == variant]
        full = sum(row.full_cylinders for row in matching)
        empty = sum(row.empty_cylinders for row in matching)
        max_capacity = sum(row.max_capacity for row in matching)
        output.append(
            {
                "variant": variant,
                "full_cylinders": full,
                "empty_cylinders": empty,
                "max_capacity": max_capacity,
                "unit_price": matching[0].unit_price if matching else 0.0,
                "low_stock": full < max(12, max_capacity * 0.15),
                "pangkalan_count": len(matching),
            }
        )
    return output


def _goal_scope(user: User):
    if user.role == "admin":
        return []
    if user.role == "petugas":
        member_ids = select(User.id).where(User.role.in_(["admin", "petugas"])).scalar_subquery()
        return [SavingsGoal.user_id.in_(member_ids) | (SavingsGoal.user_id == user.id)]
    return [SavingsGoal.user_id == user.id]


def _budget_scope(user: User):
    if user.role == "admin":
        return []
    if user.role == "petugas":
        member_ids = select(User.id).where(User.role.in_(["admin", "petugas"])).scalar_subquery()
        return [CategoryBudget.user_id.in_(member_ids) | (CategoryBudget.user_id == user.id)]
    return [CategoryBudget.user_id == user.id]


def _weekly(db: DbSession, user: User, today: date) -> list[dict[str, Any]]:
    output = []
    for day in last_n_days(today, 7):
        start = day_start(day)
        end = day_start(day + timedelta(days=1))
        income = _sum_amount(db, user, "income", start, end)
        expense = _sum_amount(db, user, "expense", start, end)
        qty = _sum_qty(db, user, start, end)
        top = db.execute(
            select(Transaction.title)
            .where(
                Transaction.transaction_date >= start,
                Transaction.transaction_date < end,
                *_scope(user),
            )
            .order_by(Transaction.amount.desc())
            .limit(1)
        ).scalar_one_or_none()
        output.append(
            {
                "day": DAYS_ID[day.weekday()],
                "date": day.isoformat(),
                "label": DAYS_ID[day.weekday()],
                "income": round(income, 2),
                "expense": round(expense, 2),
                "net": round(income - expense, 2),
                "cylinders": qty,
                "top_item": top or "Belum ada transaksi",
            }
        )
    return output


def _cashflow(db: DbSession, user: User, today: date) -> list[dict[str, Any]]:
    output = []
    first_this_month = today.replace(day=1)
    for offset in range(6, -1, -1):
        anchor = shift_month(first_this_month, -offset)
        start, end = month_bounds(anchor)
        income = _sum_amount(db, user, "income", start, end)
        expense = _sum_amount(db, user, "expense", start, end)
        output.append(
            {
                "month": anchor.isoformat(),
                "name": f"{MONTHS_ID[anchor.month - 1]} {anchor.year}",
                "label": f"{MONTHS_ID[anchor.month - 1]} {anchor.year}",
                "income": round(income, 2),
                "expense": round(expense, 2),
                "net": round(income - expense, 2),
            }
        )
    return output


def _mix(db: DbSession, user: User, today: date) -> list[dict[str, Any]]:
    start = day_start(today - timedelta(days=89))
    end = day_start(today + timedelta(days=1))
    rows = db.execute(
        select(Transaction.cylinder_variant, func.coalesce(func.sum(Transaction.cylinder_qty), 0.0))
        .where(
            Transaction.type == "income",
            Transaction.transaction_date >= start,
            Transaction.transaction_date < end,
            Transaction.cylinder_variant.in_(LPG_VARIANTS),
            *_scope(user),
        )
        .group_by(Transaction.cylinder_variant)
    ).all()
    values = {name: float(value) for name, value in rows}
    return [
        {"name": variant, "value": round(values.get(variant, 0.0), 1), "variant": variant}
        for variant in LPG_VARIANTS
    ]


def _waveform(db: DbSession, user: User, today: date) -> list[float]:
    raw: list[float] = []
    for day in last_n_days(today, 24):
        start = day_start(day)
        end = day_start(day + timedelta(days=1))
        income = _sum_amount(db, user, "income", start, end)
        expense = _sum_amount(db, user, "expense", start, end)
        raw.append(income - expense)
    if not raw or max(raw) == min(raw):
        return [round(0.52 + 0.22 * math.sin(index * 0.7) + 0.08 * math.sin(index * 2.1), 4) for index in range(24)]
    low, high = min(raw), max(raw)
    span = high - low or 1.0
    return [round(0.12 + ((value - low) / span) * 0.78, 4) for value in raw]


def _vitals(
    db: DbSession,
    user: User,
    today: date,
    alerts: list[dict[str, Any]],
    stocks: list[dict[str, Any]],
) -> dict[str, Any]:
    start = day_start(today - timedelta(days=13))
    end = day_start(today + timedelta(days=1))
    period_days = 14
    expense_total = _sum_amount(db, user, "expense", start, end)
    income_total = _sum_amount(db, user, "income", start, end)
    daily_burn = expense_total / period_days
    qty_total = _sum_qty(db, user, start, end)
    qty_per_day = qty_total / period_days
    full_total = sum(item["full_cylinders"] for item in stocks)
    all_time_income = float(
        db.execute(
            select(func.coalesce(func.sum(Transaction.amount), 0.0)).where(
                Transaction.type == "income", *_scope(user)
            )
        ).scalar_one()
    )
    all_time_expense = float(
        db.execute(
            select(func.coalesce(func.sum(Transaction.amount), 0.0)).where(
                Transaction.type == "expense", *_scope(user)
            )
        ).scalar_one()
    )
    balance = all_time_income - all_time_expense
    net_ratio = (income_total - expense_total) / income_total if income_total else 0.0
    alert_penalty = min(18, len(alerts) * 3)
    stock_score = min(12, full_total / max(1, len(LPG_VARIANTS)) * 0.1)
    health_score = round(max(5, min(98, 72 + net_ratio * 25 - alert_penalty + stock_score)))
    return {
        "health_score": health_score,
        "daily_burn": round(daily_burn, 2),
        "stock_runway_days": round(min(999, full_total / qty_per_day if qty_per_day else 999), 1),
        "cash_runway_days": round(min(999, balance / daily_burn if daily_burn and balance > 0 else 0), 1),
        "waveform": _waveform(db, user, today),
        "alerts": alerts,
        "income_14d": round(income_total, 2),
        "expense_14d": round(expense_total, 2),
        "cash_balance": round(balance, 2),
        "active_orders": _count_orders(db, user, "Menunggu") + _count_orders(db, user, "Diproses") + _count_orders(db, user, "Diantar"),
    }


def _greeting(name: str) -> str:
    hour = local_now().hour
    if hour < 11:
        salutation = "Selamat pagi"
    elif hour < 15:
        salutation = "Selamat siang"
    elif hour < 18:
        salutation = "Selamat sore"
    else:
        salutation = "Selamat malam"
    first = name.strip().split()[0] if name.strip() else "Bapak/Ibu"
    return f"{salutation}, {first}."


SNAPSHOT_LIST_KEYS = (
    "weekly",
    "cashflow",
    "mix",
    "recent_transactions",
    "recent_orders",
    "alerts",
    "stock_summary",
)
SNAPSHOT_DICT_KEYS = ("hero", "vitals", "period")


def merge_dashboard_snapshot(base: DashboardOverview, snapshot: dict[str, Any]) -> DashboardOverview:
    """Timpa bagian operasional dasbor dengan snapshot MySQL dari Laravel."""
    updates: dict[str, Any] = {}
    for key in SNAPSHOT_LIST_KEYS:
        value = snapshot.get(key)
        if isinstance(value, list):
            updates[key] = value
    for key in SNAPSHOT_DICT_KEYS:
        value = snapshot.get(key)
        if isinstance(value, dict):
            updates[key] = {**(getattr(base, key) or {}), **value}
    if isinstance(snapshot.get("hero"), dict):
        updates["hero"] = {
            **(updates.get("hero") or base.hero),
            "remaining_quota": base.quota.get("remaining", 0),
        }
    snapshot_kpis = snapshot.get("kpis")
    if isinstance(snapshot_kpis, list) and snapshot_kpis:
        base_by_key = {str(item.get("key")): item for item in base.kpis}
        merged_kpis: list[dict[str, Any]] = []
        seen: set[str] = set()
        for item in snapshot_kpis:
            if not isinstance(item, dict):
                continue
            key = str(item.get("key") or "")
            if key == "quota" and "quota" in base_by_key:
                item = base_by_key["quota"]
            merged_kpis.append(item)
            seen.add(key)
        for item in base.kpis:
            if str(item.get("key")) not in seen:
                merged_kpis.append(item)
        updates["kpis"] = merged_kpis
    if not updates:
        return base
    data = base.model_dump()
    data.update(updates)
    data["generated_at"] = datetime.now(timezone.utc)
    try:
        return DashboardOverview.model_validate(data)
    except Exception as exc:
        logger.warning("Snapshot MySQL diabaikan karena tidak valid: %s", exc.__class__.__name__)
        return base


def build_dashboard(user: User, db: DbSession) -> DashboardOverview:
    now_local = local_now()
    today = now_local.date()
    current_start, current_end = month_bounds(now_local)
    prev_anchor = shift_month(today.replace(day=1), -1)
    prev_start, prev_end = month_bounds(prev_anchor)
    current_income = _sum_amount(db, user, "income", current_start, current_end)
    current_expense = _sum_amount(db, user, "expense", current_start, current_end)
    prev_income = _sum_amount(db, user, "income", prev_start, prev_end)
    prev_expense = _sum_amount(db, user, "expense", prev_start, prev_end)
    all_time_income = float(
        db.execute(
            select(func.coalesce(func.sum(Transaction.amount), 0.0)).where(
                Transaction.type == "income", *_scope(user)
            )
        ).scalar_one()
    )
    all_time_expense = float(
        db.execute(
            select(func.coalesce(func.sum(Transaction.amount), 0.0)).where(
                Transaction.type == "expense", *_scope(user)
            )
        ).scalar_one()
    )
    cash_balance = all_time_income - all_time_expense
    stocks = _stock_summary(db)
    total_full = sum(item["full_cylinders"] for item in stocks)
    alerts = _active_alerts(db, user)
    quota = quota_payload(db, user)
    recent_transactions = db.execute(
        select(Transaction)
        .options(joinedload(Transaction.user))
        .where(*_scope(user))
        .order_by(Transaction.transaction_date.desc())
        .limit(8)
    ).scalars().all()
    order_conditions = [CylinderOrder.warga_id == user.id] if user.role == "warga" else []
    recent_orders = db.execute(
        select(CylinderOrder)
        .options(joinedload(CylinderOrder.warga), joinedload(CylinderOrder.stock))
        .where(*order_conditions)
        .order_by(CylinderOrder.created_at.desc())
        .limit(8)
    ).scalars().unique().all()
    goals = db.execute(
        select(SavingsGoal).options(joinedload(SavingsGoal.user)).where(*_goal_scope(user)).order_by(SavingsGoal.created_at.desc()).limit(12)
    ).scalars().unique().all()
    budget_rows = db.execute(
        select(CategoryBudget).where(CategoryBudget.month == month_key(today), *_budget_scope(user)).order_by(CategoryBudget.category)
    ).scalars().all()
    budgets = enrich_budgets(db, user, budget_rows)
    weekly = _weekly(db, user, today)
    cashflow = _cashflow(db, user, today)
    mix = _mix(db, user, today)
    vitals = _vitals(db, user, today, alerts, stocks)

    if user.role == "warga":
        growth = period_delta(current_expense, prev_expense)
        hero_value = current_expense
        hero_label = "Total Belanja & Kuota Gas"
        hero_subtitle = f"Kuota tersisa {quota['remaining']} dari {quota['total']} tabung"
        hero_balance = current_expense
        kpis = [
            {
                "key": "spending",
                "label": "Total Belanja Bulan Ini",
                "value": round(current_expense, 2),
                "delta": growth,
                "format": "currency",
                "hint": "Pembelian LPG & operasional rumah tangga",
                "trend_inverse": True,
            },
            {
                "key": "orders",
                "label": "Pesanan Aktif",
                "value": _count_orders(db, user, "Menunggu") + _count_orders(db, user, "Diproses") + _count_orders(db, user, "Diantar"),
                "delta": 0.0,
                "format": "number",
                "hint": "Menunggu, diproses, dan dalam pengantaran",
            },
            {
                "key": "quota",
                "label": "Sisa Kuota Subsidi",
                "value": quota["remaining"],
                "delta": 0.0,
                "format": "number",
                "hint": f"{quota['used']} dari {quota['total']} tabung digunakan",
            },
            {
                "key": "orders_done",
                "label": "Pesanan Selesai Bulan Ini",
                "value": _count_orders(db, user, "Selesai"),
                "delta": 0.0,
                "format": "number",
                "hint": "Tabung isi sudah diantar & tabung kosong tukar",
            },
        ]
    else:
        growth = period_delta(current_income - current_expense, prev_income - prev_expense)
        hero_value = cash_balance
        hero_label = "Saldo Kas Agen / Pangkalan"
        hero_subtitle = f"Pemasukan {current_income:,.0f} · Pengeluaran {current_expense:,.0f}"
        hero_balance = cash_balance
        kpis = [
            {
                "key": "income",
                "label": "Total Pemasukan Penjualan",
                "value": round(current_income, 2),
                "delta": period_delta(current_income, prev_income),
                "format": "currency",
                "hint": "Penjualan 3 kg, Bright Gas, 12 kg, deposit, insentif",
            },
            {
                "key": "expense",
                "label": "Total Pengeluaran Operasional",
                "value": round(current_expense, 2),
                "delta": period_delta(current_expense, prev_expense),
                "format": "currency",
                "hint": "LO, armada, upah, perawatan, retribusi",
                "trend_inverse": True,
            },
            {
                "key": "stock",
                "label": "Stok Tabung Tersedia",
                "value": total_full,
                "delta": 0.0,
                "format": "number",
                "hint": "3 kg · Bright Gas 5.5 kg · Elpiji 12 kg",
                "breakdown": [f"3kg {stocks[0]['full_cylinders']}", f"5.5kg {stocks[1]['full_cylinders']}", f"12kg {stocks[2]['full_cylinders']}"],
            },
            {
                "key": "alerts",
                "label": "Peringatan Kritis & Anomali",
                "value": len(alerts),
                "delta": 0.0,
                "format": "number",
                "hint": "Indikasi penimbunan, nominal, volume, dan waktu di luar pola",
                "trend_inverse": True,
            },
        ]
    overview = DashboardOverview(
        generated_at=datetime.now(timezone.utc),
        role=user.role,
        user=UserOut.model_validate(user),
        greeting=_greeting(user.full_name),
        hero={
            "value": round(hero_value, 2),
            "balance": round(hero_balance, 2),
            "growth": growth,
            "label": hero_label,
            "subtitle": hero_subtitle,
            "cash_balance": round(cash_balance, 2),
            "current_income": round(current_income, 2),
            "current_expense": round(current_expense, 2),
            "monthly_spent": round(current_expense, 2),
            "remaining_quota": quota["remaining"],
        },
        kpis=kpis,
        weekly=weekly,
        cashflow=cashflow,
        mix=mix,
        vitals=vitals,
        goals=[GoalOut.model_validate(serialize_goal(goal)) for goal in goals],
        budgets=budgets,
        recent_transactions=[TransactionOut.model_validate(serialize_transaction(row)) for row in recent_transactions],
        recent_orders=[OrderOut.model_validate(serialize_order(row)) for row in recent_orders],
        alerts=alerts,
        stock_summary=stocks,
        quota=quota,
        period={
            "month": month_key(today),
            "start": current_start.isoformat(),
            "end": current_end.isoformat(),
        },
    )
    snapshot = fetch_laravel_snapshot(user.email, user.role)
    if snapshot:
        return merge_dashboard_snapshot(overview, snapshot)
    return overview
