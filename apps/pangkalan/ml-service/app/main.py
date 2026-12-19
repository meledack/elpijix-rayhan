from __future__ import annotations

import logging
import threading
import time
from typing import Any

from fastapi import Depends, FastAPI, Header, HTTPException, Query

from . import registry
from .config import settings
from .pipeline import build_insights, health

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("e-lpg-ml")

app = FastAPI(
    title="E-LPG Rayhan ML Engine",
    version=settings.version,
    description=(
        "Layanan machine learning untuk peramalan permintaan, risiko stok, "
        "segmentasi pelanggan, churn, dan deteksi anomali."
    ),
)

_cache: dict[str, Any] = {"payload": None, "created_at": 0.0}
_cache_lock = threading.Lock()
_train_lock = threading.Lock()


def require_token(x_ml_token: str | None = Header(default=None, alias="X-ML-Token")) -> None:
    if settings.service_token and x_ml_token != settings.service_token:
        raise HTTPException(status_code=401, detail="Token layanan ML tidak valid.")


def _cached_payload(force: bool = False) -> dict[str, Any]:
    now = time.time()
    with _cache_lock:
        payload = _cache["payload"]
        created_at = float(_cache["created_at"] or 0)
        if not force and payload is not None and now - created_at < settings.cache_ttl_seconds:
            result = dict(payload)
            result["cached"] = True
            return result

    with _train_lock:
        # Cek ulang setelah memperoleh lock: request lain mungkin sudah melatih.
        with _cache_lock:
            payload = _cache["payload"]
            created_at = float(_cache["created_at"] or 0)
            if not force and payload is not None and time.time() - created_at < settings.cache_ttl_seconds:
                result = dict(payload)
                result["cached"] = True
                return result

        logger.info("Mulai melatih seluruh model ML...")
        started = time.time()
        try:
            payload = build_insights()
        except Exception as exc:  # noqa: BLE001
            logger.exception("Pelatihan model gagal")
            raise HTTPException(status_code=503, detail=f"Pelatihan model gagal: {exc}") from exc

        payload["cached"] = False
        payload["training_seconds"] = round(time.time() - started, 2)
        with _cache_lock:
            _cache["payload"] = payload
            _cache["created_at"] = time.time()
        logger.info("Pelatihan selesai dalam %.2f detik", payload["training_seconds"])
        return payload


@app.get("/")
def root() -> dict[str, Any]:
    return {
        "service": settings.service_name,
        "version": settings.version,
        "docs": "/docs",
        "status": "running",
    }


@app.get("/health", dependencies=[Depends(require_token)])
def healthcheck() -> dict[str, Any]:
    return health()


@app.get("/insights", dependencies=[Depends(require_token)])
def insights(refresh: bool = Query(default=False)) -> dict[str, Any]:
    return _cached_payload(force=refresh)


@app.post("/train", dependencies=[Depends(require_token)])
def train() -> dict[str, Any]:
    payload = _cached_payload(force=True)
    return {
        "ok": True,
        "generated_at": payload["generated_at"],
        "training_seconds": payload.get("training_seconds"),
        "data_mode": payload["data_mode"],
        "models": payload["models"],
        "summary": {
            "forecast_method": payload["forecast"]["method"],
            "forecast_total": payload["forecast"]["total"],
            "segments": payload["segments"]["method"],
            "churn": payload["churn"]["method"],
            "anomalies": payload["anomalies"]["count"],
            "stock_risk": payload["stock"]["summary"],
        },
    }


@app.get("/model-info", dependencies=[Depends(require_token)])
def model_info() -> dict[str, Any]:
    return registry.model_info()


@app.get("/dataset-status", dependencies=[Depends(require_token)])
def dataset_status() -> dict[str, Any]:
    payload = _cached_payload(force=False)
    return {
        "data_mode": payload["data_mode"],
        "data_quality": payload["data_quality"],
        "dataset": payload["dataset"],
        "generated_at": payload["generated_at"],
    }
