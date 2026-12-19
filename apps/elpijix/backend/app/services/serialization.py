"""Reusable ORM → API serializers."""

from __future__ import annotations

from typing import Any

from ..models import CylinderOrder, SavingsGoal, Transaction, User


def serialize_transaction(row: Transaction, user_name: str | None = None) -> dict[str, Any]:
    if user_name is None and getattr(row, "user", None) is not None:
        user_name = row.user.full_name
    return {
        "id": row.id,
        "user_id": row.user_id,
        "user_name": user_name,
        "title": row.title,
        "amount": row.amount,
        "type": row.type,
        "category": row.category,
        "cylinder_variant": row.cylinder_variant,
        "cylinder_qty": row.cylinder_qty,
        "payment_method": row.payment_method,
        "counterparty_name": row.counterparty_name,
        "notes": row.notes,
        "tags": row.tags or [],
        "is_anomaly": row.is_anomaly,
        "is_anomaly_reviewed": row.is_anomaly_reviewed,
        "anomaly_score": row.anomaly_score,
        "anomaly_reason": row.anomaly_reason,
        "ml_confidence": row.ml_confidence,
        "source": row.source,
        "transaction_date": row.transaction_date,
        "created_at": row.created_at,
        "order_id": row.order_id,
    }


def serialize_goal(goal: SavingsGoal, user_name: str | None = None) -> dict[str, Any]:
    if user_name is None and getattr(goal, "user", None) is not None:
        user_name = goal.user.full_name
    return {
        "id": goal.id,
        "user_id": goal.user_id,
        "user_name": user_name,
        "name": goal.name,
        "target_amount": goal.target_amount,
        "current_amount": goal.current_amount,
        "deadline": goal.deadline,
        "created_at": goal.created_at,
    }


def serialize_order(order: CylinderOrder) -> dict[str, Any]:
    from .orders import serialize_order as _serialize

    return _serialize(order)
