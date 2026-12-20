"""Reset recorded ledger & purchase activity to zero without touching users.

Used when the operator wants to start recording real transactions from a clean
slate. Users, login credentials, categories, prices, stock master rows
(pangkalan/variant/capacity), budgets, and recurring schedules are preserved.
"""

from __future__ import annotations

from sqlalchemy import delete, update
from sqlalchemy.orm import Session

from ..models import CylinderOrder, CylinderStock, OrderTrackingPoint, SavingsGoal, Transaction, User
from .ml_engine import invalidate_bundle


def reset_ledger_data(db: Session) -> dict[str, int]:
    """Delete all ledger rows & orders and zero quantity/balance derived fields."""
    deleted_transactions = db.execute(delete(Transaction)).rowcount or 0
    db.execute(delete(OrderTrackingPoint))
    deleted_orders = db.execute(delete(CylinderOrder)).rowcount or 0
    stocks_reset = (
        db.execute(
            update(CylinderStock).values(
                full_cylinders=0,
                empty_cylinders=0,
                fill_percent=0.0,
            )
        ).rowcount
        or 0
    )
    quotas_reset = (
        db.execute(
            update(User)
            .where(User.used_subsidy_quota != 0)
            .values(used_subsidy_quota=0)
        ).rowcount
        or 0
    )
    goals_reset = (
        db.execute(
            update(SavingsGoal)
            .where(SavingsGoal.current_amount != 0)
            .values(current_amount=0.0)
        ).rowcount
        or 0
    )
    db.commit()
    invalidate_bundle()
    return {
        "deleted_transactions": int(deleted_transactions),
        "deleted_orders": int(deleted_orders),
        "stocks_zeroed": int(stocks_reset),
        "user_quotas_zeroed": int(quotas_reset),
        "goals_zeroed": int(goals_reset),
    }
