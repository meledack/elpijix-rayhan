from __future__ import annotations

from datetime import datetime
from typing import Any

from . import db, registry
from .config import settings
from .data import build_dataset
from .models.anomalies import detect_anomalies
from .models.churn import train_churn
from .models.forecasting import train_demand_forecast
from .models.segmentation import segment_customers
from .models.stock import stock_risk


def build_insights() -> dict[str, Any]:
    dataset = build_dataset()

    forecast = train_demand_forecast(dataset.daily)
    stock = stock_risk(dataset.products, dataset.orders, forecast)
    segments = segment_customers(dataset.rfm)
    churn = train_churn(dataset.rfm, dataset.orders)
    anomalies = detect_anomalies(dataset.daily)

    registry.update_metadata(
        {
            "data_mode": dataset.mode,
            "data_quality": dataset.quality,
            "last_insights_at": datetime.now().isoformat(timespec="seconds"),
        }
    )

    return {
        "generated_at": datetime.now().isoformat(timespec="seconds"),
        "data_mode": dataset.mode,
        "data_quality": dataset.quality,
        "dataset": {
            "orders": dataset.quality["dataset_orders"],
            "customers": dataset.quality["dataset_customers"],
            "days": dataset.quality["dataset_days"],
            "revenue": dataset.quality["dataset_revenue"],
            "products": int(len(dataset.products)),
        },
        "forecast": forecast,
        "stock": stock,
        "segments": segments,
        "churn": churn,
        "anomalies": anomalies,
        "models": registry.model_info(),
        "engine": {
            "name": settings.service_name,
            "version": settings.version,
            "algorithm_stack": "Python 3.15 · NumPy 2.5 · FastAPI",
        },
    }


def health() -> dict[str, Any]:
    database_ok = False
    database_error = None
    try:
        database_ok = db.ping()
    except Exception as exc:  # noqa: BLE001 - health endpoint harus tetap membalas
        database_error = str(exc)

    info = registry.model_info()
    return {
        "status": "ok" if database_ok else "degraded",
        "service": settings.service_name,
        "version": settings.version,
        "database": {"ok": database_ok, "error": database_error},
        "trained_at": info.get("trained_at"),
        "models": list(info.get("models", {}).keys()),
        "data_mode": settings.data_mode,
    }
