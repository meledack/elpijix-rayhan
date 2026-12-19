from __future__ import annotations

import json
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, Query
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from ..constants import CATEGORY_COLORS, EXPENSE_CATEGORIES
from ..database import get_db
from ..deps import get_current_user
from ..models import AuditLog, CategoryBudget, SavingsGoal, Transaction, User, utcnow
from ..services.audit import log_audit
from ..services.common import budget_out, goal_out, month_bounds

router = APIRouter(prefix="/api/reports", tags=["reports"])

MONTHS_ID = [
    "Januari",
    "Februari",
    "Maret",
    "April",
    "Mei",
    "Juni",
    "Juli",
    "Agustus",
    "September",
    "Oktober",
    "November",
    "Desember",
]


def _bounds(year: int, month: int) -> tuple[datetime, datetime]:
    start = datetime(year, month, 1)
    end = datetime(year + 1, 1, 1) if month == 12 else datetime(year, month + 1, 1)
    return start, end


def _totals(db: Session, user_id: int, start: datetime, end: datetime) -> tuple[float, float]:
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
        ).where(
            Transaction.user_id == user_id,
            Transaction.transaction_date >= start,
            Transaction.transaction_date < end,
        )
    ).one()
    return float(row[0] or 0.0), float(row[1] or 0.0)


def _delta(current: float, previous: float) -> float:
    if previous == 0:
        return 100.0 if current > 0 else 0.0
    return round((current - previous) / abs(previous) * 100.0, 2)


@router.get("/monthly")
def monthly_report(
    year: int | None = Query(default=None, ge=2000, le=2100),
    month: int | None = Query(default=None, ge=1, le=12),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    today = utcnow()
    year = year or today.year
    month = month or today.month
    start, end = _bounds(year, month)
    prev_start = (
        datetime(year - 1, 12, 1) if month == 1 else datetime(year, month - 1, 1)
    )
    income, expense = _totals(db, user.id, start, end)
    prev_income, prev_expense = _totals(db, user.id, prev_start, start)

    rows = db.scalars(
        select(Transaction)
        .where(
            Transaction.user_id == user.id,
            Transaction.transaction_date >= start,
            Transaction.transaction_date < end,
        )
        .order_by(Transaction.transaction_date.asc())
    ).all()

    days_in_month = (end - start).days
    daily = []
    for index in range(days_in_month):
        day = start + timedelta(days=index)
        day_rows = [row for row in rows if row.transaction_date.date() == day.date()]
        daily.append(
            {
                "date": day.strftime("%Y-%m-%d"),
                "day": day.day,
                "income": round(sum(r.amount for r in day_rows if r.type == "income"), 2),
                "expense": round(sum(r.amount for r in day_rows if r.type == "expense"), 2),
                "count": len(day_rows),
            }
        )

    category_rows = db.execute(
        select(
            Transaction.category,
            func.coalesce(func.sum(Transaction.amount), 0.0),
            func.count(Transaction.id),
        )
        .where(
            Transaction.user_id == user.id,
            Transaction.type == "expense",
            Transaction.transaction_date >= start,
            Transaction.transaction_date < end,
        )
        .group_by(Transaction.category)
        .order_by(func.sum(Transaction.amount).desc())
    ).all()
    category_total = sum(float(row[1] or 0.0) for row in category_rows)
    categories = [
        {
            "category": row[0],
            "amount": round(float(row[1] or 0.0), 2),
            "count": int(row[2] or 0),
            "share": (
                round(float(row[1] or 0.0) / category_total * 100.0, 2)
                if category_total > 0
                else 0.0
            ),
            "color": CATEGORY_COLORS.get(row[0], "#64748B"),
        }
        for row in category_rows
    ]

    budgets = db.scalars(
        select(CategoryBudget).where(CategoryBudget.user_id == user.id)
    ).all()
    spent_map = {row[0]: float(row[1] or 0.0) for row in category_rows}
    budget_rows = [budget_out(budget, spent_map.get(budget.category, 0.0)) for budget in budgets]

    top_expenses = sorted(
        (row for row in rows if row.type == "expense"), key=lambda row: row.amount, reverse=True
    )[:10]

    log_audit(
        db,
        user.id,
        "REPORT_MONTHLY",
        "Report",
        detail={"year": year, "month": month, "transactions": len(rows)},
    )
    db.commit()

    return {
        "period": {
            "year": year,
            "month": month,
            "label": f"{MONTHS_ID[month - 1]} {year}",
            "start": start.isoformat(),
            "end": end.isoformat(),
            "days_in_month": days_in_month,
        },
        "summary": {
            "income": round(income, 2),
            "expense": round(expense, 2),
            "net": round(income - expense, 2),
            "savings_rate_pct": round((income - expense) / income * 100.0, 2) if income > 0 else 0.0,
            "transaction_count": len(rows),
            "income_delta": _delta(income, prev_income),
            "expense_delta": _delta(expense, prev_expense),
            "previous": {
                "income": round(prev_income, 2),
                "expense": round(prev_expense, 2),
                "net": round(prev_income - prev_expense, 2),
            },
        },
        "daily": daily,
        "categories": categories,
        "budgets": [item.model_dump() for item in budget_rows],
        "top_expenses": [
            {
                "id": row.id,
                "title": row.title,
                "amount": row.amount,
                "category": row.category,
                "transaction_date": row.transaction_date.isoformat(),
                "payment_method": row.payment_method,
            }
            for row in top_expenses
        ],
    }


@router.get("/trends")
def category_trends(
    months: int = Query(6, ge=1, le=12),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    today = utcnow()
    keys: list[tuple[int, int]] = []
    cursor_year, cursor_month = today.year, today.month
    for _ in range(months):
        keys.append((cursor_year, cursor_month))
        cursor_month -= 1
        if cursor_month == 0:
            cursor_month = 12
            cursor_year -= 1
    keys.reverse()

    labels: list[str] = []
    totals: list[dict[str, float]] = []
    by_category: dict[str, list[float]] = {category: [] for category in EXPENSE_CATEGORIES}

    for year, month in keys:
        start, end = _bounds(year, month)
        labels.append(f"{MONTHS_ID[month - 1][:3]} {str(year)[2:]}")
        income, expense = _totals(db, user.id, start, end)
        totals.append(
            {"income": round(income, 2), "expense": round(expense, 2), "net": round(income - expense, 2)}
        )
        rows = db.execute(
            select(Transaction.category, func.coalesce(func.sum(Transaction.amount), 0.0))
            .where(
                Transaction.user_id == user.id,
                Transaction.type == "expense",
                Transaction.transaction_date >= start,
                Transaction.transaction_date < end,
            )
            .group_by(Transaction.category)
        ).all()
        mapping = {row[0]: float(row[1] or 0.0) for row in rows}
        for category in EXPENSE_CATEGORIES:
            by_category[category].append(round(mapping.get(category, 0.0), 2))

    return {
        "months": months,
        "labels": labels,
        "totals": totals,
        "categories": [
            {
                "category": category,
                "color": CATEGORY_COLORS.get(category, "#64748B"),
                "series": by_category[category],
                "total": round(sum(by_category[category]), 2),
            }
            for category in EXPENSE_CATEGORIES
        ],
    }


@router.get("/heatmap")
def spending_heatmap(
    days: int = Query(120, ge=7, le=365),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    today = utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    end = today + timedelta(days=1)
    start = end - timedelta(days=days)
    rows = db.execute(
        select(
            func.date(Transaction.transaction_date),
            func.coalesce(func.sum(Transaction.amount), 0.0),
            func.count(Transaction.id),
        )
        .where(
            Transaction.user_id == user.id,
            Transaction.type == "expense",
            Transaction.transaction_date >= start,
            Transaction.transaction_date < end,
        )
        .group_by(func.date(Transaction.transaction_date))
        .order_by(func.date(Transaction.transaction_date))
    ).all()
    values = {str(row[0]): float(row[1] or 0.0) for row in rows}
    counts = {str(row[0]): int(row[2] or 0) for row in rows}
    peak = max(values.values(), default=0.0)
    cells = []
    cursor = start
    while cursor < end:
        key = cursor.strftime("%Y-%m-%d")
        amount = values.get(key, 0.0)
        ratio = amount / peak if peak > 0 else 0.0
        level = 0
        if ratio > 0.75:
            level = 4
        elif ratio > 0.5:
            level = 3
        elif ratio > 0.25:
            level = 2
        elif amount > 0:
            level = 1
        cells.append(
            {
                "date": key,
                "amount": round(amount, 2),
                "count": counts.get(key, 0),
                "level": level,
                "weekday": cursor.weekday(),
            }
        )
        cursor += timedelta(days=1)
    return {"days": days, "peak": round(peak, 2), "cells": cells}


@router.get("/statement")
def json_statement(
    start_date: datetime | None = None,
    end_date: datetime | None = None,
    tx_type: str | None = Query(default=None, alias="type"),
    category: str | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    end = end_date or (utcnow() + timedelta(seconds=1))
    start = start_date or (end - timedelta(days=30))
    filters = [
        Transaction.user_id == user.id,
        Transaction.transaction_date >= start,
        Transaction.transaction_date < end,
    ]
    if tx_type in ("income", "expense"):
        filters.append(Transaction.type == tx_type)
    if category:
        filters.append(Transaction.category == category)
    rows = db.scalars(
        select(Transaction)
        .where(*filters)
        .order_by(Transaction.transaction_date.asc(), Transaction.id.asc())
    ).all()
    income = sum(row.amount for row in rows if row.type == "income")
    expense = sum(row.amount for row in rows if row.type == "expense")
    log_audit(
        db,
        user.id,
        "REPORT_STATEMENT_JSON",
        "Report",
        detail={
            "start": start.isoformat(),
            "end": end.isoformat(),
            "type": tx_type,
            "category": category,
            "count": len(rows),
        },
    )
    db.commit()
    return {
        "app": "E-LPG Rayhan AI",
        "generated_at": utcnow().isoformat(),
        "period": {"start": start.isoformat(), "end": end.isoformat()},
        "summary": {
            "income": round(income, 2),
            "expense": round(expense, 2),
            "net": round(income - expense, 2),
            "transaction_count": len(rows),
        },
        "transactions": [
            {
                "id": row.id,
                "title": row.title,
                "amount": row.amount,
                "type": row.type,
                "category": row.category,
                "payment_method": row.payment_method,
                "transaction_date": row.transaction_date.isoformat(),
                "source": row.source,
                "notes": row.notes,
                "tags": row.tags,
                "is_anomaly": row.is_anomaly,
                "anomaly_score": row.anomaly_score,
            }
            for row in rows
        ],
    }


@router.get("/audit")
def audit_trail(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    action: str | None = None,
    entity_type: str | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    filters = [AuditLog.user_id == user.id]
    if action:
        filters.append(AuditLog.action == action)
    if entity_type:
        filters.append(AuditLog.entity_type == entity_type)
    total = int(
        db.scalar(select(func.count(AuditLog.id)).where(*filters)) or 0
    )
    rows = db.scalars(
        select(AuditLog)
        .where(*filters)
        .order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()

    def parse_detail(value: str | None):
        if not value:
            return None
        try:
            return json.loads(value)
        except json.JSONDecodeError:
            return value

    actions = db.execute(
        select(AuditLog.action, func.count(AuditLog.id))
        .where(AuditLog.user_id == user.id)
        .group_by(AuditLog.action)
        .order_by(func.count(AuditLog.id).desc())
    ).all()

    return {
        "items": [
            {
                "id": row.id,
                "action": row.action,
                "entity_type": row.entity_type,
                "entity_id": row.entity_id,
                "detail": parse_detail(row.detail),
                "created_at": row.created_at.isoformat(),
            }
            for row in rows
        ],
        "total": total,
        "page": page,
        "page_size": page_size,
        "pages": (total + page_size - 1) // page_size if total else 0,
        "action_counts": [{"action": row[0], "count": int(row[1])} for row in actions],
    }
