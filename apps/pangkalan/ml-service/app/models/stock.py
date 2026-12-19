from __future__ import annotations

from collections import defaultdict
from statistics import NormalDist, mean
from typing import Any

import numpy as np

from ..config import settings


def _risk_level(probability: float, days: float | None) -> str:
    if probability >= 0.70 or (days is not None and days <= 2):
        return "kritis"
    if probability >= 0.40 or (days is not None and days <= 5):
        return "tinggi"
    if probability >= 0.20 or (days is not None and days <= 10):
        return "sedang"
    return "rendah"


def _as_float(value: Any, default: float = 0.0) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


def stock_risk(products: list[dict[str, Any]], orders: list[dict[str, Any]], forecast: dict[str, Any]) -> dict[str, Any]:
    if not products:
        return {
            "products": [],
            "summary": {"critical": 0, "high": 0, "medium": 0, "low": 0, "total_recommended": 0},
            "note": "Tidak ada produk aktif.",
        }

    total_qty = sum(float(row["jumlah"]) for row in orders)
    by_product: dict[int, float] = defaultdict(float)
    per_day: dict[Any, float] = defaultdict(float)

    for row in orders:
        by_product[int(row["produk_id"])] += float(row["jumlah"])
        per_day[row["tanggal"]] += float(row["jumlah"])

    historical_daily = float(mean(per_day.values())) if per_day else 0.0
    forecast_daily = float(forecast.get("daily_avg") or historical_daily)
    residual_std = float(forecast.get("residual_std") or 1.0)

    z_value = NormalDist().inv_cdf(settings.service_level)
    rng = np.random.default_rng(settings.random_seed)
    rows = []

    for product in products:
        product_id = int(product["id"])
        share = (by_product.get(product_id, 0.0) / total_qty) if total_qty > 0 else 1.0 / max(1, len(products))
        share = max(0.02, min(1.0, share))

        mean_daily = max(0.0, forecast_daily * share)
        std_daily = max(0.25, residual_std * share)
        stock = max(0, int(_as_float(product.get("stok"), 0)))
        lead = settings.lead_time_days

        safety_stock = z_value * std_daily * float(np.sqrt(lead))
        reorder_point = mean_daily * lead + safety_stock
        simulated = rng.normal(mean_daily * lead, max(0.1, std_daily * np.sqrt(lead)), 5000).clip(min=0)
        probability = float(np.mean(simulated > stock))
        days_to_stockout = (stock / mean_daily) if mean_daily > 0 else None
        recommended = max(
            0,
            int(np.ceil(mean_daily * (lead + settings.review_period_days) + safety_stock - stock)),
        )
        risk = _risk_level(probability, days_to_stockout)

        rows.append(
            {
                "id": product_id,
                "nama": str(product.get("nama_produk", "Produk")),
                "satuan": str(product.get("satuan", "tabung")),
                "stok": stock,
                "stok_minimal": int(_as_float(product.get("stok_minimal"), 0)),
                "permintaan_harian": round(mean_daily, 2),
                "standar_deviasi": round(std_daily, 2),
                "hari_habis": round(days_to_stockout, 1) if days_to_stockout is not None else None,
                "probabilitas_habis": round(probability * 100, 1),
                "safety_stock": int(round(safety_stock)),
                "reorder_point": int(round(reorder_point)),
                "rekomendasi_restock": recommended,
                "risiko": risk,
                "metode": "monte_carlo",
            }
        )

    rows.sort(key=lambda item: (-item["probabilitas_habis"], item["stok"]))
    summary = {
        "critical": sum(1 for item in rows if item["risiko"] == "kritis"),
        "high": sum(1 for item in rows if item["risiko"] == "tinggi"),
        "medium": sum(1 for item in rows if item["risiko"] == "sedang"),
        "low": sum(1 for item in rows if item["risiko"] == "rendah"),
        "total_recommended": sum(item["rekomendasi_restock"] for item in rows),
    }

    return {
        "products": rows,
        "summary": summary,
        "note": (
            f"Simulasi Monte Carlo 5.000 skenario, lead time {settings.lead_time_days} hari, "
            f"service level {int(settings.service_level * 100)}%."
        ),
    }
