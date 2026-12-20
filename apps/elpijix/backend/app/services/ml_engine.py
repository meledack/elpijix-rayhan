"""Four-pillar machine-learning engine for the E-LPG Rayhan dashboard.

Pillars
-------
1. Multi-horizon demand/cashflow forecasting (RandomForest + GradientBoosting + Ridge).
2. Smart expense/income category prediction (custom TF-IDF words/chars + LinearSVC).
3. Hoarding / anomaly detection (IsolationForest + robust statistical rules).
4. Distribution persona clustering (KMeans + PCA) and what-if target projection.

The engine is deliberately pandas-free. Everything is built on numpy, scipy
sparse matrices and scikit-learn estimators. When the operating system blocks
scikit-learn's unsigned compiled extensions (for example Smart App Control),
the same API is served by :mod:`app.services.ml_fallback` on pure NumPy.
"""

from __future__ import annotations

import math
import re
import threading
from calendar import monthrange
from collections import Counter
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta, timezone
from typing import Any

import numpy as np
from scipy import sparse

try:  # scikit-learn's compiled wheels can be blocked by OS code-integrity policy.
    from sklearn.cluster import KMeans
    from sklearn.decomposition import PCA
    from sklearn.ensemble import GradientBoostingRegressor, IsolationForest, RandomForestRegressor
    from sklearn.linear_model import Ridge
    from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
    from sklearn.pipeline import make_pipeline
    from sklearn.preprocessing import StandardScaler
    from sklearn.svm import LinearSVC

    ML_BACKEND = "scikit-learn"
except Exception:  # pragma: no cover - depends on the host security policy
    from .ml_fallback import (
        KMeans,
        LinearSVC,
        PCA,
        GradientBoostingRegressor,
        IsolationForest,
        RandomForestRegressor,
        Ridge,
        StandardScaler,
        make_pipeline,
        mean_absolute_error,
        mean_squared_error,
        r2_score,
    )

    ML_BACKEND = "numpy-fallback"
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..config import settings
from ..models import (
    EXPENSE_CATEGORIES,
    INCOME_CATEGORIES,
    Transaction,
    category_for_variant,
)
from .common import TZ, day_start, infer_category, last_n_days, local_now, month_bounds, to_local

MODEL_VERSION = 1
BILLION = 1_000_000_000.0
HOLDOUT_DAYS = 21
FEATURE_NAMES = (
    "lag_1",
    "lag_7",
    "lag_14",
    "roll_mean_7",
    "roll_mean_14",
    "roll_std_7",
    "dow_sin",
    "dow_cos",
    "weekend",
    "payday",
    "month_edge",
)
MONTHS_ID = (
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "Mei",
    "Jun",
    "Jul",
    "Agu",
    "Sep",
    "Okt",
    "Nov",
    "Des",
)
DRIVER_MAP = {
    "lag_1": ("Tren harian", "Pergerakan kas kemarin masih menjadi sinyal terkuat hari ini."),
    "lag_7": ("Pola mingguan", "Ritme penjualan tujuh hari sebelumnya membentuk pola pekan ini."),
    "lag_14": ("Siklus dua minggu", "Siklus distribusi dua mingguan masih terasa pada permintaan."),
    "roll_mean_7": ("Rata-rata tujuh hari", "Rata-rata penjualan seminggu terakhir menjaga stabilitas proyeksi."),
    "roll_mean_14": ("Rata-rata dua minggu", "Tren dua minggu meredam lonjakan harian yang sesaat."),
    "roll_std_7": ("Volatilitas operasional", "Variasi penjualan seminggu terakhir memengaruhi rentang prediksi."),
    "dow_sin": ("Hari dalam minggu", "Hari tertentu memiliki permintaan tabung yang berbeda."),
    "dow_cos": ("Hari dalam minggu", "Hari tertentu memiliki permintaan tabung yang berbeda."),
    "weekend": ("Akhir pekan", "Pembelian rumah tangga meningkat pada Sabtu dan Minggu."),
    "payday": ("Hari gajian", "Tanggal muda mendorong pembelian tabung dan pelunasan."),
    "month_edge": ("Awal & akhir bulan", "Perubahan bulan memengaruhi penebusan LO dan stok."),
}


def _label(day: date) -> str:
    return f"{day.day:02d} {MONTHS_ID[day.month - 1]}"


def _round(value: float, digits: int = 2) -> float:
    return float(round(float(value), digits))


def _safe_float(value: float | np.floating | None) -> float:
    if value is None or not math.isfinite(float(value)):
        return 0.0
    return float(value)


def _softmax(values: np.ndarray) -> np.ndarray:
    shifted = values - np.max(values)
    exp = np.exp(shifted)
    total = exp.sum()
    if total <= 0:
        return np.ones_like(values) / max(1, len(values))
    return exp / total


def _date_range(start: date, end: date) -> list[date]:
    days = (end - start).days
    return [start + timedelta(days=offset) for offset in range(days + 1)]


def _local_date(value: datetime) -> date:
    return to_local(value).date()


def _daily_series(
    db: Session,
    tx_type: str,
    end: date,
    days: int,
    exclude_anomalies: bool = True,
) -> tuple[list[date], np.ndarray]:
    start = end - timedelta(days=days - 1)
    start_dt = datetime.combine(start, time.min, tzinfo=TZ).astimezone(timezone.utc)
    end_dt = datetime.combine(end + timedelta(days=1), time.min, tzinfo=TZ).astimezone(timezone.utc)
    statement = select(Transaction.transaction_date, Transaction.amount).where(
        Transaction.type == tx_type,
        Transaction.transaction_date >= start_dt,
        Transaction.transaction_date < end_dt,
    )
    if exclude_anomalies:
        statement = statement.where(Transaction.is_anomaly.is_(False))
    buckets = {start + timedelta(days=offset): 0.0 for offset in range(days)}
    for transaction_date, amount in db.execute(statement).all():
        key = _local_date(transaction_date)
        if key in buckets:
            buckets[key] += float(amount)
    dates = list(buckets.keys())
    return dates, np.array([buckets[day] for day in dates], dtype=float)


def _net_series(income: np.ndarray, expense: np.ndarray) -> np.ndarray:
    return income - expense


def _features_for_index(values: np.ndarray, dates: list[date], index: int) -> list[float]:
    lags = []
    for lag in (1, 7, 14):
        lags.append(float(values[index - lag]) if index - lag >= 0 else 0.0)
    window7 = values[max(0, index - 7) : index]
    window14 = values[max(0, index - 14) : index]
    roll7 = float(np.mean(window7)) if len(window7) else 0.0
    roll14 = float(np.mean(window14)) if len(window14) else 0.0
    std7 = float(np.std(window7)) if len(window7) else 0.0
    day = dates[index]
    dow = day.weekday()
    return lags + [
        roll7,
        roll14,
        std7,
        math.sin(2 * math.pi * dow / 7),
        math.cos(2 * math.pi * dow / 7),
        1.0 if dow >= 5 else 0.0,
        1.0 if day.day >= 25 or day.day <= 3 else 0.0,
        1.0 if day.day <= 5 or day.day >= 27 else 0.0,
    ]


def _matrix(values: np.ndarray, dates: list[date]) -> tuple[np.ndarray, np.ndarray]:
    rows: list[list[float]] = []
    targets: list[float] = []
    for index in range(14, len(values)):
        rows.append(_features_for_index(values, dates, index))
        targets.append(float(values[index]))
    return np.asarray(rows, dtype=float), np.asarray(targets, dtype=float)


@dataclass
class ForecastResult:
    metric: str
    points: list[dict[str, Any]]
    metrics: dict[str, float]
    weights: dict[str, float]
    predicted_total: float
    average_daily: float

    def as_dict(self) -> dict[str, Any]:
        return {
            "metric": self.metric,
            "predicted_total": _round(self.predicted_total),
            "average_daily": _round(self.average_daily),
            "points": self.points,
            "metrics": {key: _round(value, 4) for key, value in self.metrics.items()},
            "weights": {key: _round(value, 4) for key, value in self.weights.items()},
            "model_version": MODEL_VERSION,
        }


def _new_estimators() -> dict[str, Any]:
    return {
        "Random Forest": RandomForestRegressor(
            n_estimators=160,
            max_depth=12,
            min_samples_leaf=2,
            random_state=42,
            n_jobs=1,
        ),
        "Gradient Boosting": GradientBoostingRegressor(
            n_estimators=140,
            learning_rate=0.05,
            max_depth=3,
            subsample=0.9,
            random_state=42,
        ),
        "Ridge": make_pipeline(StandardScaler(), Ridge(alpha=1.8)),
    }


def _fit_ensemble(values: np.ndarray, dates: list[date], metric: str) -> ForecastResult:
    x_all, y_all = _matrix(values, dates)
    if len(values) == 0 or len(dates) == 0 or float(np.max(np.abs(values))) <= 0.0:
        # Zero-data / completely flat ledger: never train on constant zeros,
        # because r2_score([0, ...], [0, ...]) artificially returns 1.0.
        base_day = dates[-1] if dates else local_now().date()
        points = []
        for step in range(1, 31):
            day = base_day + timedelta(days=step)
            points.append(
                {
                    "label": _label(day),
                    "date": day.isoformat(),
                    "predicted": 0.0,
                    "lower": 0.0,
                    "upper": 0.0,
                }
            )
        return ForecastResult(
            metric=metric,
            points=points,
            metrics={"r2": 0.0, "mae": 0.0, "rmse": 0.0},
            weights={"Random Forest": 0.34, "Gradient Boosting": 0.33, "Ridge": 0.33},
            predicted_total=0.0,
            average_daily=0.0,
        )
    if len(y_all) < 30:
        # Deterministic fallback for extremely small datasets, still fully modelled.
        average = float(np.mean(values)) if len(values) else 0.0
        points = []
        for step in range(1, 31):
            day = dates[-1] + timedelta(days=step)
            points.append(
                {
                    "label": _label(day),
                    "date": day.isoformat(),
                    "predicted": _round(max(0.0, average)),
                    "lower": _round(max(0.0, average * 0.8)),
                    "upper": _round(max(0.0, average * 1.2)),
                }
            )
        return ForecastResult(
            metric=metric,
            points=points,
            metrics={"r2": 0.0, "mae": 0.0, "rmse": 0.0},
            weights={"Random Forest": 0.34, "Gradient Boosting": 0.33, "Ridge": 0.33},
            predicted_total=sum(point["predicted"] for point in points),
            average_daily=average,
        )

    split = max(30, len(y_all) - HOLDOUT_DAYS)
    x_train, y_train = x_all[:split], y_all[:split]
    x_hold, y_hold = x_all[split:], y_all[split:]
    holdout_predictions: dict[str, np.ndarray] = {}
    holdout_mae: dict[str, float] = {}
    for name, estimator in _new_estimators().items():
        estimator.fit(x_train, y_train)
        prediction = estimator.predict(x_hold)
        holdout_predictions[name] = prediction
        holdout_mae[name] = max(1.0, float(mean_absolute_error(y_hold, prediction)))
    inverse = np.array([1.0 / holdout_mae[name] for name in holdout_predictions], dtype=float)
    weights_array = inverse / inverse.sum()
    weights = {name: float(weight) for name, weight in zip(holdout_predictions, weights_array)}
    ensemble_hold = sum(holdout_predictions[name] * weights[name] for name in holdout_predictions)
    r2 = (
        _safe_float(r2_score(y_hold, ensemble_hold))
        if len(y_hold) > 1 and float(np.var(y_hold)) > 0.0
        else 0.0
    )
    metrics = {
        "r2": r2,
        "mae": _safe_float(mean_absolute_error(y_hold, ensemble_hold)),
        "rmse": _safe_float(math.sqrt(mean_squared_error(y_hold, ensemble_hold))),
    }
    residual_std = float(np.std(y_hold - ensemble_hold)) if len(y_hold) else 0.0

    full_estimators = _new_estimators()
    for estimator in full_estimators.values():
        estimator.fit(x_all, y_all)
    future_values = list(float(value) for value in values)
    future_dates = list(dates)
    points: list[dict[str, Any]] = []
    for step in range(1, 31):
        forecast_date = dates[-1] + timedelta(days=step)
        future_dates.append(forecast_date)
        features = _features_for_index(np.array(future_values), future_dates, len(future_values))
        row = np.asarray([features], dtype=float)
        prediction = sum(
            float(estimator.predict(row)[0]) * weights[name]
            for name, estimator in full_estimators.items()
        )
        if metric != "net":
            prediction = max(0.0, prediction)
        future_values.append(prediction)
        spread = residual_std * math.sqrt(step) * 1.2816
        points.append(
            {
                "label": _label(forecast_date),
                "date": forecast_date.isoformat(),
                "predicted": _round(prediction),
                "lower": _round(max(0.0, prediction - spread) if metric != "net" else prediction - spread),
                "upper": _round(max(0.0, prediction + spread) if metric != "net" else prediction + spread),
            }
        )
    return ForecastResult(
        metric=metric,
        points=points,
        metrics=metrics,
        weights=weights,
        predicted_total=sum(point["predicted"] for point in points),
        average_daily=float(np.mean([point["predicted"] for point in points])),
    )


# ---------------------------------------------------------------------------
# Category intelligence: custom TF-IDF + LinearSVC
# ---------------------------------------------------------------------------


def _words(text: str) -> list[str]:
    tokens = re.findall(r"[a-z0-9]+", text.lower())
    return tokens


def _word_ngrams(tokens: list[str]) -> list[str]:
    grams = [f"w:{token}" for token in tokens]
    grams.extend(f"b:{tokens[i]}_{tokens[i + 1]}" for i in range(len(tokens) - 1))
    return grams


def _char_ngrams(text: str) -> list[str]:
    compact = re.sub(r"\s+", " ", text.lower()).strip()
    grams: list[str] = []
    for n in (3, 4, 5):
        for index in range(max(0, len(compact) - n + 1)):
            grams.append(f"c{n}:{compact[index:index + n]}")
    return grams


class TfidfEncoder:
    """Sparse word + character TF-IDF with L2 normalization."""

    def __init__(self, max_word_features: int = 1600, max_char_features: int = 2200) -> None:
        self.max_word_features = max_word_features
        self.max_char_features = max_char_features
        self.word_vocab: dict[str, int] = {}
        self.char_vocab: dict[str, int] = {}
        self.word_idf: np.ndarray = np.array([])
        self.char_idf: np.ndarray = np.array([])
        self.fitted = False

    def _raw(self, text: str) -> tuple[list[str], list[str]]:
        return _word_ngrams(_words(text)), _char_ngrams(text)

    def fit(self, texts: list[str]) -> "TfidfEncoder":
        word_df: Counter[str] = Counter()
        char_df: Counter[str] = Counter()
        for text in texts:
            words, chars = self._raw(text)
            word_df.update(set(words))
            char_df.update(set(chars))
        word_terms = [term for term, _ in word_df.most_common(self.max_word_features)]
        char_terms = [term for term, _ in char_df.most_common(self.max_char_features)]
        self.word_vocab = {term: index for index, term in enumerate(word_terms)}
        self.char_vocab = {term: index for index, term in enumerate(char_terms)}
        total = max(1, len(texts))
        self.word_idf = np.array(
            [math.log((1 + total) / (1 + word_df[term])) + 1.0 for term in word_terms],
            dtype=float,
        )
        self.char_idf = np.array(
            [math.log((1 + total) / (1 + char_df[term])) + 1.0 for term in char_terms],
            dtype=float,
        )
        self.fitted = True
        return self

    def transform(self, texts: list[str]) -> sparse.csr_matrix:
        if not self.fitted:
            raise RuntimeError("TF-IDF encoder belum dilatih.")
        rows: list[int] = []
        cols: list[int] = []
        data: list[float] = []
        for row_index, text in enumerate(texts):
            words, chars = self._raw(text)
            word_counts = Counter(term for term in words if term in self.word_vocab)
            char_counts = Counter(term for term in chars if term in self.char_vocab)
            word_total = sum(word_counts.values()) or 1
            char_total = sum(char_counts.values()) or 1
            for term, count in word_counts.items():
                column = self.word_vocab[term]
                rows.append(row_index)
                cols.append(column)
                data.append((count / word_total) * self.word_idf[column])
            for term, count in char_counts.items():
                column = len(self.word_vocab) + self.char_vocab[term]
                rows.append(row_index)
                cols.append(column)
                data.append((count / char_total) * self.char_idf[self.char_vocab[term]])
        matrix = sparse.csr_matrix(
            (data, (rows, cols)),
            shape=(len(texts), len(self.word_vocab) + len(self.char_vocab)),
            dtype=float,
        )
        norms = np.sqrt(matrix.multiply(matrix).sum(axis=1)).A1
        norms[norms == 0] = 1.0
        return sparse.diags(1.0 / norms).dot(matrix).tocsr()


def guess_variant(text: str) -> str:
    lowered = text.lower()
    if any(token in lowered for token in ("bright", "5.5", "5,5", "magenta")):
        return "Bright Gas 5.5 kg"
    if any(token in lowered for token in ("12kg", "12 kg", "elpiji 12", "tabung 12")):
        return "Elpiji 12 kg"
    if any(token in lowered for token in ("melon", "3kg", "3 kg", "subsidi")):
        return "LPG 3 kg (Melon)"
    return "Non-Tabung / Operasional"


def guess_type(text: str) -> str:
    lowered = text.lower()
    expense_tokens = (
        "beli",
        "bayar",
        "pengeluaran",
        "bbm",
        "solar",
        "upah",
        "seal",
        "perawatan",
        "retribusi",
        "penebusan",
        "lo ",
        "sppbe",
        "bongkar",
        "muat",
        "kompresor",
        "darurat",
    )
    if any(token in lowered for token in expense_tokens):
        return "expense"
    return "income"


class CategoryModel:
    def __init__(self) -> None:
        self.encoder = TfidfEncoder()
        self.classifier: LinearSVC | None = None
        self.classes: list[str] = []
        self.fitted = False

    def fit(self, texts: list[str], labels: list[str]) -> "CategoryModel":
        counts = Counter(labels)
        keep = {label for label, count in counts.items() if count >= 2}
        samples = [(text, label) for text, label in zip(texts, labels) if label in keep]
        unique = sorted({label for _, label in samples})
        if len(samples) < 8 or len(unique) < 2:
            self.fitted = False
            return self
        self.encoder.fit([text for text, _ in samples])
        matrix = self.encoder.transform([text for text, _ in samples])
        self.classifier = LinearSVC(C=1.1, max_iter=6000, class_weight="balanced", random_state=42)
        self.classifier.fit(matrix, [label for _, label in samples])
        self.classes = list(self.classifier.classes_)
        self.fitted = True
        return self

    def predict(self, text: str) -> tuple[str, float, list[dict[str, Any]]]:
        fallback_type = guess_type(text)
        fallback_variant = guess_variant(text)
        fallback = infer_category(text, fallback_type, fallback_variant)
        if not self.fitted or self.classifier is None:
            return fallback, 0.52, [{"category": fallback, "confidence": 0.52}]
        matrix = self.encoder.transform([text])
        scores = np.asarray(self.classifier.decision_function(matrix)).reshape(-1)
        probabilities = _softmax(scores * 1.35)
        order = np.argsort(probabilities)[::-1]
        best_index = int(order[0])
        category = self.classes[best_index]
        confidence = float(probabilities[best_index])
        keyword_category = infer_category(text, fallback_type, fallback_variant)
        keyword_hit = keyword_category != "Operasional Armada & BBM Truk" or any(
            token in text.lower() for token in ("bbm", "truk", "armada", "solar")
        )
        if keyword_hit and confidence < 0.58:
            category = keyword_category
            confidence = max(confidence, 0.71)
        alternatives = [
            {"category": self.classes[int(index)], "confidence": _round(float(probabilities[int(index)]), 4)}
            for index in order[:3]
        ]
        if category not in {item["category"] for item in alternatives}:
            alternatives = [{"category": category, "confidence": _round(confidence, 4)}] + alternatives[:2]
        return category, confidence, alternatives


# ---------------------------------------------------------------------------
# Anomaly pillar
# ---------------------------------------------------------------------------


def _severity(score: float) -> str:
    if score >= 0.9:
        return "critical"
    if score >= 0.75:
        return "high"
    if score >= 0.6:
        return "medium"
    return "low"


def _anomaly_reason(
    row: Transaction,
    amount_ratio: float,
    robust_z: float,
    qty_threshold: float,
) -> str:
    local_hour = to_local(row.transaction_date).hour
    if row.cylinder_qty and row.cylinder_qty >= max(60, qty_threshold):
        return (
            f"Volume {row.cylinder_qty} tabung dalam satu transaksi jauh di atas pola "
            "harian. Indikasi pembelian tidak wajar / penimbunan."
        )
    if robust_z >= 3.5:
        return (
            f"Nominal Rp {row.amount:,.0f} berada {robust_z:.1f} simpangan di atas "
            f"rata-rata kategori {row.category}. Perlu verifikasi dokumen."
        )
    if local_hour < 6 or local_hour > 21:
        return (
            f"Transaksi tercatat pukul {local_hour:02d}:00 WIB, di luar jam operasional "
            "pangkalan. Periksa otorisasi pencatatan."
        )
    if amount_ratio >= 2.8:
        return (
            f"Nilai transaksi {amount_ratio:.1f} kali lipat rata-rata kategori. "
            "Kombinasi nominal dan waktu menyimpang dari pola distribusi normal."
        )
    return "Kombinasi nominal, volume, dan waktu menyimpang dari pola distribusi normal."


@dataclass
class AnomalyScan:
    flagged: int
    active: int
    total: int


def scan_anomalies(db: Session) -> AnomalyScan:
    rows = db.execute(select(Transaction).order_by(Transaction.transaction_date.asc())).scalars().all()
    if not rows:
        return AnomalyScan(0, 0, 0)
    amounts = np.array([float(row.amount) for row in rows])
    categories = [row.category for row in rows]
    category_amounts: dict[str, list[float]] = {}
    for row in rows:
        category_amounts.setdefault(row.category, []).append(float(row.amount))
    category_median = {key: float(np.median(values)) for key, values in category_amounts.items()}
    category_mad = {
        key: float(np.median(np.abs(np.array(values) - np.median(values)))) or 1.0
        for key, values in category_amounts.items()
    }
    qty_values = np.array([float(row.cylinder_qty) for row in rows])
    qty_threshold = float(np.quantile(qty_values, 0.97)) if len(qty_values) else 0.0
    matrix_rows: list[list[float]] = []
    ratios: list[float] = []
    z_scores: list[float] = []
    for row in rows:
        local_dt = to_local(row.transaction_date)
        median = category_median.get(row.category, float(np.median(amounts)))
        mad = category_mad.get(row.category, 1.0)
        ratio = float(row.amount) / max(1.0, median)
        z = abs(float(row.amount) - median) / (1.4826 * max(1.0, mad))
        ratios.append(ratio)
        z_scores.append(z)
        matrix_rows.append(
            [
                math.log1p(float(row.amount)),
                float(row.cylinder_qty),
                float(local_dt.hour),
                float(local_dt.weekday()),
                1.0 if local_dt.weekday() >= 5 else 0.0,
                ratio,
                min(z, 25.0),
                math.log1p(float(row.cylinder_qty) + 1),
                1.0 if row.type == "expense" else 0.0,
            ]
        )
    matrix = np.asarray(matrix_rows, dtype=float)
    detector = IsolationForest(
        n_estimators=220,
        contamination=0.035,
        random_state=42,
        n_jobs=1,
    )
    detector.fit(matrix)
    raw = -detector.score_samples(matrix)
    span = float(raw.max() - raw.min()) or 1.0
    scores = (raw - raw.min()) / span
    threshold = max(0.62, float(np.quantile(scores, 0.95)))
    flagged = 0
    for index, row in enumerate(rows):
        score = float(scores[index])
        robust_z = z_scores[index]
        ratio = ratios[index]
        rule_flag = (
            (row.cylinder_qty >= max(60, qty_threshold) and row.cylinder_qty > 0)
            or robust_z >= 4.4
            or (ratio >= 4.2 and row.amount >= 1_500_000)
            or (row.source == "seed" and row.is_anomaly)
        )
        is_flagged = score >= threshold or rule_flag
        if row.is_anomaly_reviewed:
            continue
        if is_flagged:
            row.is_anomaly = True
            row.anomaly_score = max(score, 0.62 if rule_flag else score, 0.9 if rule_flag else 0.0)
            row.anomaly_reason = _anomaly_reason(row, ratio, robust_z, qty_threshold)
            flagged += 1
        else:
            row.is_anomaly = False
            row.anomaly_score = score
            row.anomaly_reason = None
    db.commit()
    active = db.execute(
        select(func.count(Transaction.id)).where(
            Transaction.is_anomaly.is_(True), Transaction.is_anomaly_reviewed.is_(False)
        )
    ).scalar_one()
    total = db.execute(
        select(func.count(Transaction.id)).where(Transaction.is_anomaly.is_(True))
    ).scalar_one()
    return AnomalyScan(flagged=flagged, active=int(active), total=int(total))


# ---------------------------------------------------------------------------
# Persona pillar
# ---------------------------------------------------------------------------


def _persona(db: Session, end: date, days: int) -> dict[str, Any]:
    dates, income = _daily_series(db, "income", end, days, exclude_anomalies=False)
    _, expense = _daily_series(db, "expense", end, days, exclude_anomalies=False)
    if float(np.sum(income) + np.sum(expense)) <= 0.0:
        return {
            "label": "Belum Ada Data",
            "description": (
                "Belum ada transaksi tercatat. Pola persona akan muncul setelah "
                "transaksi pertama masuk."
            ),
            "points": [],
            "clusters": [],
        }
    counts_statement = (
        select(Transaction.transaction_date, func.count(Transaction.id), func.coalesce(func.sum(Transaction.cylinder_qty), 0))
        .where(
            Transaction.transaction_date
            >= datetime.combine(dates[0], time.min, tzinfo=TZ).astimezone(timezone.utc)
        )
        .group_by(Transaction.transaction_date)
    )
    counts = {_local_date(row[0]): (int(row[1]), int(row[2])) for row in db.execute(counts_statement).all()}
    features: list[list[float]] = []
    for index, day in enumerate(dates):
        count, qty = counts.get(day, (0, 0))
        features.append(
            [
                income[index],
                expense[index],
                income[index] - expense[index],
                float(count),
                float(qty),
                1.0 if day.weekday() >= 5 else 0.0,
            ]
        )
    matrix = np.asarray(features, dtype=float)
    if len(matrix) < 6:
        return {
            "label": "Operasional Seimbang",
            "description": "Data masih bertumbuh. Pola perilaku akan muncul setelah lebih banyak transaksi.",
            "points": [],
            "clusters": [],
        }
    scaled = StandardScaler().fit_transform(matrix)
    components = 2 if len(matrix) >= 4 else 1
    pca = PCA(n_components=components, random_state=42)
    coordinates = pca.fit_transform(scaled)
    if coordinates.shape[1] == 1:
        coordinates = np.column_stack([coordinates[:, 0], np.zeros(len(coordinates))])
    cluster_count = max(2, min(4, len(matrix) // 35 + 2))
    kmeans = KMeans(n_clusters=cluster_count, random_state=42, n_init=10)
    assignments = kmeans.fit_predict(scaled)
    cluster_stats: list[dict[str, Any]] = []
    for cluster in range(cluster_count):
        mask = assignments == cluster
        subset = matrix[mask]
        cluster_stats.append(
            {
                "id": cluster,
                "count": int(mask.sum()),
                "avg_income": _round(float(subset[:, 0].mean())),
                "avg_expense": _round(float(subset[:, 1].mean())),
                "avg_qty": _round(float(subset[:, 4].mean()), 1),
                "avg_count": _round(float(subset[:, 3].mean()), 1),
            }
        )
    qty_ranked = sorted(cluster_stats, key=lambda item: item["avg_qty"], reverse=True)
    income_ranked = sorted(cluster_stats, key=lambda item: item["avg_income"], reverse=True)
    labels: dict[int, str] = {}
    if qty_ranked:
        labels[qty_ranked[0]["id"]] = "Volume Distribusi Tinggi"
    if income_ranked:
        labels.setdefault(income_ranked[0]["id"], "Pendapatan Puncak")
    for item in cluster_stats:
        labels.setdefault(item["id"], "Operasional Seimbang" if item["avg_qty"] > 0 else "Hari Tenang")
    for item in cluster_stats:
        item["label"] = labels[item["id"]]
    points = []
    for index, day in enumerate(dates):
        cluster = int(assignments[index])
        points.append(
            {
                "date": day.isoformat(),
                "x": _round(float(coordinates[index, 0]), 4),
                "y": _round(float(coordinates[index, 1]), 4),
                "cluster": cluster,
                "label": labels[cluster],
            }
        )
    last_window = assignments[-14:]
    dominant = int(np.bincount(last_window, minlength=cluster_count).argmax())
    dominant_label = labels[dominant]
    total_income = float(income.sum())
    total_expense = float(expense.sum())
    ratio = total_expense / total_income if total_income else 1.0
    if dominant_label == "Volume Distribusi Tinggi":
        description = "Volume tabung tinggi dengan ritme pengiriman padat. Jaga rasio stok isi dan kosong."
    elif dominant_label == "Pendapatan Puncak":
        description = "Pendapatan terkonsentrasi pada hari ramai. Manfaatkan momentum untuk menambah stok melon."
    elif ratio < 0.55:
        description = "Margin operasional sehat. Arus kas mampu menyerap kenaikan harga LO berikutnya."
    elif ratio > 0.9:
        description = "Biaya operasional hampir menyamai pendapatan. Prioritaskan efisiensi armada dan upah."
    else:
        description = "Ritme distribusi seimbang dengan ruang perbaikan pada efisiensi biaya operasional."
    return {
        "label": dominant_label,
        "description": description,
        "points": points,
        "clusters": cluster_stats,
    }


# ---------------------------------------------------------------------------
# Bundle / cache
# ---------------------------------------------------------------------------


@dataclass
class MlBundle:
    fingerprint: tuple
    trained_at: datetime
    transaction_count: int
    anomaly_count: int
    data_available: bool
    expense_forecast: ForecastResult
    income_forecast: ForecastResult
    net_forecast: ForecastResult
    expense_metrics: dict[str, float]
    income_metrics: dict[str, float]
    drivers: list[dict[str, Any]]
    persona: dict[str, Any]
    category_model: CategoryModel
    last_scan: AnomalyScan = field(default_factory=lambda: AnomalyScan(0, 0, 0))


_LOCK = threading.Lock()
_BUNDLE: MlBundle | None = None


def _fingerprint(db: Session) -> tuple:
    count = db.execute(select(func.count(Transaction.id))).scalar_one()
    anomaly_count = db.execute(
        select(func.count(Transaction.id)).where(Transaction.is_anomaly.is_(True))
    ).scalar_one()
    latest = db.execute(select(func.max(Transaction.id))).scalar_one() or 0
    return (settings.database_url, local_now().date().isoformat(), int(count), int(anomaly_count), int(latest))


def _train_category_model(db: Session) -> CategoryModel:
    rows = db.execute(select(Transaction.title, Transaction.category)).all()
    texts = [f"{title}" for title, _ in rows]
    labels = [category for _, category in rows]
    model = CategoryModel()
    model.fit(texts, labels)
    return model


def _drivers(db: Session, end: date) -> list[dict[str, Any]]:
    _, expense = _daily_series(db, "expense", end, settings.seed_days, exclude_anomalies=True)
    if len(expense) == 0 or float(np.max(np.abs(expense))) <= 0.0:
        return []
    dates = _date_range(end - timedelta(days=settings.seed_days - 1), end)
    x_all, y_all = _matrix(expense, dates)
    if len(y_all) < 30:
        return []
    estimator = RandomForestRegressor(
        n_estimators=180, max_depth=10, min_samples_leaf=2, random_state=42, n_jobs=1
    )
    estimator.fit(x_all, y_all)
    importances = estimator.feature_importances_
    aggregated: dict[str, float] = {}
    for name, importance in zip(FEATURE_NAMES, importances):
        label, _ = DRIVER_MAP[name]
        aggregated[label] = aggregated.get(label, 0.0) + float(importance)
    total = sum(aggregated.values()) or 1.0
    ordered = sorted(aggregated.items(), key=lambda item: item[1], reverse=True)[:5]
    description_map = {label: description for label, description in DRIVER_MAP.values()}
    return [
        {
            "label": label,
            "weight": _round(value / total * 100, 1),
            "description": description_map.get(label, "Faktor permintaan yang terdeteksi dari riwayat transaksi."),
        }
        for label, value in ordered
    ]


def build_bundle(db: Session, force: bool = False, scan: bool = True) -> MlBundle:
    global _BUNDLE
    fingerprint = _fingerprint(db)
    with _LOCK:
        if not force and _BUNDLE is not None and _BUNDLE.fingerprint == fingerprint:
            return _BUNDLE
    scan_result = scan_anomalies(db) if scan else AnomalyScan(0, 0, 0)
    if scan:
        fingerprint = _fingerprint(db)
    end = local_now().date()
    dates, expense = _daily_series(db, "expense", end, settings.seed_days, exclude_anomalies=True)
    _, income = _daily_series(db, "income", end, settings.seed_days, exclude_anomalies=True)
    net = _net_series(income, expense)
    expense_forecast = _fit_ensemble(expense, dates, "expense")
    income_forecast = _fit_ensemble(income, dates, "income")
    net_forecast = _fit_ensemble(net, dates, "net")
    category_model = _train_category_model(db)
    transaction_count = int(fingerprint[2])
    bundle = MlBundle(
        fingerprint=fingerprint,
        trained_at=datetime.now(timezone.utc),
        transaction_count=transaction_count,
        anomaly_count=int(fingerprint[3]),
        data_available=transaction_count > 0,
        expense_forecast=expense_forecast,
        income_forecast=income_forecast,
        net_forecast=net_forecast,
        expense_metrics=expense_forecast.metrics,
        income_metrics=income_forecast.metrics,
        drivers=_drivers(db, end),
        persona=_persona(db, end, settings.seed_days),
        category_model=category_model,
        last_scan=scan_result,
    )
    with _LOCK:
        _BUNDLE = bundle
    return bundle


def invalidate_bundle() -> None:
    global _BUNDLE
    with _LOCK:
        _BUNDLE = None


def predict_category(text: str) -> dict[str, Any]:
    db_bundle = _BUNDLE
    if db_bundle is None:
        from ..database import SessionLocal

        with SessionLocal() as db:
            db_bundle = build_bundle(db, scan=False)
    category, confidence, alternatives = db_bundle.category_model.predict(text)
    if category in EXPENSE_CATEGORIES:
        tx_type = "expense"
    elif category in INCOME_CATEGORIES:
        tx_type = "income"
    else:
        tx_type = guess_type(text)
    return {
        "category": category,
        "type": tx_type,
        "confidence": _round(confidence, 4),
        "alternatives": alternatives,
    }


def forecast_payload(horizon: int) -> dict[str, Any]:
    bundle = _require_bundle()
    horizon = max(1, min(30, int(horizon)))

    def slice_series(result: ForecastResult) -> dict[str, Any]:
        payload = result.as_dict()
        payload["points"] = payload["points"][:horizon]
        payload["predicted_total"] = _round(sum(point["predicted"] for point in payload["points"]))
        payload["average_daily"] = _round(
            sum(point["predicted"] for point in payload["points"]) / max(1, len(payload["points"]))
        )
        return payload

    return {
        "horizon": horizon,
        "generated_at": bundle.trained_at,
        "expense": slice_series(bundle.expense_forecast),
        "income": slice_series(bundle.income_forecast),
        "net": slice_series(bundle.net_forecast),
        "note": "Baseline bersih: transaksi yang ditandai anomali tidak dipakai untuk melatih proyeksi agar satu lonjakan tidak merusak pola.",
    }


def timeline_payload(db: Session, days: int = 14, horizon: int = 7) -> list[dict[str, Any]]:
    """Continuous actual -> forecast timeline for a single, gap-free chart.

    The last historical actual point and the first forecast point share the same
    date and the same anchor value, so any chart drawn from this array is one
    continuous curve with no visual break.
    """
    today = local_now().date()
    points: list[dict[str, Any]] = []
    for day in last_n_days(today, days):
        start = day_start(day)
        end = day_start(day + timedelta(days=1))
        total = db.execute(
            select(func.coalesce(func.sum(Transaction.amount), 0.0)).where(
                Transaction.type == "expense",
                Transaction.is_anomaly.is_(False),
                Transaction.transaction_date >= start,
                Transaction.transaction_date < end,
            )
        ).scalar_one()
        points.append(
            {
                "date": day.isoformat(),
                "label": _label(day),
                "kind": "actual",
                "actual": _round(float(total), 2),
                "predicted": None,
                "lower": None,
                "upper": None,
            }
        )
    anchor = points[-1]["actual"] if points else 0.0
    points.append(
        {
            "date": today.isoformat(),
            "label": _label(today),
            "kind": "forecast",
            "actual": anchor,
            "predicted": anchor,
            "lower": anchor,
            "upper": anchor,
        }
    )
    for item in forecast_payload(horizon)["expense"]["points"]:
        points.append(
            {
                "date": item["date"],
                "label": item["label"],
                "kind": "forecast",
                "actual": None,
                "predicted": item["predicted"],
                "lower": item["lower"],
                "upper": item["upper"],
            }
        )
    return points


def insights_payload() -> dict[str, Any]:
    bundle = _require_bundle()
    forecast_7 = forecast_payload(7)
    forecast_30 = forecast_payload(30)
    return {
        "model_version": MODEL_VERSION,
        "trained_at": bundle.trained_at,
        "transaction_count": bundle.transaction_count,
        "anomaly_count": bundle.anomaly_count,
        "data_available": bundle.data_available,
        "expense_metrics": {key: _round(value, 4) for key, value in bundle.expense_metrics.items()},
        "income_metrics": {key: _round(value, 4) for key, value in bundle.income_metrics.items()},
        "drivers": bundle.drivers,
        "persona": bundle.persona,
        "forecast_7": forecast_7["expense"],
        "forecast_30": forecast_30["expense"],
        "next_day_expense": forecast_30["expense"]["points"][0]["predicted"],
    }


def _require_bundle() -> MlBundle:
    if _BUNDLE is None:
        from ..database import SessionLocal

        with SessionLocal() as db:
            return build_bundle(db, scan=False)
    return _BUNDLE


def anomaly_payloads(db: Session, include_reviewed: bool = True) -> dict[str, Any]:
    statement = select(Transaction).order_by(Transaction.anomaly_score.desc(), Transaction.transaction_date.desc())
    if not include_reviewed:
        statement = statement.where(Transaction.is_anomaly_reviewed.is_(False))
    statement = statement.where(Transaction.is_anomaly.is_(True))
    rows = db.execute(statement).scalars().all()
    active = sum(1 for row in rows if not row.is_anomaly_reviewed)
    items = []
    for row in rows:
        score = max(0.0, min(1.0, float(row.anomaly_score)))
        items.append(
            {
                "id": row.id,
                "title": row.title,
                "amount": row.amount,
                "type": row.type,
                "category": row.category,
                "cylinder_variant": row.cylinder_variant,
                "cylinder_qty": row.cylinder_qty,
                "transaction_date": row.transaction_date,
                "anomaly_score": _round(score, 3),
                "anomaly_reason": row.anomaly_reason,
                "severity": _severity(score),
                "is_reviewed": row.is_anomaly_reviewed,
                "user_name": row.user.full_name if row.user else None,
            }
        )
    return {
        "items": items,
        "active_count": active,
        "total_flagged": len(items),
    }


def what_if_payload(db: Session, savings_percent: float, extra_volume_percent: float, months: int) -> dict[str, Any]:
    from ..models import SavingsGoal

    end = local_now().date()
    start = end - timedelta(days=89)
    totals = db.execute(
        select(Transaction.type, func.coalesce(func.sum(Transaction.amount), 0.0))
        .where(
            Transaction.transaction_date
            >= datetime.combine(start, time.min, tzinfo=TZ).astimezone(timezone.utc)
        )
        .group_by(Transaction.type)
    ).all()
    totals_map = {tx_type: float(total) for tx_type, total in totals}
    monthly_income = totals_map.get("income", 0.0) / 3.0
    monthly_expense = totals_map.get("expense", 0.0) / 3.0
    all_time_income = float(
        db.execute(
            select(func.coalesce(func.sum(Transaction.amount), 0.0)).where(Transaction.type == "income")
        ).scalar_one()
    )
    all_time_expense = float(
        db.execute(
            select(func.coalesce(func.sum(Transaction.amount), 0.0)).where(Transaction.type == "expense")
        ).scalar_one()
    )
    balance = all_time_income - all_time_expense
    baseline_net = monthly_income - monthly_expense
    scenario_income = monthly_income * (1 + extra_volume_percent / 100.0)
    scenario_variable_cost = monthly_expense * (1 + extra_volume_percent / 200.0)
    scenario_expense = scenario_variable_cost * (1 - savings_percent / 100.0)
    scenario_net = scenario_income - scenario_expense
    today = local_now().date()
    baseline_trajectory = []
    scenario_trajectory = []
    scenario_balance = balance
    baseline_balance = balance
    for month_index in range(0, months + 1):
        anchor = date(today.year, today.month, 1)
        month_anchor = month_index
        year = anchor.year + (anchor.month - 1 + month_anchor) // 12
        month = (anchor.month - 1 + month_anchor) % 12 + 1
        label = f"{MONTHS_ID[month - 1]} {year}"
        if month_index == 0:
            baseline_trajectory.append({"month": label, "value": _round(balance)})
            scenario_trajectory.append({"month": label, "value": _round(balance)})
            continue
        baseline_balance += baseline_net
        scenario_balance += scenario_net
        baseline_trajectory.append({"month": label, "value": _round(baseline_balance)})
        scenario_trajectory.append({"month": label, "value": _round(scenario_balance)})
    goals = db.execute(select(SavingsGoal).order_by(SavingsGoal.target_amount.asc())).scalars().all()
    goal_payloads = []
    for goal in goals:
        remaining = max(0.0, goal.target_amount - goal.current_amount)
        baseline_months = (
            max(1, math.ceil(remaining / baseline_net)) if baseline_net > 0 and remaining > 0 else (0 if remaining == 0 else None)
        )
        scenario_months = (
            max(1, math.ceil(remaining / scenario_net)) if scenario_net > 0 and remaining > 0 else (0 if remaining == 0 else None)
        )
        baseline_date = _add_months(today, baseline_months) if baseline_months is not None else None
        scenario_date = _add_months(today, scenario_months) if scenario_months is not None else None
        accelerated = (
            (baseline_date - scenario_date).days if baseline_date and scenario_date and baseline_date > scenario_date else 0
        )
        goal_payloads.append(
            {
                "id": goal.id,
                "name": goal.name,
                "target_amount": goal.target_amount,
                "current_amount": goal.current_amount,
                "baseline_months": baseline_months,
                "scenario_months": scenario_months,
                "baseline_date": baseline_date.isoformat() if baseline_date else None,
                "scenario_date": scenario_date.isoformat() if scenario_date else None,
                "accelerated_days": accelerated,
            }
        )
    if scenario_net > baseline_net:
        summary = (
            f"Dengan menekan biaya operasional {savings_percent:.0f}% dan menambah volume "
            f"{extra_volume_percent:.0f}%, arus kas bersih naik Rp "
            f"{scenario_net - baseline_net:,.0f} per bulan. Target modal tercapai lebih cepat."
        )
    else:
        summary = (
            "Skenario ini belum memperbaiki arus kas bersih. Kurangi biaya tetap atau naikkan "
            "margin per tabung sebelum menambah volume distribusi."
        )
    return {
        "months": months,
        "baseline_monthly_net": _round(baseline_net),
        "scenario_monthly_net": _round(scenario_net),
        "cumulative_extra_profit": _round(max(0.0, scenario_net - baseline_net) * months),
        "baseline_trajectory": baseline_trajectory,
        "scenario_trajectory": scenario_trajectory,
        "goals": goal_payloads,
        "summary": summary,
    }


def _add_months(anchor: date, months: int | None) -> date | None:
    if months is None:
        return None
    if months == 0:
        return anchor
    index = anchor.year * 12 + anchor.month - 1 + months
    year = index // 12
    month = index % 12 + 1
    day = min(anchor.day, monthrange(year, month)[1])
    return date(year, month, day)


def ml_snapshot_for_chat(db: Session) -> dict[str, Any]:
    """Compact forecast summary used by LISA without leaking technical jargon."""
    payload = forecast_payload(7)
    expense = payload["expense"]
    return {
        "total_expense": expense["predicted_total"],
        "average_daily": expense["average_daily"],
        "points": [
            {"label": point["label"], "value": point["predicted"]}
            for point in expense["points"]
        ],
    }
