from __future__ import annotations

from typing import Any

import numpy as np

from .. import registry
from ..config import settings

COLORS = ["#059669", "#2563eb", "#d97706", "#ea580c", "#64748b"]
LABELS_BY_K = {
    2: ["Juara", "Pasif"],
    3: ["Juara", "Loyal", "Pasif"],
    4: ["Juara", "Loyal", "Potensial", "Pasif"],
    5: ["Juara", "Loyal", "Potensial", "Berisiko", "Pasif"],
}


def _summary(frame: list[dict[str, Any]], labels: list[str], names: list[str]) -> list[dict[str, Any]]:
    total_revenue = max(1.0, sum(float(row["monetary"]) for row in frame))
    summary = []

    for index, name in enumerate(names):
        subset = [row for row, label in zip(frame, labels) if label == name]
        if not subset:
            continue
        summary.append(
            {
                "label": name,
                "count": len(subset),
                "avg_recency": round(float(np.mean([row["recency_days"] for row in subset])), 1),
                "avg_frequency": round(float(np.mean([row["frequency"] for row in subset])), 1),
                "avg_monetary": int(round(float(np.mean([row["monetary"] for row in subset])))),
                "revenue_share": round(sum(float(row["monetary"]) for row in subset) / total_revenue * 100, 1),
                "color": COLORS[index % len(COLORS)],
            }
        )

    return summary


def _rules(rfm: list[dict[str, Any]], note: str) -> dict[str, Any]:
    frame = [dict(row) for row in rfm if row["frequency"] > 0]
    if not frame:
        return {
            "method": "rfm_rules",
            "k": 0,
            "silhouette": None,
            "summary": [],
            "customers": [],
            "chart": {"x_label": "Frekuensi", "y_label": "Kebaruan", "points": []},
            "note": "Belum ada pelanggan dengan pesanan.",
        }

    def label(row: dict[str, Any]) -> str:
        if row["recency_days"] <= 30 and row["frequency"] >= 3:
            return "Juara"
        if row["recency_days"] <= 60:
            return "Loyal"
        if row["frequency"] >= 2:
            return "Potensial"
        if row["recency_days"] <= 120:
            return "Berisiko"
        return "Pasif"

    labels = [label(row) for row in frame]
    names = [name for name in ["Juara", "Loyal", "Potensial", "Berisiko", "Pasif"] if name in labels]
    summary = _summary(frame, labels, names)

    max_frequency = max(1.0, max(float(row["frequency"]) for row in frame))
    max_recency = max(1.0, max(float(row["recency_days"]) for row in frame))
    customers = []
    for row, segment in sorted(zip(frame, labels), key=lambda item: (item[0]["recency_days"], -item[0]["frequency"])):
        customers.append(
            {
                "nama": str(row.get("nama", "Pelanggan")),
                "kode": str(row.get("kode_pelanggan", "-")),
                "segmen": segment,
                "recency_days": int(row["recency_days"]),
                "frequency": int(row["frequency"]),
                "monetary": int(row["monetary"]),
                "x": round(float(row["frequency"]) / max_frequency, 4),
                "y": round(1.0 - float(row["recency_days"]) / max_recency, 4),
            }
        )

    registry.save_model(
        "segmentation",
        {"method": "rfm_rules"},
        {"label": "Customer Segmentation", "method": "rfm_rules", "customers": len(frame)},
    )

    return {
        "method": "rfm_rules",
        "k": len(names),
        "silhouette": None,
        "summary": summary,
        "customers": customers,
        "chart": {"x_label": "Frekuensi", "y_label": "Kebaruan", "points": customers},
        "note": note,
    }


def _kmeans_plus_plus(x: np.ndarray, k: int, rng: np.random.Generator) -> np.ndarray:
    n = x.shape[0]
    centers = [x[int(rng.integers(n))]]
    for _ in range(1, k):
        distances = np.min(
            ((x[:, None, :] - np.asarray(centers)[None, :, :]) ** 2).sum(axis=2),
            axis=1,
        )
        total = float(distances.sum())
        if total <= 0:
            centers.append(x[int(rng.integers(n))])
        else:
            centers.append(x[int(rng.choice(n, p=distances / total))])
    return np.asarray(centers, dtype=float)


def _kmeans(x: np.ndarray, k: int, rng: np.random.Generator, n_init: int = 12, max_iter: int = 150) -> dict[str, Any]:
    best: dict[str, Any] | None = None

    for _ in range(n_init):
        centers = _kmeans_plus_plus(x, k, rng)

        for _ in range(max_iter):
            distances = ((x[:, None, :] - centers[None, :, :]) ** 2).sum(axis=2)
            labels = distances.argmin(axis=1)
            new_centers = centers.copy()
            for index in range(k):
                members = x[labels == index]
                if len(members):
                    new_centers[index] = members.mean(axis=0)
                else:
                    new_centers[index] = x[int(rng.integers(x.shape[0]))]
            shift = float(((new_centers - centers) ** 2).sum())
            centers = new_centers
            if shift <= 1e-7:
                break

        distances = ((x[:, None, :] - centers[None, :, :]) ** 2).sum(axis=2)
        labels = distances.argmin(axis=1)
        inertia = float(distances.min(axis=1).sum())
        if best is None or inertia < best["inertia"]:
            best = {"centers": centers, "labels": labels.copy(), "inertia": inertia}

    if best is None:
        raise RuntimeError("KMeans tidak menghasilkan cluster.")

    return best


def _silhouette(x: np.ndarray, labels: np.ndarray) -> float:
    n = x.shape[0]
    unique = np.unique(labels)
    if len(unique) < 2 or len(unique) >= n:
        return -1.0

    distances = np.sqrt(((x[:, None, :] - x[None, :, :]) ** 2).sum(axis=2))
    scores = []
    for index in range(n):
        own = labels == labels[index]
        own_count = int(own.sum())
        if own_count <= 1:
            scores.append(0.0)
            continue
        a = float(distances[index, own].sum() / (own_count - 1))
        b = min(float(distances[index, labels == cluster].mean()) for cluster in unique if cluster != labels[index])
        denominator = max(a, b)
        scores.append((b - a) / denominator if denominator > 0 else 0.0)

    return float(np.mean(scores))


def _pca2(x: np.ndarray) -> np.ndarray:
    centered = x - x.mean(axis=0)
    u, singular, _ = np.linalg.svd(centered, full_matrices=False)
    coordinates = u[:, :2] * singular[:2]
    if coordinates.shape[1] < 2:
        coordinates = np.column_stack([coordinates[:, 0], np.zeros(len(coordinates))])
    return coordinates


def _rank_pct(values: np.ndarray) -> np.ndarray:
    order = np.argsort(np.argsort(values))
    return (order + 1.0) / len(values)


def segment_customers(rfm: list[dict[str, Any]]) -> dict[str, Any]:
    frame = [dict(row) for row in rfm if row["frequency"] > 0]
    if len(frame) < 6:
        return _rules(
            rfm,
            "Pelanggan dengan pesanan belum cukup untuk KMeans; segmentasi memakai aturan RFM.",
        )

    matrix = np.array(
        [
            [
                float(np.log1p(row["monetary"])),
                float(row["frequency"]),
                float(min(row["recency_days"], 365)),
            ]
            for row in frame
        ],
        dtype=float,
    )

    if np.unique(matrix, axis=0).shape[0] < 4:
        return _rules(rfm, "Variasi RFM terlalu seragam untuk KMeans; segmentasi memakai aturan RFM.")

    mean = matrix.mean(axis=0)
    std = matrix.std(axis=0)
    std[std == 0] = 1.0
    scaled = (matrix - mean) / std

    rng = np.random.default_rng(settings.random_seed)
    best: dict[str, Any] | None = None
    max_k = min(5, len(frame) - 1)

    for k in range(2, max_k + 1):
        result = _kmeans(scaled, k, rng)
        if len(np.unique(result["labels"])) < 2:
            continue
        score = _silhouette(scaled, result["labels"])
        if best is None or score > best["score"]:
            best = {**result, "k": k, "score": score}

    if best is None:
        return _rules(rfm, "KMeans tidak menemukan cluster yang stabil; segmentasi memakai aturan RFM.")

    labels = best["labels"]
    k = int(best["k"])
    coordinates = _pca2(scaled)

    cluster_values: dict[int, dict[str, list[float]]] = {}
    for index, row in enumerate(frame):
        cluster = int(labels[index])
        bucket = cluster_values.setdefault(cluster, {"monetary": [], "frequency": [], "recency": []})
        bucket["monetary"].append(float(row["monetary"]))
        bucket["frequency"].append(float(row["frequency"]))
        bucket["recency"].append(float(row["recency_days"]))

    clusters = list(cluster_values.keys())
    monetary_scores = np.array([np.mean(cluster_values[c]["monetary"]) for c in clusters])
    frequency_scores = np.array([np.mean(cluster_values[c]["frequency"]) for c in clusters])
    recency_scores = np.array([np.mean(cluster_values[c]["recency"]) for c in clusters])
    composite = _rank_pct(monetary_scores) + _rank_pct(frequency_scores) + (1.0 - _rank_pct(recency_scores))

    ordered_clusters = [clusters[index] for index in np.argsort(-composite)]
    names = LABELS_BY_K.get(k, [f"Segmen {index + 1}" for index in range(k)])
    mapping = {cluster: names[index] for index, cluster in enumerate(ordered_clusters)}
    segment_labels = [mapping[int(label)] for label in labels]

    summary = _summary(frame, segment_labels, names)

    customers = []
    for index, row in enumerate(frame):
        row["cluster"] = int(labels[index])
        row["segmen"] = segment_labels[index]
        row["x"] = coordinates[index, 0]
        row["y"] = coordinates[index, 1]

    for row in sorted(frame, key=lambda item: (item["cluster"], -item["monetary"])):
        customers.append(
            {
                "nama": str(row.get("nama", "Pelanggan")),
                "kode": str(row.get("kode_pelanggan", "-")),
                "segmen": str(row["segmen"]),
                "recency_days": int(row["recency_days"]),
                "frequency": int(row["frequency"]),
                "monetary": int(row["monetary"]),
                "x": round(float(row["x"]), 5),
                "y": round(float(row["y"]), 5),
            }
        )

    registry.save_model(
        "segmentation",
        {
            "method": "kmeans",
            "mean": mean.tolist(),
            "std": std.tolist(),
            "centers": best["centers"].tolist(),
            "mapping": mapping,
        },
        {
            "label": "Customer Segmentation",
            "method": "kmeans",
            "k": k,
            "silhouette": round(float(best["score"]), 4),
            "customers": len(frame),
        },
    )

    return {
        "method": "kmeans",
        "k": k,
        "silhouette": round(float(best["score"]), 4),
        "summary": summary,
        "customers": customers,
        "chart": {"x_label": "Komponen PCA 1", "y_label": "Komponen PCA 2", "points": customers},
        "note": "KMeans (NumPy) pada fitur RFM yang distandardisasi, divisualisasikan dengan PCA 2 dimensi.",
    }
