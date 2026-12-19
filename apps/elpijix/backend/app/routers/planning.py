"""Operational targets, monthly budgets, and recurring schedules with atomic actions."""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import Select, select
from sqlalchemy.orm import joinedload

from ..models import CategoryBudget, RecurringRule, SavingsGoal, Transaction, User
from ..schemas import (
    BudgetCreate,
    BudgetOut,
    BudgetUpdate,
    GoalCreate,
    GoalMutation,
    GoalOut,
    GoalUpdate,
    RecurringCreate,
    RecurringOut,
    RecurringUpdate,
    RunDueResponse,
)
from ..security import CurrentUser, DbSession
from ..services.common import (
    can_manage,
    enrich_budgets,
    infer_category,
    local_now,
    log_action,
    month_key,
    shift_month,
)
from ..services.ml_engine import invalidate_bundle
from ..services.serialization import serialize_goal

router = APIRouter(tags=["Planning"])


# ---------------------------------------------------------------------------
# Scope helpers
# ---------------------------------------------------------------------------


def _owner_scope(statement: Select, user: User, user_column):
    if user.role == "admin":
        return statement
    if user.role == "petugas":
        member_ids = select(User.id).where(User.role.in_(["admin", "petugas"])).scalar_subquery()
        return statement.where(user_column.in_(member_ids) | (user_column == user.id))
    return statement.where(user_column == user.id)


def _check_owner(user: User, owner_id: int) -> None:
    if user.role != "admin" and owner_id != user.id:
        raise HTTPException(status_code=403, detail="Data ini bukan milik akun Anda.")


def _check_manager_or_owner(user: User, owner_id: int) -> None:
    if user.role != "admin" and owner_id != user.id:
        raise HTTPException(status_code=403, detail="Data ini bukan milik akun Anda.")


# ---------------------------------------------------------------------------
# Goals
# ---------------------------------------------------------------------------

goals_router = APIRouter(prefix="/goals", tags=["Operational Targets"])


@goals_router.get("", response_model=list[GoalOut])
@goals_router.get("/", response_model=list[GoalOut], include_in_schema=False)
def list_goals(user: CurrentUser, db: DbSession) -> list[GoalOut]:
    statement = _owner_scope(
        select(SavingsGoal).options(joinedload(SavingsGoal.user)), user, SavingsGoal.user_id
    ).order_by(SavingsGoal.current_amount.desc(), SavingsGoal.created_at.desc())
    rows = db.execute(statement).scalars().unique().all()
    return [GoalOut.model_validate(serialize_goal(row)) for row in rows]


@goals_router.post("", response_model=GoalOut, status_code=201)
@goals_router.post("/", response_model=GoalOut, status_code=201, include_in_schema=False)
def create_goal(payload: GoalCreate, db: DbSession, user: CurrentUser) -> GoalOut:
    if payload.current_amount > payload.target_amount:
        raise HTTPException(status_code=422, detail="Saldo awal tidak boleh melebihi target.")
    row = SavingsGoal(user_id=user.id, **payload.model_dump())
    db.add(row)
    db.flush()
    log_action(db, user, "goal.create", "savings_goal", row.id, payload.model_dump(mode="json"))
    db.commit()
    db.refresh(row)
    return GoalOut.model_validate(serialize_goal(row, user.full_name))


@goals_router.patch("/{goal_id}", response_model=GoalOut)
@goals_router.put("/{goal_id}", response_model=GoalOut, include_in_schema=False)
def update_goal(goal_id: int, payload: GoalUpdate, db: DbSession, user: CurrentUser) -> GoalOut:
    row = db.get(SavingsGoal, goal_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Target tidak ditemukan.")
    _check_manager_or_owner(user, row.user_id)
    fields = payload.model_fields_set
    for field in ("name", "target_amount", "current_amount", "deadline"):
        if field in fields:
            value = getattr(payload, field)
            if field in {"name", "target_amount", "current_amount"} and value is None:
                continue
            if isinstance(value, str):
                value = value.strip()
            setattr(row, field, value)
    if row.current_amount > row.target_amount:
        raise HTTPException(status_code=422, detail="Saldo tidak boleh melebihi target.")
    log_action(db, user, "goal.update", "savings_goal", row.id, sorted(fields))
    db.commit()
    db.refresh(row)
    return GoalOut.model_validate(serialize_goal(row, user.full_name))


@goals_router.post("/{goal_id}/deposit", response_model=GoalOut)
def deposit_goal(goal_id: int, payload: GoalMutation, db: DbSession, user: CurrentUser) -> GoalOut:
    row = db.execute(select(SavingsGoal).where(SavingsGoal.id == goal_id).with_for_update()).scalar_one_or_none()
    if row is None:
        raise HTTPException(status_code=404, detail="Target tidak ditemukan.")
    _check_manager_or_owner(user, row.user_id)
    row.current_amount = round(row.current_amount + payload.amount, 2)
    db.flush()
    log_action(
        db,
        user,
        "goal.deposit",
        "savings_goal",
        row.id,
        {"amount": payload.amount, "current_amount": row.current_amount},
    )
    db.commit()
    db.refresh(row)
    return GoalOut.model_validate(serialize_goal(row, user.full_name))


@goals_router.post("/{goal_id}/withdraw", response_model=GoalOut)
def withdraw_goal(goal_id: int, payload: GoalMutation, db: DbSession, user: CurrentUser) -> GoalOut:
    row = db.execute(select(SavingsGoal).where(SavingsGoal.id == goal_id).with_for_update()).scalar_one_or_none()
    if row is None:
        raise HTTPException(status_code=404, detail="Target tidak ditemukan.")
    _check_manager_or_owner(user, row.user_id)
    if payload.amount > row.current_amount:
        raise HTTPException(status_code=422, detail="Penarikan melebihi saldo target.")
    row.current_amount = round(row.current_amount - payload.amount, 2)
    db.flush()
    log_action(
        db,
        user,
        "goal.withdraw",
        "savings_goal",
        row.id,
        {"amount": payload.amount, "current_amount": row.current_amount},
    )
    db.commit()
    db.refresh(row)
    return GoalOut.model_validate(serialize_goal(row, user.full_name))


@goals_router.delete("/{goal_id}", status_code=204)
def delete_goal(goal_id: int, db: DbSession, user: CurrentUser) -> None:
    row = db.get(SavingsGoal, goal_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Target tidak ditemukan.")
    _check_manager_or_owner(user, row.user_id)
    db.delete(row)
    log_action(db, user, "goal.delete", "savings_goal", goal_id, {"name": row.name})
    db.commit()


# ---------------------------------------------------------------------------
# Budgets
# ---------------------------------------------------------------------------

budgets_router = APIRouter(prefix="/budgets", tags=["Category Budgets"])


@budgets_router.get("", response_model=list[BudgetOut])
@budgets_router.get("/", response_model=list[BudgetOut], include_in_schema=False)
def list_budgets(
    user: CurrentUser,
    db: DbSession,
    month: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}$"),
) -> list[BudgetOut]:
    target_month = month or month_key(local_now().date())
    statement = _owner_scope(select(CategoryBudget), user, CategoryBudget.user_id).where(
        CategoryBudget.month == target_month
    ).order_by(CategoryBudget.category.asc())
    rows = db.execute(statement).scalars().all()
    enriched = enrich_budgets(db, user, rows)
    return [BudgetOut.model_validate(item) for item in enriched]


@budgets_router.post("", response_model=BudgetOut, status_code=201)
@budgets_router.post("/", response_model=BudgetOut, status_code=201, include_in_schema=False)
def create_budget(payload: BudgetCreate, db: DbSession, user: CurrentUser) -> BudgetOut:
    target_month = payload.month or month_key(local_now().date())
    duplicate = db.execute(
        select(CategoryBudget).where(
            CategoryBudget.user_id == user.id,
            CategoryBudget.category == payload.category,
            CategoryBudget.month == target_month,
        )
    ).scalar_one_or_none()
    if duplicate:
        raise HTTPException(status_code=409, detail="Budget kategori bulan ini sudah ada.")
    row = CategoryBudget(
        user_id=user.id,
        category=payload.category,
        monthly_limit=payload.monthly_limit,
        month=target_month,
    )
    db.add(row)
    db.flush()
    log_action(db, user, "budget.create", "category_budget", row.id, payload.model_dump())
    db.commit()
    db.refresh(row)
    enriched = enrich_budgets(db, user, [row])[0]
    return BudgetOut.model_validate(enriched)


@budgets_router.patch("/{budget_id}", response_model=BudgetOut)
@budgets_router.put("/{budget_id}", response_model=BudgetOut, include_in_schema=False)
def update_budget(budget_id: int, payload: BudgetUpdate, db: DbSession, user: CurrentUser) -> BudgetOut:
    row = db.get(CategoryBudget, budget_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Budget tidak ditemukan.")
    _check_owner(user, row.user_id)
    fields = payload.model_fields_set
    if "category" in fields and payload.category:
        row.category = payload.category
    if "monthly_limit" in fields and payload.monthly_limit is not None:
        row.monthly_limit = payload.monthly_limit
    db.flush()
    log_action(db, user, "budget.update", "category_budget", row.id, sorted(fields))
    db.commit()
    db.refresh(row)
    return BudgetOut.model_validate(enrich_budgets(db, user, [row])[0])


@budgets_router.delete("/{budget_id}", status_code=204)
def delete_budget(budget_id: int, db: DbSession, user: CurrentUser) -> None:
    row = db.get(CategoryBudget, budget_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Budget tidak ditemukan.")
    _check_owner(user, row.user_id)
    db.delete(row)
    log_action(db, user, "budget.delete", "category_budget", budget_id, {"category": row.category})
    db.commit()


# ---------------------------------------------------------------------------
# Recurring rules
# ---------------------------------------------------------------------------

recurring_router = APIRouter(prefix="/recurring", tags=["Recurring Schedules"])


@recurring_router.get("", response_model=list[RecurringOut])
@recurring_router.get("/", response_model=list[RecurringOut], include_in_schema=False)
def list_recurring(user: CurrentUser, db: DbSession, include_inactive: bool = False) -> list[RecurringRule]:
    statement = _owner_scope(select(RecurringRule), user, RecurringRule.user_id).order_by(
        RecurringRule.is_active.desc(), RecurringRule.next_due.asc(), RecurringRule.title.asc()
    )
    if not include_inactive:
        statement = statement.where(RecurringRule.is_active.is_(True))
    return list(db.execute(statement).scalars().all())


@recurring_router.post("", response_model=RecurringOut, status_code=201)
@recurring_router.post("/", response_model=RecurringOut, status_code=201, include_in_schema=False)
def create_recurring(payload: RecurringCreate, db: DbSession, user: CurrentUser) -> RecurringRule:
    row = RecurringRule(user_id=user.id, **payload.model_dump())
    db.add(row)
    db.flush()
    log_action(db, user, "recurring.create", "recurring_rule", row.id, payload.model_dump(mode="json"))
    db.commit()
    db.refresh(row)
    return row


@recurring_router.patch("/{rule_id}", response_model=RecurringOut)
@recurring_router.put("/{rule_id}", response_model=RecurringOut, include_in_schema=False)
def update_recurring(rule_id: int, payload: RecurringUpdate, db: DbSession, user: CurrentUser) -> RecurringRule:
    row = db.get(RecurringRule, rule_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Jadwal tidak ditemukan.")
    _check_manager_or_owner(user, row.user_id)
    fields = payload.model_fields_set
    for field in (
        "title",
        "amount",
        "type",
        "category",
        "cylinder_variant",
        "cylinder_qty",
        "payment_method",
        "frequency",
        "next_due",
        "is_active",
    ):
        if field in fields:
            value = getattr(payload, field)
            if field == "next_due" and value is None:
                raise HTTPException(status_code=422, detail="Jatuh tempo wajib diisi.")
            if value is not None:
                setattr(row, field, value)
    db.flush()
    log_action(db, user, "recurring.update", "recurring_rule", row.id, sorted(fields))
    db.commit()
    db.refresh(row)
    return row


@recurring_router.delete("/{rule_id}", status_code=204)
def delete_recurring(rule_id: int, db: DbSession, user: CurrentUser) -> None:
    row = db.get(RecurringRule, rule_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Jadwal tidak ditemukan.")
    _check_manager_or_owner(user, row.user_id)
    db.delete(row)
    log_action(db, user, "recurring.delete", "recurring_rule", rule_id, {"title": row.title})
    db.commit()


def _advance_due(current: date, frequency: str) -> date:
    if frequency == "daily":
        return current + timedelta(days=1)
    if frequency == "weekly":
        return current + timedelta(days=7)
    return shift_month(current, 1)


@recurring_router.post("/run-due", response_model=RunDueResponse)
@recurring_router.post("/process-due", response_model=RunDueResponse)
def run_due(db: DbSession, user: CurrentUser) -> RunDueResponse:
    today = local_now().date()
    statement = _owner_scope(select(RecurringRule), user, RecurringRule.user_id).where(
        RecurringRule.is_active.is_(True), RecurringRule.next_due <= today
    )
    rules = db.execute(statement.order_by(RecurringRule.next_due.asc())).scalars().all()
    executed_rules: list[int] = []
    transaction_ids: list[int] = []
    now = datetime.now(timezone.utc)
    for rule in rules:
        transaction = Transaction(
            user_id=rule.user_id,
            title=rule.title,
            amount=rule.amount,
            type=rule.type,
            category=rule.category,
            cylinder_variant=rule.cylinder_variant,
            cylinder_qty=rule.cylinder_qty,
            payment_method=rule.payment_method,
            counterparty_name=rule.counterparty_name or "Operasional pangkalan",
            notes=f"Jadwal rutin otomatis · {rule.frequency}",
            tags=["recurring", rule.frequency],
            source="recurring",
            transaction_date=now,
        )
        db.add(transaction)
        db.flush()
        transaction_ids.append(transaction.id)
        next_due = rule.next_due
        for _ in range(400):
            next_due = _advance_due(next_due, rule.frequency)
            if next_due > today:
                break
        rule.next_due = next_due
        rule.last_run_at = now
        executed_rules.append(rule.id)
        log_action(
            db,
            user,
            "recurring.run",
            "recurring_rule",
            rule.id,
            {"transaction_id": transaction.id, "next_due": next_due.isoformat()},
        )
    db.commit()
    if executed_rules:
        invalidate_bundle()
    return RunDueResponse(executed=len(executed_rules), rules=executed_rules, transactions=transaction_ids)


router.include_router(goals_router)
router.include_router(budgets_router)
router.include_router(recurring_router)
