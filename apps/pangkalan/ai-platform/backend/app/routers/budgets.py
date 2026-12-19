from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import CategoryBudget, Transaction, User, utcnow
from ..schemas import BudgetCreate, BudgetOut, BudgetUpdate
from ..services.audit import log_audit
from ..services.common import budget_out, month_bounds

router = APIRouter(prefix="/api/budgets", tags=["budgets"])


def _spent_map(db: Session, user_id: int) -> dict[str, float]:
    start, end = month_bounds(utcnow())
    rows = db.execute(
        select(Transaction.category, func.coalesce(func.sum(Transaction.amount), 0.0))
        .where(
            Transaction.user_id == user_id,
            Transaction.type == "expense",
            Transaction.transaction_date >= start,
            Transaction.transaction_date < end,
        )
        .group_by(Transaction.category)
    ).all()
    return {row[0]: float(row[1] or 0.0) for row in rows}


@router.get("", response_model=list[BudgetOut])
def list_budgets(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[BudgetOut]:
    spent = _spent_map(db, user.id)
    budgets = db.scalars(
        select(CategoryBudget)
        .where(CategoryBudget.user_id == user.id)
        .order_by(CategoryBudget.category.asc())
    ).all()
    return [budget_out(budget, spent.get(budget.category, 0.0)) for budget in budgets]


@router.post("", response_model=BudgetOut, status_code=status.HTTP_201_CREATED)
def create_budget(
    payload: BudgetCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BudgetOut:
    category = payload.category.strip()
    existing = db.scalar(
        select(CategoryBudget).where(
            CategoryBudget.user_id == user.id, CategoryBudget.category == category
        )
    )
    if existing:
        raise HTTPException(status_code=409, detail="Budget kategori ini sudah ada.")
    budget = CategoryBudget(
        user_id=user.id,
        category=category,
        monthly_limit=payload.monthly_limit,
        alert_threshold_pct=payload.alert_threshold_pct,
    )
    db.add(budget)
    db.flush()
    log_audit(
        db,
        user.id,
        "CREATE_BUDGET",
        "CategoryBudget",
        budget.id,
        {"category": category, "monthly_limit": payload.monthly_limit},
    )
    db.commit()
    db.refresh(budget)
    spent = _spent_map(db, user.id)
    return budget_out(budget, spent.get(category, 0.0))


@router.put("/{budget_id}", response_model=BudgetOut)
@router.patch("/{budget_id}", response_model=BudgetOut)
def update_budget(
    budget_id: int,
    payload: BudgetUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BudgetOut:
    budget = db.scalar(
        select(CategoryBudget).where(
            CategoryBudget.id == budget_id, CategoryBudget.user_id == user.id
        )
    )
    if budget is None:
        raise HTTPException(status_code=404, detail="Budget tidak ditemukan.")
    before = {
        "monthly_limit": budget.monthly_limit,
        "alert_threshold_pct": budget.alert_threshold_pct,
    }
    if payload.monthly_limit is not None:
        budget.monthly_limit = payload.monthly_limit
    if payload.alert_threshold_pct is not None:
        budget.alert_threshold_pct = payload.alert_threshold_pct
    log_audit(
        db,
        user.id,
        "UPDATE_BUDGET",
        "CategoryBudget",
        budget.id,
        {
            "before": before,
            "after": {
                "monthly_limit": budget.monthly_limit,
                "alert_threshold_pct": budget.alert_threshold_pct,
            },
        },
    )
    db.commit()
    db.refresh(budget)
    spent = _spent_map(db, user.id)
    return budget_out(budget, spent.get(budget.category, 0.0))


@router.delete("/{budget_id}")
def delete_budget(
    budget_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    budget = db.scalar(
        select(CategoryBudget).where(
            CategoryBudget.id == budget_id, CategoryBudget.user_id == user.id
        )
    )
    if budget is None:
        raise HTTPException(status_code=404, detail="Budget tidak ditemukan.")
    log_audit(
        db,
        user.id,
        "DELETE_BUDGET",
        "CategoryBudget",
        budget.id,
        {"category": budget.category, "monthly_limit": budget.monthly_limit},
    )
    db.delete(budget)
    db.commit()
    return {"deleted": 1, "id": budget_id}
