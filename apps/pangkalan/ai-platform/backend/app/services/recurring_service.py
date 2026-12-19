from __future__ import annotations

from datetime import datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import RecurringRule, Transaction
from ..services.audit import log_audit
from ..services.ml_engine import MLDataError, ml_engine


def _advance(moment: datetime, frequency: str) -> datetime:
    if frequency == "daily":
        return moment + timedelta(days=1)
    if frequency == "weekly":
        return moment + timedelta(days=7)
    month_index = moment.month  # 1..12
    year = moment.year + (month_index // 12)
    month = month_index % 12 + 1
    day = min(moment.day, 28)
    return moment.replace(year=year, month=month, day=day)


def process_due_rules(db: Session, user_id: int) -> dict[str, object]:
    now = datetime.now().replace(microsecond=0)
    rules = db.scalars(
        select(RecurringRule).where(
            RecurringRule.user_id == user_id,
            RecurringRule.is_active.is_(True),
            RecurringRule.next_run_date <= now,
        )
    ).all()

    created_ids: list[int] = []
    for rule in rules:
        occurrence = 0
        while rule.next_run_date <= now and occurrence < 36:
            transaction = Transaction(
                user_id=user_id,
                title=rule.title,
                amount=rule.amount,
                type=rule.type,
                category=rule.category,
                payment_method=rule.payment_method,
                notes=rule.notes or f"Otomatis dari aturan berulang ({rule.frequency}).",
                tags="recurring",
                transaction_date=rule.next_run_date,
                source="recurring",
                ml_confidence=0.65,
            )
            db.add(transaction)
            db.flush()
            created_ids.append(transaction.id)
            rule.next_run_date = _advance(rule.next_run_date, rule.frequency)
            occurrence += 1
            log_audit(
                db,
                user_id,
                "RECURRING_EXECUTE",
                "Transaction",
                transaction.id,
                {
                    "rule_id": rule.id,
                    "frequency": rule.frequency,
                    "amount": rule.amount,
                },
            )

    if created_ids:
        db.commit()
        # Real-time anomaly scoring for the freshly generated rows. If there is
        # not enough history yet, the rule still executes without ML metadata.
        try:
            for transaction_id in created_ids:
                transaction = db.get(Transaction, transaction_id)
                if transaction is None:
                    continue
                scoring = ml_engine.score_transaction(
                    db,
                    user_id,
                    float(transaction.amount),
                    transaction.category,
                    transaction.transaction_date,
                )
                transaction.is_anomaly = scoring["is_anomaly"]
                transaction.anomaly_score = scoring["anomaly_score"]
                transaction.anomaly_reason = scoring["anomaly_reason"] or None
            db.commit()
        except (MLDataError, Exception):
            db.rollback()

    return {
        "processed": len(created_ids),
        "created_transaction_ids": created_ids,
        "message": (
            f"{len(created_ids)} transaksi berulang dibuat."
            if created_ids
            else "Tidak ada aturan berulang yang jatuh tempo."
        ),
    }
