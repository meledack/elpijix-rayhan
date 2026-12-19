from __future__ import annotations

from math import ceil, log
from typing import Any

import numpy as np

from .. import registry
from ..config import settings


def _describe(row: dict[str, Any], median_revenue: float, median_qty: float) -> tuple[str, str]:
    if row["revenue"] >= median_revenue * 1.35 or row["qty"] >= median_qty * 1.35:
        return "lonjakan", "Pendapatan/volume jauh di atas pola biasanya."
    if row["revenue"] <= median_revenue * 0.65 or row["qty"] <= median_qty * 0.65:
        return "penurunan", "Pendapatan/volume jauh di bawah pola biasanya."
    return "pergeseran", "Kombinasi jumlah pesanan dan nilai transaksi tidak biasa."


def _format(daily: list[dict[str, Any]], flags: np.ndarray, scores: np.ndarray, method: str) -> dict[str, Any]:
    median_revenue = float(np.median([row["revenue"] for row in daily]))
    median_qty = float(np.median([row["qty"] for row in daily]))

    items = []
    for row, flag, score in zip(daily, flags, scores):
        if int(flag) != -1:
            continue
        direction, explanation = _describe(row, median_revenue, median_qty)
        items.append(
            {
                "date": row["date"],
                "revenue": int(round(float(row["revenue"]))),
                "qty": int(round(float(row["qty"]))),
                "orders": int(round(float(row["orders"]))),
                "score": round(float(score), 4),
                "direction": direction,
                "explanation": explanation,
            }
        )

    items.sort(key=lambda item: item["date"], reverse=True)
    items = items[:20]

    return {
        "method": method,
        "count": len(items),
        "items": items,
        "note": (
            "Isolation Forest (NumPy) pada fitur pendapatan, volume, jumlah pesanan, dan pola hari."
            if method == "isolation_forest"
            else "Data belum cukup untuk Isolation Forest; dipakai deteksi z-score."
        ),
    }


def _average_path_length(size: int) -> float:
    if size <= 1:
        return 0.0
    if size == 2:
        return 1.0
    return 2.0 * (log(size - 1) + 0.5772156649) - 2.0 * (size - 1) / size


def _build_tree(x: np.ndarray, depth: int, max_depth: int, rng: np.random.Generator) -> dict[str, Any]:
    size = int(x.shape[0])
    if depth >= max_depth or size <= 1:
        return {"size": size}

    for feature in rng.permutation(x.shape[1]):
        values = x[:, feature]
        low = float(values.min())
        high = float(values.max())
        if high - low <= 1e-12:
            continue

        threshold = float(rng.uniform(low, high))
        left = values < threshold
        if left.all() or not left.any():
            continue

        return {
            "feature": int(feature),
            "threshold": threshold,
            "left": _build_tree(x[left], depth + 1, max_depth, rng),
            "right": _build_tree(x[~left], depth + 1, max_depth, rng),
            "size": size,
        }

    return {"size": size}


def _path_length(point: np.ndarray, tree: dict[str, Any], depth: int = 0) -> float:
    if "feature" not in tree:
        return depth + _average_path_length(int(tree["size"]))
    if point[int(tree["feature"])] < float(tree["threshold"]):
        return _path_length(point, tree["left"], depth + 1)
    return _path_length(point, tree["right"], depth + 1)


def _isolation_forest(daily: list[dict[str, Any]]) -> dict[str, Any]:
    features = np.array(
        [
            [
                float(row["qty"]),
                float(row["revenue"]),
                float(row["orders"]),
                float(row["dow"]),
                float(row["is_weekend"]),
            ]
            for row in daily
        ],
        dtype=float,
    )
    mean = features.mean(axis=0)
    std = features.std(axis=0)
    std[std == 0] = 1.0
    scaled = (features - mean) / std

    samples = scaled.shape[0]
    sample_size = min(256, samples)
    max_depth = max(2, int(ceil(log(max(2, sample_size), 2))))
    rng = np.random.default_rng(settings.random_seed)

    trees = []
    for _ in range(240):
        indices = rng.choice(samples, size=sample_size, replace=False)
        trees.append(_build_tree(scaled[indices], 0, max_depth, rng))

    paths = np.asarray(
        [
            float(np.mean([_path_length(point, tree) for tree in trees]))
            for point in scaled
        ]
    )
    denominator = max(1e-9, _average_path_length(sample_size))
    scores = np.power(2.0, -paths / denominator)
    threshold = float(np.quantile(scores, 1.0 - settings.anomaly_contamination))
    flags = np.where(scores >= threshold, -1, 1)

    registry.save_model(
        "anomaly",
        {
            "method": "isolation_forest",
            "trees": trees,
            "mean": mean.tolist(),
            "std": std.tolist(),
            "sample_size": sample_size,
            "threshold": threshold,
        },
        {
            "label": "Anomaly Detection",
            "method": "isolation_forest",
            "rows": int(samples),
            "contamination": settings.anomaly_contamination,
        },
    )

    return _format(daily, flags, scores, "isolation_forest")


def _zscore(daily: list[dict[str, Any]], note: str | None = None) -> dict[str, Any]:
    revenue = np.array([float(row["revenue"]) for row in daily], dtype=float)
    mean = float(revenue.mean()) if len(revenue) else 0.0
    std = float(revenue.std()) if len(revenue) > 1 else 0.0
    if std <= 0:
        return {
            "method": "zscore",
            "count": 0,
            "items": [],
            "note": note or "Variasi data belum cukup untuk deteksi anomali.",
        }

    z_scores = np.abs((revenue - mean) / std)
    flags = np.where(z_scores >= 2.0, -1, 1)

    registry.save_model(
        "anomaly",
        {"method": "zscore", "mean": mean, "std": std},
        {"label": "Anomaly Detection", "method": "zscore", "rows": len(daily)},
    )

    result = _format(daily, flags, z_scores, "zscore")
    if note:
        result["note"] = note
    return result


def detect_anomalies(daily: list[dict[str, Any]]) -> dict[str, Any]:
    if not daily:
        return {"method": "zscore", "count": 0, "items": [], "note": "Data harian kosong."}

    revenue = np.array([float(row["revenue"]) for row in daily], dtype=float)
    if len(daily) >= 14 and float(revenue.std()) > 0:
        try:
            return _isolation_forest(daily)
        except Exception as exc:  # noqa: BLE001 - fallback harus tetap tampil
            return _zscore(
                daily,
                f"Isolation Forest tidak dapat dijalankan ({exc.__class__.__name__}); dipakai deteksi z-score.",
            )

    return _zscore(daily)
