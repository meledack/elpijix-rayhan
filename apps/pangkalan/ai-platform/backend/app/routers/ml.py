from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import Transaction, User
from ..schemas import (
    PredictCategoryRequest,
    PredictCategoryResponse,
    RetrainResponse,
    SimulateRequest,
)
from ..services.audit import log_audit
from ..services.ml_engine import MLDataError, ml_engine

router = APIRouter(prefix="/api/ml", tags=["machine-learning"])


def _ml_error(exc: MLDataError) -> HTTPException:
    return HTTPException(status_code=409, detail=str(exc))


@router.get("/insights")
def insights(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict:
    try:
        return ml_engine.get_insights(db, user)
    except MLDataError as exc:
        raise _ml_error(exc) from exc


@router.post("/predict-category", response_model=PredictCategoryResponse)
def predict_category(
    payload: PredictCategoryRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PredictCategoryResponse:
    try:
        return PredictCategoryResponse(
            **ml_engine.predict_category(db, user.id, payload.title, payload.type)
        )
    except MLDataError as exc:
        raise _ml_error(exc) from exc


@router.post("/simulate")
def simulate(
    payload: SimulateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    try:
        return ml_engine.simulate(db, user, payload)
    except MLDataError as exc:
        raise _ml_error(exc) from exc


@router.post("/retrain", response_model=RetrainResponse)
def retrain(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> RetrainResponse:
    try:
        result = ml_engine.retrain(db, user.id)
    except MLDataError as exc:
        raise _ml_error(exc) from exc
    log_audit(
        db,
        user.id,
        "ML_RETRAIN",
        "MLModel",
        detail={
            "transactions_used": result["transactions_used"],
            "anomalies_rescanned": result["anomalies_rescanned"],
            "duration_ms": result["duration_ms"],
        },
    )
    db.commit()
    return RetrainResponse(**result)


@router.get("/anomalies")
def list_anomalies(
    reviewed: bool | None = None,
    limit: int = Query(50, ge=1, le=200),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    statement = select(Transaction).where(
        Transaction.user_id == user.id,
        Transaction.type == "expense",
        Transaction.is_anomaly.is_(True),
    )
    if reviewed is not None:
        statement = statement.where(Transaction.is_reviewed.is_(reviewed))
    rows = db.scalars(
        statement.order_by(
            Transaction.anomaly_score.desc(), Transaction.transaction_date.desc()
        ).limit(limit)
    ).all()
    return {
        "items": [
            {
                "id": row.id,
                "title": row.title,
                "amount": row.amount,
                "category": row.category,
                "payment_method": row.payment_method,
                "transaction_date": row.transaction_date.isoformat(),
                "anomaly_score": row.anomaly_score,
                "anomaly_reason": row.anomaly_reason,
                "is_reviewed": row.is_reviewed,
            }
            for row in rows
        ],
        "total": len(rows),
    }


@router.post("/anomalies/{transaction_id}/dismiss")
def dismiss_anomaly(
    transaction_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    row = db.scalar(
        select(Transaction).where(
            Transaction.id == transaction_id, Transaction.user_id == user.id
        )
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Transaksi tidak ditemukan.")
    row.is_reviewed = True
    log_audit(
        db,
        user.id,
        "DISMISS_ANOMALY",
        "Transaction",
        row.id,
        {"anomaly_score": row.anomaly_score, "reason": row.anomaly_reason},
    )
    db.commit()
    return {"id": row.id, "is_reviewed": True}


@router.post("/anomalies/rescan")
def rescan(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict:
    try:
        updated = ml_engine.rescan_anomalies(db, user.id)
    except MLDataError as exc:
        raise _ml_error(exc) from exc
    log_audit(
        db,
        user.id,
        "ML_ANOMALY_RESCAN",
        "MLModel",
        detail={"updated": updated},
    )
    db.commit()
    return {"updated": updated}
