from __future__ import annotations

import math
from datetime import date, datetime, timezone

from ..models import CategoryBudget, SavingsGoal, utcnow
from ..schemas import BudgetOut, SavingsGoalOut


def goal_out(goal: SavingsGoal, daily_velocity: float | None = None) -> SavingsGoalOut:
    progress = 0.0
    if goal.target_amount > 0:
        progress = round(min(100.0, goal.current_amount / goal.target_amount * 100.0), 2)

    days_left: int | None = None
    if not goal.is_completed and goal.current_amount < goal.target_amount:
        velocity = daily_velocity or 0.0
        if velocity <= 0:
            age_days = max((utcnow() - goal.created_at).total_seconds() / 86400.0, 1.0)
            velocity = goal.current_amount / age_days
        if velocity > 0:
            days_left = max(0, math.ceil((goal.target_amount - goal.current_amount) / velocity))

    return SavingsGoalOut(
        id=goal.id,
        title=goal.title,
        target_amount=goal.target_amount,
        current_amount=goal.current_amount,
        deadline=goal.deadline,
        accent_color=goal.accent_color,
        icon=goal.icon,
        is_completed=goal.is_completed,
        progress_percentage=progress,
        estimated_days_to_completion=days_left,
    )


def budget_out(budget: CategoryBudget, spent: float) -> BudgetOut:
    spent = max(0.0, float(spent))
    remaining = budget.monthly_limit - spent
    usage = 0.0
    if budget.monthly_limit > 0:
        usage = round(spent / budget.monthly_limit * 100.0, 2)

    if usage >= 100:
        level = "exceeded"
    elif usage >= budget.alert_threshold_pct:
        level = "warning"
    else:
        level = "safe"

    return BudgetOut(
        id=budget.id,
        category=budget.category,
        monthly_limit=budget.monthly_limit,
        alert_threshold_pct=budget.alert_threshold_pct,
        spent_amount=round(spent, 2),
        remaining_amount=round(remaining, 2),
        usage_percentage=usage,
        status_level=level,
    )


def month_bounds(reference: date | datetime | None = None) -> tuple[datetime, datetime]:
    ref = reference or datetime.now(timezone.utc)
    if isinstance(ref, datetime):
        year, month = ref.year, ref.month
    else:
        year, month = ref.year, ref.month
    start = datetime(year, month, 1)
    if month == 12:
        end = datetime(year + 1, 1, 1)
    else:
        end = datetime(year, month + 1, 1)
    return start, end


def previous_month_bounds(reference: date | datetime | None = None) -> tuple[datetime, datetime]:
    start, _ = month_bounds(reference)
    prev_end = start
    prev_start = datetime(start.year - 1, 12, 1) if start.month == 1 else datetime(
        start.year, start.month - 1, 1
    )
    return prev_start, prev_end
