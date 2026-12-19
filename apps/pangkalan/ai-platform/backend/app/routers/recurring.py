from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import RecurringRule, User
from ..schemas import (
    RecurringCreate,
    RecurringOut,
    RecurringProcessResponse,
    RecurringUpdate,
)
from ..services.audit import log_audit
from ..services.recurring_service import process_due_rules

router = APIRouter(prefix="/api/recurring", tags=["recurring"])


def _get_rule(db: Session, user_id: int, rule_id: int) -> RecurringRule:
    rule = db.scalar(
        select(RecurringRule).where(
            RecurringRule.id == rule_id, RecurringRule.user_id == user_id
        )
    )
    if rule is None:
        raise HTTPException(status_code=404, detail="Aturan berulang tidak ditemukan.")
    return rule


@router.get("", response_model=list[RecurringOut])
def list_rules(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[RecurringOut]:
    rules = db.scalars(
        select(RecurringRule)
        .where(RecurringRule.user_id == user.id)
        .order_by(RecurringRule.is_active.desc(), RecurringRule.next_run_date.asc())
    ).all()
    return [RecurringOut.model_validate(rule) for rule in rules]


@router.post("", response_model=RecurringOut, status_code=status.HTTP_201_CREATED)
def create_rule(
    payload: RecurringCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RecurringOut:
    rule = RecurringRule(
        user_id=user.id,
        title=payload.title.strip(),
        amount=payload.amount,
        type=payload.type,
        category=payload.category,
        payment_method=payload.payment_method,
        frequency=payload.frequency,
        next_run_date=payload.next_run_date,
        is_active=payload.is_active,
        notes=payload.notes,
    )
    db.add(rule)
    db.flush()
    log_audit(
        db,
        user.id,
        "CREATE_RECURRING",
        "RecurringRule",
        rule.id,
        {"title": rule.title, "frequency": rule.frequency, "amount": rule.amount},
    )
    db.commit()
    db.refresh(rule)
    return RecurringOut.model_validate(rule)


@router.put("/{rule_id}", response_model=RecurringOut)
@router.patch("/{rule_id}", response_model=RecurringOut)
def update_rule(
    rule_id: int,
    payload: RecurringUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RecurringOut:
    rule = _get_rule(db, user.id, rule_id)
    before = {
        "title": rule.title,
        "amount": rule.amount,
        "frequency": rule.frequency,
        "is_active": rule.is_active,
        "next_run_date": rule.next_run_date.isoformat(),
    }
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if value is not None:
            setattr(rule, field, value)
    log_audit(
        db,
        user.id,
        "UPDATE_RECURRING",
        "RecurringRule",
        rule.id,
        {
            "before": before,
            "after": {
                "title": rule.title,
                "amount": rule.amount,
                "frequency": rule.frequency,
                "is_active": rule.is_active,
                "next_run_date": rule.next_run_date.isoformat(),
            },
        },
    )
    db.commit()
    db.refresh(rule)
    return RecurringOut.model_validate(rule)


@router.delete("/{rule_id}")
def delete_rule(
    rule_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    rule = _get_rule(db, user.id, rule_id)
    log_audit(
        db,
        user.id,
        "DELETE_RECURRING",
        "RecurringRule",
        rule.id,
        {"title": rule.title},
    )
    db.delete(rule)
    db.commit()
    return {"deleted": 1, "id": rule_id}


@router.post("/process", response_model=RecurringProcessResponse)
def process_rules(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> RecurringProcessResponse:
    result = process_due_rules(db, user.id)
    return RecurringProcessResponse(**result)
