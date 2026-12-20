"""Four-pillar ML Studio API: forecast, anomaly, persona, what-if, retrain."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select

from ..models import Transaction
from ..schemas import (
    AnomalyList,
    CategoryPredictionRequest,
    CategoryPredictionResponse,
    ForecastResponse,
    MlInsights,
    ProfitPredictionResponse,
    ReviewAnomalyRequest,
    ReviewAnomalyResponse,
    WhatIfRequest,
    WhatIfResponse,
)
from ..security import CurrentUser, DbSession, OperatorUser, require_profit_access
from ..services.common import log_action
from ..services.ml_engine import (
    anomaly_payloads,
    build_bundle,
    forecast_payload,
    insights_payload,
    invalidate_bundle,
    predict_category,
    scan_anomalies,
    timeline_payload,
    what_if_payload,
)
from ..services.profit_model import profit_prediction_payload

router = APIRouter(prefix="/ml", tags=["Machine Learning"])


def _augment_insights(payload: dict[str, Any], db: DbSession) -> dict[str, Any]:
    """Add the flat spec fields on top of the rich nested insights payload."""
    transaction_count = int(payload.get("transaction_count") or 0)
    anomaly_count = int(payload.get("anomaly_count") or 0)
    data_available = bool(payload.get("data_available")) and transaction_count > 0
    metrics = payload.get("expense_metrics") or {}
    if data_available:
        raw_r2 = float(metrics.get("r2") or 0.0)
        raw_mae = float(metrics.get("mae") or 0.0)
        raw_rmse = float(metrics.get("rmse") or 0.0)
    else:
        raw_r2 = raw_mae = raw_rmse = 0.0
        zero_metrics = {"r2": 0.0, "mae": 0.0, "rmse": 0.0}
        payload["expense_metrics"] = dict(zero_metrics)
        payload["income_metrics"] = dict(zero_metrics)
    persona = payload.get("persona") or {}
    flagged = anomaly_payloads(db, include_reviewed=True).get("items", [])
    payload.update(
        {
            "data_available": data_available,
            "accuracy_percent": (
                round(max(0.0, min(1.0, raw_r2)) * 100, 2) if data_available else 0.0
            ),
            "r2_score": round(raw_r2, 4),
            "mae_rupiah": round(raw_mae, 2),
            "rmse_rupiah": round(raw_rmse, 2),
            "anomaly_rate_percent": (
                round(anomaly_count / transaction_count * 100, 2) if transaction_count else 0.0
            ),
            "top_drivers": payload.get("drivers", []),
            "clusters": persona.get("clusters", []),
            "anomalies": flagged[:25],
            "forecast_timeline": timeline_payload(db),
        }
    )
    return payload


@router.get("/insights", response_model=MlInsights)
def insights(user: OperatorUser, db: DbSession) -> MlInsights:
    build_bundle(db)
    return MlInsights.model_validate(_augment_insights(insights_payload(), db))


@router.get("/preview", response_model=MlInsights)
def preview(user: CurrentUser, db: DbSession) -> MlInsights:
    """Read-only aggregate preview for Warga; no retrain or review actions."""
    build_bundle(db)
    return MlInsights.model_validate(_augment_insights(insights_payload(), db))


@router.get("/forecast", response_model=ForecastResponse)
def forecast(user: OperatorUser, db: DbSession, horizon: int = Query(default=7, ge=1, le=30)) -> ForecastResponse:
    horizon = max(1, min(30, horizon))
    build_bundle(db)
    return ForecastResponse.model_validate(forecast_payload(horizon))


@router.post("/forecast", response_model=ForecastResponse, include_in_schema=False)
def forecast_post(user: OperatorUser, db: DbSession, horizon: int = Query(default=7, ge=1, le=30)) -> ForecastResponse:
    return forecast(user, db, horizon)


@router.post("/retrain", response_model=MlInsights)
def retrain(user: OperatorUser, db: DbSession) -> MlInsights:
    invalidate_bundle()
    build_bundle(db, force=True, scan=True)
    log_action(db, user, "ml.retrain", "model", None, {"model": "elpijix-four-pillar", "at": datetime.now(timezone.utc).isoformat()})
    db.commit()
    return MlInsights.model_validate(_augment_insights(insights_payload(), db))


@router.get("/anomalies", response_model=AnomalyList)
def anomalies(
    user: OperatorUser,
    db: DbSession,
    include_reviewed: bool = False,
    limit: int | None = Query(default=None, ge=1, le=500),
) -> AnomalyList:
    total_any = db.execute(select(func.count(Transaction.id)).where(Transaction.is_anomaly.is_(True))).scalar_one()
    if not total_any:
        scan_anomalies(db)
        invalidate_bundle()
    payload = anomaly_payloads(db, include_reviewed=include_reviewed)
    if limit is not None:
        payload["items"] = payload["items"][:limit]
    return AnomalyList.model_validate(payload)


@router.post("/anomalies/rescan", response_model=AnomalyList)
def rescan_anomalies(user: OperatorUser, db: DbSession) -> AnomalyList:
    scan_anomalies(db)
    invalidate_bundle()
    log_action(db, user, "anomaly.rescan", "transaction", None, {})
    db.commit()
    return AnomalyList.model_validate(anomaly_payloads(db, include_reviewed=False))


@router.patch("/anomalies/{transaction_id}/review", response_model=ReviewAnomalyResponse)
@router.post("/anomalies/{transaction_id}/review", response_model=ReviewAnomalyResponse, include_in_schema=False)
def review_anomaly(
    transaction_id: int, payload: ReviewAnomalyRequest, db: DbSession, user: OperatorUser
) -> ReviewAnomalyResponse:
    transaction = db.get(Transaction, transaction_id)
    if transaction is None:
        raise HTTPException(status_code=404, detail="Transaksi tidak ditemukan.")
    transaction.is_anomaly_reviewed = payload.reviewed
    db.flush()
    log_action(
        db,
        user,
        "anomaly.review" if payload.reviewed else "anomaly.reopen",
        "transaction",
        transaction.id,
        {"title": transaction.title, "reviewed": payload.reviewed},
    )
    db.commit()
    invalidate_bundle()
    return ReviewAnomalyResponse(
        id=transaction.id, is_anomaly=transaction.is_anomaly, is_reviewed=transaction.is_anomaly_reviewed
    )


@router.post("/anomalies/{transaction_id}/dismiss", response_model=ReviewAnomalyResponse)
def dismiss_anomaly(transaction_id: int, db: DbSession, user: OperatorUser) -> ReviewAnomalyResponse:
    return review_anomaly(transaction_id, ReviewAnomalyRequest(reviewed=True), db, user)


@router.post("/predict-category", response_model=CategoryPredictionResponse)
def predict_category_endpoint(payload: CategoryPredictionRequest, db: DbSession, user: CurrentUser) -> CategoryPredictionResponse:
    build_bundle(db, scan=False)
    predicted = predict_category(payload.title)
    if payload.type in {"income", "expense"}:
        predicted["type"] = payload.type
    return CategoryPredictionResponse.model_validate(predicted)


@router.post("/simulate", response_model=WhatIfResponse)
@router.post("/what-if", response_model=WhatIfResponse, include_in_schema=False)
def simulate(payload: WhatIfRequest, db: DbSession, user: OperatorUser) -> WhatIfResponse:
    return WhatIfResponse.model_validate(
        what_if_payload(
            db,
            savings_percent=payload.savings_percent,
            extra_volume_percent=payload.extra_volume_percent,
            months=payload.months,
        )
    )


@router.post("/simulate/preview", response_model=WhatIfResponse)
def simulate_preview(payload: WhatIfRequest, db: DbSession, user: CurrentUser) -> WhatIfResponse:
    """Read-only what-if preview for Warga."""
    return WhatIfResponse.model_validate(
        what_if_payload(
            db,
            savings_percent=payload.savings_percent,
            extra_volume_percent=payload.extra_volume_percent,
            months=payload.months,
        )
    )


@router.get("/persona", response_model=dict)
def persona(user: OperatorUser, db: DbSession) -> dict:
    bundle = build_bundle(db, scan=False)
    return bundle.persona


@router.get(
    "/profit-prediction",
    response_model=ProfitPredictionResponse,
    dependencies=[Depends(require_profit_access)],
)
def profit_prediction(db: DbSession, refresh: bool = Query(default=False)) -> ProfitPredictionResponse:
    """Prediksi profit/rugi bulan berjalan.

    Akses: header ``X-API-Key`` (PROFIT_PREDICTION_API_KEY) atau sesi JWT admin/petugas.
    """
    try:
        payload = profit_prediction_payload(db, refresh=refresh)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return ProfitPredictionResponse.model_validate(payload)
