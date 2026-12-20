"""Zero the ELPIJI-X ledger, orders, stock counts, quotas, and goal balances.

Usage (from apps/elpijix/backend):
    .\\.venv\\Scripts\\python.exe scripts\\reset_data.py

Keeps the three user accounts (admin/petugas/warga), login passwords, stock
master rows (pangkalan, variants, prices), budgets, and recurring schedules.
Stop the backend first, run this script, then start the backend again.
"""

from __future__ import annotations

import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from sqlalchemy import func, select  # noqa: E402

from app.database import SessionLocal, init_db  # noqa: E402
from app.models import CylinderOrder, CylinderStock, SavingsGoal, Transaction, User  # noqa: E402
from app.services.reset import reset_ledger_data  # noqa: E402


def main() -> None:
    init_db()
    with SessionLocal() as db:
        summary = reset_ledger_data(db)
        tx_count = db.execute(select(func.count(Transaction.id))).scalar_one()
        income_total = db.execute(
            select(func.coalesce(func.sum(Transaction.amount), 0.0)).where(Transaction.type == "income")
        ).scalar_one()
        expense_total = db.execute(
            select(func.coalesce(func.sum(Transaction.amount), 0.0)).where(Transaction.type == "expense")
        ).scalar_one()
        qty_total = db.execute(
            select(func.coalesce(func.sum(Transaction.cylinder_qty), 0))
        ).scalar_one()
        order_count = db.execute(select(func.count(CylinderOrder.id))).scalar_one()
        stock_full = db.execute(select(func.coalesce(func.sum(CylinderStock.full_cylinders), 0))).scalar_one()
        stock_empty = db.execute(select(func.coalesce(func.sum(CylinderStock.empty_cylinders), 0))).scalar_one()
        quota_used = db.execute(select(func.coalesce(func.sum(User.used_subsidy_quota), 0))).scalar_one()
        goal_balance = db.execute(select(func.coalesce(func.sum(SavingsGoal.current_amount), 0.0))).scalar_one()
        user_count = db.execute(select(func.count(User.id))).scalar_one()

    print(f"Deleted transactions: {summary['deleted_transactions']}")
    print(f"Deleted orders: {summary['deleted_orders']}")
    print(f"Stocks zeroed: {summary['stocks_zeroed']} | Goal balances zeroed: {summary['goals_zeroed']} | Quotas zeroed: {summary['user_quotas_zeroed']}")
    print(
        "After reset: "
        f"transactions={tx_count}, income={income_total:.0f}, expense={expense_total:.0f}, "
        f"cylinder_qty={qty_total}, orders={order_count}, "
        f"stock_full={stock_full}, stock_empty={stock_empty}, "
        f"used_quota={quota_used}, goal_balance={goal_balance:.0f}, users={user_count}"
    )


if __name__ == "__main__":
    main()
