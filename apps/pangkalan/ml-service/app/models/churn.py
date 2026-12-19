from __future__ import annotations

from collections import defaultdict
from datetime import date, timedelta
from typing import Any

import numpy as np

from .. import registry
from ..config import settings

FEATURES = [
    "frequency",
    "monetary",
    "avg_order_value",
    "tenure_days",
    "recency_days",
    "orders_30d",
    "orders_90d",
    "avg_days_between",
]


def _customer_features(orders: list[dict[str, Any]], cutoff: date) -> list[dict[str, Any]]:
    subset = [row for row in orders if row["tanggal"] <= cutoff]
    if not subset:
        return []

    grouped: dict[int, dict[str, Any]] = {}
    for row in subset:
        customer_id = int(row["pelanggan_id"])
        if customer_id <= 0:
            continue
        aggregate = grouped.setdefault(
            customer_id,
            {
                "first_order": row["tanggal"],
                "last_order": row["tanggal"],
                "orders": set(),
                "orders_30d": set(),
                "orders_90d": set(),
                "monetary": 0.0,
            },
        )
        aggregate["first_order"] = min(aggregate["first_order"], row["tanggal"])
        aggregate["last_order"] = max(aggregate["last_order"], row["tanggal"])
        aggregate["orders"].add(row["pesanan_id"])
        aggregate["monetary"] += float(row["subtotal"])
        if row["tanggal"] >= cutoff - timedelta(days=29):
            aggregate["orders_30d"].add(row["pesanan_id"])
        if row["tanggal"] >= cutoff - timedelta(days=89):
            aggregate["orders_90d"].add(row["pesanan_id"])

    features = []
    for customer_id, aggregate in grouped.items():
        frequency = len(aggregate["orders"])
        monetary = float(aggregate["monetary"])
        first_order = aggregate["first_order"]
        last_order = aggregate["last_order"]
        tenure_days = max(0, (last_order - first_order).days)
        features.append(
            {
                "pelanggan_id": customer_id,
                "frequency": frequency,
                "monetary": monetary,
                "avg_order_value": monetary / max(1, frequency),
                "tenure_days": tenure_days,
                "recency_days": max(0, (cutoff - last_order).days),
                "orders_30d": len(aggregate["orders_30d"]),
                "orders_90d": len(aggregate["orders_90d"]),
                "avg_days_between": tenure_days / (frequency - 1) if frequency > 1 else float(tenure_days),
            }
        )

    features.sort(key=lambda item: item["pelanggan_id"])
    return features


def _training_snapshots(orders: list[dict[str, Any]]) -> list[dict[str, Any]]:
    if not orders:
        return []

    minimum = min(row["tanggal"] for row in orders)
    maximum = max(row["tanggal"] for row in orders)
    start = minimum + timedelta(days=60)
    end = maximum - timedelta(days=60)
    if start > end:
        return []

    cutoffs = []
    current = start
    while current <= end:
        cutoffs.append(current)
        current += timedelta(days=30)

    snapshots = []
    for cutoff in cutoffs:
        features = _customer_features(orders, cutoff)
        if not features:
            continue

        future_customers = {
            int(row["pelanggan_id"])
            for row in orders
            if cutoff < row["tanggal"] <= cutoff + timedelta(days=60)
        }

        for row in features:
            row["churn"] = 0 if row["pelanggan_id"] in future_customers else 1
            row["cutoff"] = cutoff.isoformat()
            snapshots.append(row)

    return snapshots


def _risk(probability: float) -> str:
    if probability >= 0.70:
        return "tinggi"
    if probability >= 0.40:
        return "sedang"
    return "rendah"


def _reasons(row: dict[str, Any]) -> list[str]:
    reasons = []
    if row["recency_days"] > 60:
        reasons.append(f"Tidak memesan {int(row['recency_days'])} hari")
    if row["frequency"] <= 2:
        reasons.append("Frekuensi pesanan rendah")
    if row["monetary"] < 100000:
        reasons.append("Nilai belanja rendah")
    if row["avg_days_between"] > 30:
        reasons.append("Jarak antar pesanan panjang")
    if row["orders_30d"] == 0:
        reasons.append("Tidak ada pesanan 30 hari terakhir")
    return reasons[:3] or ["Pola pemesanan masih wajar"]


def _sigmoid(values: np.ndarray) -> np.ndarray:
    return 1.0 / (1.0 + np.exp(-np.clip(values, -30.0, 30.0)))


def _fit_logistic(x: np.ndarray, y: np.ndarray, epochs: int = 700, learning_rate: float = 0.25, l2: float = 0.02) -> np.ndarray:
    samples, features = x.shape
    design = np.hstack([np.ones((samples, 1)), x])
    weights = np.zeros(features + 1)

    positive = max(1, int(y.sum()))
    negative = max(1, samples - positive)
    class_weight = np.where(y == 1, samples / (2.0 * positive), samples / (2.0 * negative))

    for _ in range(epochs):
        probabilities = _sigmoid(design @ weights)
        gradient = design.T @ (class_weight * (probabilities - y)) / samples
        gradient[1:] += l2 * weights[1:]
        weights -= learning_rate * gradient

    return weights


def _predict(x: np.ndarray, weights: np.ndarray) -> np.ndarray:
    design = np.hstack([np.ones((x.shape[0], 1)), x])
    return _sigmoid(design @ weights)


def _auc(y_true: np.ndarray, scores: np.ndarray) -> float | None:
    positive = scores[y_true == 1]
    negative = scores[y_true == 0]
    if len(positive) == 0 or len(negative) == 0:
        return None
    comparisons = (positive[:, None] > negative[None, :]).astype(float)
    ties = (positive[:, None] == negative[None, :]).astype(float)
    return float(np.mean(comparisons + 0.5 * ties))


def _evaluate(y_true: np.ndarray, probabilities: np.ndarray) -> dict[str, float | int | None]:
    predicted = (probabilities >= 0.5).astype(int)
    true_positive = int(((predicted == 1) & (y_true == 1)).sum())
    false_positive = int(((predicted == 1) & (y_true == 0)).sum())
    false_negative = int(((predicted == 0) & (y_true == 1)).sum())
    accuracy = float((predicted == y_true).mean())
    precision = true_positive / (true_positive + false_positive) if (true_positive + false_positive) else 0.0
    recall = true_positive / (true_positive + false_negative) if (true_positive + false_negative) else 0.0
    f1 = 2 * precision * recall / (precision + recall) if (precision + recall) else 0.0
    auc = _auc(y_true, probabilities)

    return {
        "roc_auc": round(auc, 4) if auc is not None else None,
        "accuracy": round(accuracy, 4),
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "f1": round(f1, 4),
    }


def _stratified_split(y: np.ndarray, rng: np.random.Generator, test_size: float = 0.2) -> tuple[np.ndarray, np.ndarray]:
    train_indices: list[int] = []
    test_indices: list[int] = []

    for label in (0, 1):
        indices = np.where(y == label)[0]
        rng.shuffle(indices)
        test_count = max(1, int(round(len(indices) * test_size)))
        if len(indices) - test_count < 1:
            test_count = max(0, len(indices) - 1)
        test_indices.extend(indices[:test_count].tolist())
        train_indices.extend(indices[test_count:].tolist())

    return np.asarray(train_indices, dtype=int), np.asarray(test_indices, dtype=int)


def _fallback(rfm: list[dict[str, Any]], note: str) -> dict[str, Any]:
    frame = [dict(row) for row in rfm if row["frequency"] > 0]
    if not frame:
        return {
            "method": "heuristic",
            "metrics": {},
            "threshold": 0.40,
            "at_risk": [],
            "distribution": {"tinggi": 0, "sedang": 0, "rendah": 0},
            "customers_total": 0,
            "note": note,
        }

    for row in frame:
        recency = float(row["recency_days"])
        frequency = float(row["frequency"])
        recency_component = 1.0 / (1.0 + np.exp(-(recency - 60.0) / 18.0))
        frequency_component = 1.0 / (1.0 + frequency / 3.0)
        row["probability"] = float(np.clip(0.78 * recency_component + 0.22 * frequency_component, 0.02, 0.98))
        row["risk"] = _risk(row["probability"])

    rows = []
    for row in sorted(frame, key=lambda item: -item["probability"])[:20]:
        rows.append(
            {
                "nama": str(row.get("nama", "Pelanggan")),
                "kode": str(row.get("kode_pelanggan", "-")),
                "recency_days": int(row["recency_days"]),
                "frequency": int(row["frequency"]),
                "monetary": int(row["monetary"]),
                "probability": round(float(row["probability"]) * 100, 1),
                "risk": str(row["risk"]),
                "reasons": _reasons(row),
            }
        )

    distribution = {
        "tinggi": sum(1 for row in frame if row["risk"] == "tinggi"),
        "sedang": sum(1 for row in frame if row["risk"] == "sedang"),
        "rendah": sum(1 for row in frame if row["risk"] == "rendah"),
    }

    registry.save_model(
        "churn",
        {"method": "heuristic"},
        {"label": "Churn Prediction", "method": "heuristic", "customers": len(frame)},
    )

    return {
        "method": "heuristic",
        "metrics": {},
        "threshold": 0.40,
        "at_risk": rows,
        "distribution": distribution,
        "customers_total": len(frame),
        "note": note,
    }


def _train_logistic(rfm: list[dict[str, Any]], orders: list[dict[str, Any]], snapshots: list[dict[str, Any]]) -> dict[str, Any]:
    x = np.array([[float(row[feature]) for feature in FEATURES] for row in snapshots], dtype=float)
    y = np.array([int(row["churn"]) for row in snapshots], dtype=int)

    mean = x.mean(axis=0)
    std = x.std(axis=0)
    std[std == 0] = 1.0
    scaled = (x - mean) / std

    rng = np.random.default_rng(settings.random_seed)
    train_indices, test_indices = _stratified_split(y, rng)
    if len(train_indices) == 0 or len(test_indices) == 0:
        raise ValueError("Split evaluasi churn kosong.")

    weights = _fit_logistic(scaled[train_indices], y[train_indices])
    probabilities = _predict(scaled[test_indices], weights)
    metrics = _evaluate(y[test_indices], probabilities)
    metrics["samples"] = len(snapshots)

    # Latih ulang memakai seluruh snapshot setelah evaluasi.
    weights = _fit_logistic(scaled, y)

    now = max(row["tanggal"] for row in orders)
    current = [row for row in _customer_features(orders, now) if row["frequency"] > 0]
    current_x = np.array([[float(row[feature]) for feature in FEATURES] for row in current], dtype=float)
    current_probabilities = _predict((current_x - mean) / std, weights)

    names = {int(row["pelanggan_id"]): row for row in rfm}
    rows = []
    for index, row in enumerate(current):
        customer = names.get(int(row["pelanggan_id"]), {})
        probability = float(current_probabilities[index])
        rows.append(
            {
                "nama": str(customer.get("nama", "Pelanggan")),
                "kode": str(customer.get("kode_pelanggan", "-")),
                "recency_days": int(row["recency_days"]),
                "frequency": int(row["frequency"]),
                "monetary": int(row["monetary"]),
                "probability": round(probability * 100, 1),
                "risk": _risk(probability),
                "reasons": _reasons(row),
            }
        )

    rows.sort(key=lambda item: -item["probability"])
    rows = rows[:20]

    all_risks = [_risk(float(probability)) for probability in current_probabilities]
    distribution = {
        "tinggi": all_risks.count("tinggi"),
        "sedang": all_risks.count("sedang"),
        "rendah": all_risks.count("rendah"),
    }

    registry.save_model(
        "churn",
        {
            "method": "logistic_regression",
            "features": FEATURES,
            "mean": mean.tolist(),
            "std": std.tolist(),
            "weights": weights.tolist(),
        },
        {
            "label": "Churn Prediction",
            "method": "logistic_regression",
            "metrics": metrics,
            "samples": len(snapshots),
            "customers": len(current),
        },
    )

    return {
        "method": "logistic_regression",
        "metrics": metrics,
        "threshold": 0.50,
        "at_risk": rows,
        "distribution": distribution,
        "customers_total": len(current),
        "note": "Regresi logistik (NumPy) dengan snapshot bulanan: fitur dihitung sampai cutoff, label 60 hari berikutnya.",
    }


def train_churn(rfm: list[dict[str, Any]], orders: list[dict[str, Any]]) -> dict[str, Any]:
    snapshots = _training_snapshots(orders)
    if len(snapshots) < 40 or len({row["churn"] for row in snapshots}) < 2:
        return _fallback(
            rfm,
            "Data historis belum cukup untuk melatih classifier churn; dipakai skor heuristik berbasis recency dan frekuensi.",
        )

    positives = sum(int(row["churn"]) for row in snapshots)
    negatives = len(snapshots) - positives
    if min(positives, negatives) < 3:
        return _fallback(
            rfm,
            "Jumlah contoh churn/non-churn belum seimbang untuk evaluasi classifier; dipakai skor heuristik.",
        )

    try:
        return _train_logistic(rfm, orders, snapshots)
    except Exception as exc:  # noqa: BLE001 - fallback harus tetap tampil
        return _fallback(
            rfm,
            f"Regresi logistik tidak dapat dijalankan ({exc.__class__.__name__}); dipakai skor heuristik.",
        )
