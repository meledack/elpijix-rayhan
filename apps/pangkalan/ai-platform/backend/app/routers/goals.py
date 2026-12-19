from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import SavingsGoal, User
from ..schemas import (
    SavingsGoalCreate,
    SavingsGoalOut,
    SavingsGoalUpdate,
    SavingsMutation,
)
from ..services.audit import log_audit
from ..services.common import goal_out

router = APIRouter(prefix="/api/goals", tags=["savings-goals"])


def _get_goal(db: Session, user_id: int, goal_id: int) -> SavingsGoal:
    goal = db.scalar(
        select(SavingsGoal).where(
            SavingsGoal.id == goal_id, SavingsGoal.user_id == user_id
        )
    )
    if goal is None:
        raise HTTPException(status_code=404, detail="Target tabungan tidak ditemukan.")
    return goal


@router.get("", response_model=list[SavingsGoalOut])
def list_goals(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[SavingsGoalOut]:
    goals = db.scalars(
        select(SavingsGoal)
        .where(SavingsGoal.user_id == user.id)
        .order_by(SavingsGoal.is_completed.asc(), SavingsGoal.created_at.asc())
    ).all()
    return [goal_out(goal) for goal in goals]


@router.post("", response_model=SavingsGoalOut, status_code=status.HTTP_201_CREATED)
def create_goal(
    payload: SavingsGoalCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SavingsGoalOut:
    goal = SavingsGoal(
        user_id=user.id,
        title=payload.title.strip(),
        target_amount=payload.target_amount,
        current_amount=payload.current_amount,
        deadline=payload.deadline,
        accent_color=payload.accent_color,
        icon=payload.icon,
        is_completed=payload.current_amount >= payload.target_amount,
    )
    db.add(goal)
    db.flush()
    log_audit(
        db,
        user.id,
        "CREATE_GOAL",
        "SavingsGoal",
        goal.id,
        {"title": goal.title, "target_amount": goal.target_amount},
    )
    db.commit()
    db.refresh(goal)
    return goal_out(goal)


@router.put("/{goal_id}", response_model=SavingsGoalOut)
@router.patch("/{goal_id}", response_model=SavingsGoalOut)
def update_goal(
    goal_id: int,
    payload: SavingsGoalUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SavingsGoalOut:
    goal = _get_goal(db, user.id, goal_id)
    before = {
        "title": goal.title,
        "target_amount": goal.target_amount,
        "deadline": goal.deadline.isoformat() if goal.deadline else None,
        "accent_color": goal.accent_color,
        "icon": goal.icon,
    }
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if field == "deadline":
            goal.deadline = value
        elif value is not None:
            setattr(goal, field, value)

    goal.is_completed = goal.current_amount >= goal.target_amount
    log_audit(
        db,
        user.id,
        "UPDATE_GOAL",
        "SavingsGoal",
        goal.id,
        {
            "before": before,
            "after": {
                "title": goal.title,
                "target_amount": goal.target_amount,
                "deadline": goal.deadline.isoformat() if goal.deadline else None,
                "accent_color": goal.accent_color,
                "icon": goal.icon,
            },
        },
    )
    db.commit()
    db.refresh(goal)
    return goal_out(goal)


@router.delete("/{goal_id}")
def delete_goal(
    goal_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    goal = _get_goal(db, user.id, goal_id)
    log_audit(
        db,
        user.id,
        "DELETE_GOAL",
        "SavingsGoal",
        goal.id,
        {"title": goal.title, "current_amount": goal.current_amount},
    )
    db.delete(goal)
    db.commit()
    return {"deleted": 1, "id": goal_id}


@router.post("/{goal_id}/mutate", response_model=SavingsGoalOut)
def mutate_goal(
    goal_id: int,
    payload: SavingsMutation,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SavingsGoalOut:
    goal = _get_goal(db, user.id, goal_id)
    before = goal.current_amount
    delta = payload.amount if payload.action == "deposit" else -payload.amount
    goal.current_amount = max(0.0, goal.current_amount + delta)
    goal.is_completed = goal.current_amount >= goal.target_amount

    log_audit(
        db,
        user.id,
        "SAVINGS_DEPOSIT" if payload.action == "deposit" else "SAVINGS_WITHDRAW",
        "SavingsGoal",
        goal.id,
        {
            "before": before,
            "after": goal.current_amount,
            "amount": payload.amount,
            "note": payload.note,
            "completed": goal.is_completed,
        },
    )
    db.commit()
    db.refresh(goal)
    return goal_out(goal)
