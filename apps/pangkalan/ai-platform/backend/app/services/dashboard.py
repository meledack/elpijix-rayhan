from __future__ import annotations

import json
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from ..constants import CATEGORY_COLORS, EXPENSE_CATEGORIES
from ..models import (
    AuditLog,
    CategoryBudget,
    SavingsGoal,
    Transaction,
    User,
    utcnow,
)
from ..schemas import BudgetOut
from ..services.common import budget_out, goal_out, month_bounds
from ..services.ml_engine import MLDataError, ml_engine
from ..services.recurring_service import process_due_rules

MONTHS_ID = {
    1: "Jan",
    2: "Feb",
    3: "Mar",
    4: "Apr",
    5: "Mei",
    6: "Jun",
    7: "Jul",
    8: "Agu",
    9: "Sep",
    10: "Okt",
    11: "Nov",
    12: "Des",
}


def _sum(db: Session, user_id: int, start: datetime, end: datetime, tx_type: str) -> float:
    value = db.scalar(
        select(func.coalesce(func.sum(Transaction.amount), 0.0)).where(
            Transaction.user_id == user_id,
            Transaction.type == tx_type,
            Transaction.transaction_date >= start,
            Transaction.transaction_date < end,
        )
    )
    return float(value or 0.0)


def _delta(current: float, previous: float) -> float:
    if previous == 0:
        return 100.0 if current > 0 else 0.0
    return round((current - previous) / abs(previous) * 100.0, 2)


def _waveform(db: Session, user_id: int) -> list[float]:
    end = utcnow() + timedelta(days=1)
    start = end - timedelta(days=24)
    rows = db.execute(
        select(func.date(Transaction.transaction_date), func.sum(Transaction.amount))
        .where(
            Transaction.user_id == user_id,
            Transaction.type == "expense",
            Transaction.transaction_date >= start,
            Transaction.transaction_date < end,
        )
        .group_by(func.date(Transaction.transaction_date))
        .order_by(func.date(Transaction.transaction_date))
    ).all()
    values = [float(row[1] or 0.0) for row in rows]
    if not values:
        return [0.5] * 24
    while len(values) < 24:
        values.insert(0, 0.0)
    values = values[-24:]
    low, high = min(values), max(values)
    if high - low < 1:
        return [0.5] * 24
    normalized = [(value - low) / (high - low) for value in values]
    smoothed: list[float] = []
    for index, value in enumerate(normalized):
        window = normalized[max(0, index - 1) : index + 2]
        smoothed.append(round(sum(window) / len(window), 4))
    return smoothed


def _persona_safe(db: Session, user: User) -> dict[str, Any] | None:
    try:
        return ml_engine.get_insights(db, user)["persona"]
    except (MLDataError, Exception):
        return None


def build_dashboard(
    db: Session, user: User, period_days: int = 30, auto_process: bool = True
) -> dict[str, Any]:
    recurring_result = (
        process_due_rules(db, user.id)
        if auto_process
        else {"processed": 0, "created_transaction_ids": [], "message": "Dilewati."}
    )

    now = utcnow()
    all_time_balance = float(
        db.scalar(
            select(
                func.coalesce(
                    func.sum(
                        case(
                            (Transaction.type == "income", Transaction.amount),
                            else_=-Transaction.amount,
                        )
                    ),
                    0.0,
                )
            ).where(Transaction.user_id == user.id)
        )
        or 0.0
    )

    if period_days <= 0:
        first_date = db.scalar(
            select(func.min(Transaction.transaction_date)).where(
                Transaction.user_id == user.id
            )
        )
        start = first_date or (now - timedelta(days=30))
        previous_start = start - (now - start)
    else:
        start = now - timedelta(days=period_days)
        previous_start = start - timedelta(days=period_days)

    income = _sum(db, user.id, start, now + timedelta(seconds=1), "income")
    expense = _sum(db, user.id, start, now + timedelta(seconds=1), "expense")
    prev_income = _sum(db, user.id, previous_start, start, "income")
    prev_expense = _sum(db, user.id, previous_start, start, "expense")

    month_start, month_end = month_bounds(now)
    month_income = _sum(db, user.id, month_start, month_end, "income")
    month_expense = _sum(db, user.id, month_start, month_end, "expense")
    prev_month_start = (
        datetime(month_start.year - 1, 12, 1)
        if month_start.month == 1
        else datetime(month_start.year, month_start.month - 1, 1)
    )
    prev_month_income = _sum(db, user.id, prev_month_start, month_start, "income")
    prev_month_expense = _sum(db, user.id, prev_month_start, month_start, "expense")

    # Budget health for the active month.
    budgets = db.scalars(
        select(CategoryBudget)
        .where(CategoryBudget.user_id == user.id)
        .order_by(CategoryBudget.category.asc())
    ).all()
    spent_rows = db.execute(
        select(Transaction.category, func.coalesce(func.sum(Transaction.amount), 0.0))
        .where(
            Transaction.user_id == user.id,
            Transaction.type == "expense",
            Transaction.transaction_date >= month_start,
            Transaction.transaction_date < month_end,
        )
        .group_by(Transaction.category)
    ).all()
    spent_by_category = {row[0]: float(row[1] or 0.0) for row in spent_rows}
    budget_payload: list[BudgetOut] = [
        budget_out(budget, spent_by_category.get(budget.category, 0.0)) for budget in budgets
    ]
    exceeded_budgets = [budget for budget in budget_payload if budget.status_level == "exceeded"]

    unreviewed = int(
        db.scalar(
            select(func.count(Transaction.id)).where(
                Transaction.user_id == user.id,
                Transaction.type == "expense",
                Transaction.is_anomaly.is_(True),
                Transaction.is_reviewed.is_(False),
            )
        )
        or 0
    )
    current_alerts = int(
        db.scalar(
            select(func.count(Transaction.id)).where(
                Transaction.user_id == user.id,
                Transaction.type == "expense",
                Transaction.is_anomaly.is_(True),
                Transaction.transaction_date >= start,
            )
        )
        or 0
    )
    previous_alerts = int(
        db.scalar(
            select(func.count(Transaction.id)).where(
                Transaction.user_id == user.id,
                Transaction.type == "expense",
                Transaction.is_anomaly.is_(True),
                Transaction.transaction_date >= previous_start,
                Transaction.transaction_date < start,
            )
        )
        or 0
    )

    # 7-day Mon-Sun bar chart for the current week.
    today = now.date()
    monday = today - timedelta(days=today.weekday())
    week_end = monday + timedelta(days=7)
    week_rows = db.scalars(
        select(Transaction)
        .where(
            Transaction.user_id == user.id,
            Transaction.type == "expense",
            Transaction.transaction_date >= datetime.combine(monday, datetime.min.time()),
            Transaction.transaction_date < datetime.combine(week_end, datetime.min.time()),
        )
        .order_by(Transaction.transaction_date.asc())
    ).all()
    day_labels = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"]
    week_series = []
    for index in range(7):
        day = monday + timedelta(days=index)
        items = [row for row in week_rows if row.transaction_date.date() == day]
        total = sum(float(row.amount) for row in items)
        top = max(items, key=lambda row: row.amount, default=None)
        week_series.append(
            {
                "date": day.isoformat(),
                "label": day_labels[index],
                "total": round(total, 2),
                "count": len(items),
                "top_title": top.title if top else None,
                "top_amount": round(float(top.amount), 2) if top else 0.0,
                "is_today": day == today,
            }
        )
    highest_day = max(week_series, key=lambda row: row["total"], default=week_series[0])

    # 7-month dual-series cashflow.
    month_keys: list[tuple[int, int]] = []
    cursor_year, cursor_month = now.year, now.month
    for _ in range(7):
        month_keys.append((cursor_year, cursor_month))
        cursor_month -= 1
        if cursor_month == 0:
            cursor_month = 12
            cursor_year -= 1
    month_keys.reverse()

    monthly_series = []
    for year, month in month_keys:
        start_month = datetime(year, month, 1)
        end_month = datetime(year + 1, 1, 1) if month == 12 else datetime(year, month + 1, 1)
        month_income_value = _sum(db, user.id, start_month, end_month, "income")
        month_expense_value = _sum(db, user.id, start_month, end_month, "expense")
        monthly_series.append(
            {
                "key": f"{year}-{month:02d}",
                "label": f"{MONTHS_ID[month]} {str(year)[2:]}",
                "income": round(month_income_value, 2),
                "expense": round(month_expense_value, 2),
                "net_savings": round(month_income_value - month_expense_value, 2),
            }
        )

    # Category donut for the active month.
    category_rows = db.execute(
        select(
            Transaction.category,
            func.coalesce(func.sum(Transaction.amount), 0.0),
            func.count(Transaction.id),
        )
        .where(
            Transaction.user_id == user.id,
            Transaction.type == "expense",
            Transaction.transaction_date >= month_start,
            Transaction.transaction_date < month_end,
        )
        .group_by(Transaction.category)
        .order_by(func.sum(Transaction.amount).desc())
    ).all()
    total_month_expense = sum(float(row[1] or 0.0) for row in category_rows)
    categories = [
        {
            "category": row[0],
            "amount": round(float(row[1] or 0.0), 2),
            "count": int(row[2] or 0),
            "share": (
                round(float(row[1] or 0.0) / total_month_expense * 100.0, 2)
                if total_month_expense > 0
                else 0.0
            ),
            "color": CATEGORY_COLORS.get(row[0], "#64748B"),
        }
        for row in category_rows
    ]

    goals = db.scalars(
        select(SavingsGoal)
        .where(SavingsGoal.user_id == user.id)
        .order_by(SavingsGoal.is_completed.asc(), SavingsGoal.target_amount.desc())
    ).all()

    recent = db.scalars(
        select(Transaction)
        .where(Transaction.user_id == user.id)
        .order_by(Transaction.transaction_date.desc(), Transaction.id.desc())
        .limit(8)
    ).all()

    audits = db.scalars(
        select(AuditLog)
        .where(AuditLog.user_id == user.id)
        .order_by(AuditLog.created_at.desc())
        .limit(8)
    ).all()

    anomalies = db.scalars(
        select(Transaction)
        .where(
            Transaction.user_id == user.id,
            Transaction.type == "expense",
            Transaction.is_anomaly.is_(True),
            Transaction.is_reviewed.is_(False),
        )
        .order_by(Transaction.anomaly_score.desc(), Transaction.transaction_date.desc())
        .limit(20)
    ).all()

    avg_monthly_expense = prev_month_expense or month_expense or (expense / max(period_days, 1) * 30)
    liquidity_ratio = round(all_time_balance / avg_monthly_expense, 3) if avg_monthly_expense > 0 else 0.0
    daily_burn = round(expense / max(period_days, 1), 2) if period_days > 0 else round(
        month_expense / max(now.day, 1), 2
    )
    runway_days = (
        round(max(0.0, all_time_balance) / daily_burn, 1) if daily_burn > 0 else None
    )
    period_net = income - expense
    savings_rate = round(period_net / income * 100.0, 2) if income > 0 else 0.0
    anomaly_penalty = len(anomalies) * 1.2
    budget_penalty = len(exceeded_budgets) * 6.0
    health_score = int(
        max(
            0,
            min(
                100,
                52
                + max(-20, min(30, savings_rate * 0.65))
                + min(18, max(0.0, (runway_days or 0) / 15))
                - anomaly_penalty
                - budget_penalty,
            ),
        )
    )

    persona = _persona_safe(db, user)

    return {
        "generated_at": now.isoformat(),
        "period_days": period_days,
        "user": {
            "id": user.id,
            "name": user.name,
            "email": user.email,
            "currency": user.currency,
            "preferred_nav_style": user.preferred_nav_style,
            "monthly_income_target": user.monthly_income_target,
            "monthly_expense_limit": user.monthly_expense_limit,
        },
        "kpis": {
            "total_balance": round(all_time_balance, 2),
            "total_balance_delta": _delta(month_income, prev_month_income),
            "income": round(income, 2),
            "income_delta": _delta(income, prev_income),
            "expense": round(expense, 2),
            "expense_delta": _delta(expense, prev_expense),
            "critical_alerts": unreviewed + len(exceeded_budgets),
            "critical_alerts_delta": _delta(float(current_alerts), float(previous_alerts)),
            "period_net": round(period_net, 2),
            "month_income": round(month_income, 2),
            "month_expense": round(month_expense, 2),
            "month_net": round(month_income - month_expense, 2),
        },
        "week": {
            "start": monday.isoformat(),
            "end": week_end.isoformat(),
            "total": round(sum(row["total"] for row in week_series), 2),
            "days": week_series,
            "highlight_day": highest_day["date"] if highest_day else None,
        },
        "monthly_cashflow": monthly_series,
        "categories": categories,
        "monthly_expense_total": round(total_month_expense, 2),
        "vitals": {
            "liquidity_ratio": liquidity_ratio,
            "monthly_expense_average": round(avg_monthly_expense, 2),
            "daily_burn_rate": daily_burn,
            "runway_days": runway_days,
            "savings_rate_pct": savings_rate,
            "financial_health_score": health_score,
            "waveform": _waveform(db, user.id),
            "status": (
                "critical"
                if health_score < 45
                else "warning"
                if health_score < 70
                else "healthy"
            ),
        },
        "budgets": [budget.model_dump() for budget in budget_payload],
        "budget_alerts": [
            {
                "id": budget.id,
                "category": budget.category,
                "usage_percentage": budget.usage_percentage,
                "remaining_amount": budget.remaining_amount,
            }
            for budget in budget_payload
            if budget.status_level in ("warning", "exceeded")
        ],
        "savings_goals": [goal_out(goal).model_dump() for goal in goals],
        "recent_transactions": [
            {
                "id": row.id,
                "title": row.title,
                "amount": row.amount,
                "type": row.type,
                "category": row.category,
                "payment_method": row.payment_method,
                "transaction_date": row.transaction_date.isoformat(),
                "source": row.source,
                "is_anomaly": row.is_anomaly,
                "anomaly_score": row.anomaly_score,
            }
            for row in recent
        ],
        "anomalies": [
            {
                "id": row.id,
                "title": row.title,
                "amount": row.amount,
                "category": row.category,
                "transaction_date": row.transaction_date.isoformat(),
                "anomaly_score": row.anomaly_score,
                "anomaly_reason": row.anomaly_reason,
            }
            for row in anomalies
        ],
        "audit_trail": [
            {
                "id": row.id,
                "action": row.action,
                "entity_type": row.entity_type,
                "entity_id": row.entity_id,
                "detail": _safe_json(row.detail),
                "created_at": row.created_at.isoformat(),
            }
            for row in audits
        ],
        "persona": persona,
        "recurring": recurring_result,
        "limits": {
            "monthly_income_target": user.monthly_income_target,
            "monthly_expense_limit": user.monthly_expense_limit,
            "income_vs_target_pct": (
                round(month_income / user.monthly_income_target * 100.0, 2)
                if user.monthly_income_target > 0
                else 0.0
            ),
            "expense_vs_limit_pct": (
                round(month_expense / user.monthly_expense_limit * 100.0, 2)
                if user.monthly_expense_limit > 0
                else 0.0
            ),
        },
        "expense_categories": EXPENSE_CATEGORIES,
    }


def _safe_json(value: str | None) -> Any:
    if not value:
        return None
    try:
        return json.loads(value)
    except json.JSONDecodeError:
        return value
