from __future__ import annotations

import hashlib
import math
import re
import threading
import time
import unicodedata
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from typing import Any

import joblib
import numpy as np
from sklearn.ensemble import GradientBoostingRegressor, IsolationForest, RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import LinearSVC
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..config import settings
from ..constants import EXPENSE_CATEGORIES, INCOME_CATEGORIES
from ..ml_corpus import EXPENSE_CORPUS, INCOME_CORPUS
from ..models import SavingsGoal, Transaction, User, utcnow
from ..schemas import SimulateRequest

MODEL_VERSION = 6

FEATURE_COLUMNS: list[str] = [
    "dow_sin",
    "dow_cos",
    "dom_sin",
    "dom_cos",
    "is_weekend",
    "is_payday",
    "rolling_3d_mean",
    "rolling_7d_mean",
    "rolling_14d_mean",
    "rolling_7d_std",
    "rolling_14d_max",
    "ema_7",
    "lag_1",
    "lag_2",
    "lag_3",
    "lag_7",
    "lag_14",
]

FEATURE_LABELS: dict[str, str] = {
    "dow_sin": "Pola hari dalam minggu",
    "dow_cos": "Pola hari dalam minggu (kosinus)",
    "dom_sin": "Pola tanggal dalam bulan",
    "dom_cos": "Pola tanggal dalam bulan (kosinus)",
    "is_weekend": "Kebiasaan akhir pekan",
    "is_payday": "Jendela gajian (tanggal 25-5)",
    "rolling_3d_mean": "Rata-rata 3 hari terakhir",
    "rolling_7d_mean": "Rata-rata 7 hari terakhir",
    "rolling_14d_mean": "Rata-rata 14 hari terakhir",
    "rolling_7d_std": "Volatilitas 7 hari",
    "rolling_14d_max": "Puncak pengeluaran 14 hari",
    "ema_7": "Tren eksponensial 7 hari",
    "lag_1": "Nilai kemarin",
    "lag_2": "Nilai 2 hari lalu",
    "lag_3": "Nilai 3 hari lalu",
    "lag_7": "Nilai 7 hari lalu",
    "lag_14": "Nilai 14 hari lalu",
}

PERSONAS: dict[str, dict[str, Any]] = {
    "Disciplined Wealth Builder": {
        "description": "Kamu konsisten menjaga pengeluaran dan menyisihkan tabungan di atas rata-rata.",
        "recommendations": [
            "Pertahankan rasio tabungan di atas 20% dan tinjau budget tiap awal bulan.",
            "Naikkan porsi investasi jangka panjang dari surplus kas yang stabil.",
            "Gunakan fitur What-If untuk mempercepat target terbesar berikutnya.",
        ],
    },
    "Weekend Lifestyle Spender": {
        "description": "Belanja hiburan dan gaya hidup terkonsentrasi di akhir pekan.",
        "recommendations": [
            "Tetapkan plafon hiburan akhir pekan per minggu sebelum keluar rumah.",
            "Alihkan satu akhir pekan per bulan ke aktivitas rendah biaya.",
            "Aktifkan alert 80% untuk kategori Hiburan dan Belanja.",
        ],
    },
    "Subscription & Utility Heavy": {
        "description": "Sebagian besar arus kas habis untuk langganan, tagihan, dan kewajiban tetap.",
        "recommendations": [
            "Audit semua langganan dan matikan yang tidak dipakai 30 hari terakhir.",
            "Negosiasikan paket internet/pulsa tahunan agar biaya bulanan turun.",
            "Sisihkan dana tagihan di awal bulan agar tidak menekan cashflow.",
        ],
    },
    "High-Volatility Impulse Buyer": {
        "description": "Pengeluaran besar spontan dan transaksi malam hari cukup sering terjadi.",
        "recommendations": [
            "Terapkan aturan tunggu 24 jam untuk pembelian di atas Rp 500.000.",
            "Aktifkan deteksi anomali dan tinjau Critical Alerts setiap minggu.",
            "Pecah budget belanja menjadi mingguan agar impulse lebih terkendali.",
        ],
    },
    "Balanced Planner": {
        "description": "Pola pengeluaranmu cukup seimbang dengan ruang perbaikan yang sehat.",
        "recommendations": [
            "Tentukan satu kategori prioritas untuk dipangkas 10% bulan depan.",
            "Naikkan target tabungan otomatis sedikit demi sedikit.",
            "Gunakan forecast 30 hari untuk mengantisipasi minggu terberat.",
        ],
    },
}


class MLDataError(ValueError):
    """Raised when a user does not have enough history to train real models."""


@dataclass
class DailySeries:
    dates: list[date]
    values: np.ndarray

    def __len__(self) -> int:  # pragma: no cover - trivial
        return len(self.values)

    @property
    def last_date(self) -> date:
        return self.dates[-1]


@dataclass
class ExpenseRecord:
    id: int
    title: str
    amount: float
    category: str
    payment_method: str
    moment: datetime
    source: str


def _safe_float(value: Any, default: float = 0.0) -> float:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return default
    if math.isnan(number) or math.isinf(number):
        return default
    return number


def _r2(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    if len(y_true) < 2:
        return 0.0
    value = r2_score(y_true, y_pred)
    return _safe_float(value, 0.0)


def _as_date(moment: datetime) -> date:
    return moment.date() if isinstance(moment, datetime) else moment


def _week_key(moment: datetime) -> str:
    iso = _as_date(moment).isocalendar()
    return f"{iso.year}-W{iso.week:02d}"


def _ema(values: np.ndarray, span: int) -> float:
    if len(values) == 0:
        return float("nan")
    alpha = 2.0 / (span + 1.0)
    current = float(values[0])
    for value in values[1:]:
        current = alpha * float(value) + (1.0 - alpha) * current
    return current


def _feature_row(dates: list[date], values: np.ndarray, index: int) -> list[float]:
    """Feature vector for ``index`` using only values strictly before that day."""
    moment = dates[index]
    history = values[:index]
    dow = moment.weekday()
    dom = moment.day

    def rolling_mean(window: int) -> float:
        if len(history) == 0:
            return float("nan")
        chunk = history[-window:]
        return float(np.mean(chunk))

    def rolling_std(window: int) -> float:
        if len(history) < 2:
            return float("nan")
        chunk = history[-window:]
        if len(chunk) < 2:
            return float("nan")
        return float(np.std(chunk, ddof=1))

    def rolling_max(window: int) -> float:
        if len(history) == 0:
            return float("nan")
        return float(np.max(history[-window:]))

    def lag(offset: int) -> float:
        if index < offset:
            return float("nan")
        return float(values[index - offset])

    return [
        math.sin(2 * math.pi * dow / 7.0),
        math.cos(2 * math.pi * dow / 7.0),
        math.sin(2 * math.pi * dom / 31.0),
        math.cos(2 * math.pi * dom / 31.0),
        1.0 if dow >= 5 else 0.0,
        1.0 if (dom >= 25 or dom <= 5) else 0.0,
        rolling_mean(3),
        rolling_mean(7),
        rolling_mean(14),
        rolling_std(7),
        rolling_max(14),
        _ema(history, 7) if len(history) else float("nan"),
        lag(1),
        lag(2),
        lag(3),
        lag(7),
        lag(14),
    ]


def _feature_matrix(series: DailySeries) -> np.ndarray:
    rows = [_feature_row(series.dates, series.values, index) for index in range(len(series.values))]
    return np.asarray(rows, dtype=float)


def _normalize_text(text: str) -> str:
    decomposed = unicodedata.normalize("NFKD", text.lower())
    return decomposed.encode("ascii", "ignore").decode("ascii")


WORD_PATTERN = re.compile(r"[a-z0-9]+")


def _ngrams(text: str) -> list[str]:
    normalized = _normalize_text(text)
    words = WORD_PATTERN.findall(normalized)
    grams: list[str] = []
    for index, word in enumerate(words):
        grams.append(f"w:{word}")
        if index + 1 < len(words):
            grams.append(f"w:{word} {words[index + 1]}")
    for word in words:
        padded = f" {word} "
        for width in (3, 4, 5):
            for offset in range(len(padded) - width + 1):
                grams.append(f"c:{padded[offset:offset + width]}")
    return grams


class TextSvmCategorizer:
    """TF-IDF (word + char n-grams) + LinearSVC with softmax calibration."""

    def __init__(self, temperature: float = 0.9) -> None:
        self.temperature = temperature
        self.vocabulary: dict[str, int] = {}
        self.idf: np.ndarray = np.zeros(0, dtype=float)
        self.model: LinearSVC | None = None
        self.classes_: list[str] = []

    def _transform(self, texts: list[str]) -> np.ndarray:
        matrix = np.zeros((len(texts), len(self.vocabulary)), dtype=np.float32)
        for row, text in enumerate(texts):
            counts: dict[int, int] = {}
            for gram in _ngrams(text):
                index = self.vocabulary.get(gram)
                if index is not None:
                    counts[index] = counts.get(index, 0) + 1
            for index, count in counts.items():
                matrix[row, index] = (1.0 + math.log(count)) * self.idf[index]
            norm = float(np.linalg.norm(matrix[row]))
            if norm > 0:
                matrix[row] /= norm
        return matrix

    def fit(self, texts: list[str], labels: list[str]) -> "TextSvmCategorizer":
        tokenized = [_ngrams(text) for text in texts]
        document_frequency: dict[str, int] = {}
        for grams in tokenized:
            for gram in set(grams):
                document_frequency[gram] = document_frequency.get(gram, 0) + 1
        self.vocabulary = {
            gram: index for index, gram in enumerate(sorted(document_frequency.keys()))
        }
        total = max(len(texts), 1)
        self.idf = np.asarray(
            [math.log((1.0 + total) / (1.0 + document_frequency[gram])) + 1.0 for gram in self.vocabulary],
            dtype=float,
        )
        matrix = self._transform(texts)
        self.model = LinearSVC(C=1.0, max_iter=6000, dual="auto")
        self.model.fit(matrix, labels)
        self.classes_ = [str(label) for label in self.model.classes_]
        return self

    def predict_proba(self, texts: list[str]) -> np.ndarray:
        if self.model is None:
            raise RuntimeError("Classifier belum dilatih.")
        scores = np.asarray(self.model.decision_function(self._transform(texts)), dtype=float)
        if scores.ndim == 1:
            scores = np.column_stack([-scores, scores])
        scores = scores / max(self.temperature, 1e-6)
        scores = scores - scores.max(axis=1, keepdims=True)
        probabilities = np.exp(scores)
        probabilities /= probabilities.sum(axis=1, keepdims=True)
        return probabilities


def _kmeans_fit(matrix: np.ndarray, clusters: int, seed: int = 42) -> tuple[np.ndarray, np.ndarray]:
    count = len(matrix)
    if clusters >= count:
        return np.arange(count), matrix.copy()
    rng = np.random.default_rng(seed)
    centers = [matrix[int(rng.integers(0, count))]]
    for _ in range(1, clusters):
        distances = np.min(
            np.stack([np.sum((matrix - center) ** 2, axis=1) for center in centers], axis=0),
            axis=0,
        )
        total = float(distances.sum())
        if total <= 0:
            centers.append(matrix[int(rng.integers(0, count))])
            continue
        centers.append(matrix[int(rng.choice(count, p=distances / total))])
    centroid_matrix = np.asarray(centers, dtype=float)
    labels = np.zeros(count, dtype=int)
    for _ in range(120):
        distances = np.stack(
            [np.sum((matrix - center) ** 2, axis=1) for center in centroid_matrix], axis=1
        )
        labels = np.argmin(distances, axis=1)
        updated = centroid_matrix.copy()
        for index in range(clusters):
            members = matrix[labels == index]
            if len(members):
                updated[index] = members.mean(axis=0)
        if np.allclose(updated, centroid_matrix, atol=1e-7):
            centroid_matrix = updated
            break
        centroid_matrix = updated
    return labels, centroid_matrix


def _pca_fit(matrix: np.ndarray, components: int = 2) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    mean = matrix.mean(axis=0)
    centered = matrix - mean
    _, _, vt = np.linalg.svd(centered, full_matrices=False)
    projection = vt[:components]
    coordinates = centered @ projection.T
    return coordinates, projection, mean


class FinanceMLEngine:
    """Four-pillar scikit-learn engine with per-user artifact persistence."""

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._cache: dict[int, dict[str, Any]] = {}

    # ------------------------------------------------------------------
    # Data preparation
    # ------------------------------------------------------------------
    @staticmethod
    def _fetch_rows(db: Session, user_id: int) -> list[Transaction]:
        rows = db.scalars(
            select(Transaction)
            .where(Transaction.user_id == user_id)
            .order_by(Transaction.transaction_date.asc())
        ).all()
        if not rows:
            raise MLDataError("Belum ada transaksi untuk melatih model ML.")
        return list(rows)

    @staticmethod
    def _date_bounds(rows: list[Transaction]) -> tuple[date, date]:
        dates = [_as_date(row.transaction_date) for row in rows]
        return min(dates), max(dates)

    @staticmethod
    def _daily_series(
        rows: list[Transaction],
        tx_type: str,
        start: date,
        end: date,
        exclude_anomalies: bool = False,
    ) -> DailySeries:
        totals: dict[date, float] = {}
        for row in rows:
            if row.type != tx_type:
                continue
            if exclude_anomalies and row.is_anomaly:
                continue
            day = _as_date(row.transaction_date)
            totals[day] = totals.get(day, 0.0) + float(row.amount)
        length = (end - start).days + 1
        dates = [start + timedelta(days=offset) for offset in range(length)]
        values = np.asarray([totals.get(day, 0.0) for day in dates], dtype=float)
        return DailySeries(dates=dates, values=values)

    @staticmethod
    def _expense_records(rows: list[Transaction]) -> list[ExpenseRecord]:
        return [
            ExpenseRecord(
                id=row.id,
                title=row.title,
                amount=float(row.amount),
                category=row.category,
                payment_method=row.payment_method,
                moment=row.transaction_date,
                source=row.source,
            )
            for row in rows
            if row.type == "expense"
        ]

    # ------------------------------------------------------------------
    # Forecasting pillar
    # ------------------------------------------------------------------
    def _train_target(self, series: DailySeries) -> dict[str, Any]:
        matrix = _feature_matrix(series)
        finite = np.isfinite(matrix).all(axis=1)
        X = matrix[finite]
        y = series.values[finite]

        if len(X) < 45:
            raise MLDataError(
                "Butuh minimal 45 hari data untuk melatih forecast. Tambahkan transaksi terlebih dahulu."
            )

        holdout = min(21, max(10, len(X) // 6))
        X_train, X_test = X[:-holdout], X[-holdout:]
        y_train, y_test = y[:-holdout], y[-holdout:]

        models: dict[str, Any] = {
            "rf": RandomForestRegressor(
                n_estimators=220,
                max_depth=10,
                min_samples_leaf=2,
                random_state=42,
                n_jobs=-1,
            ),
            "gb": GradientBoostingRegressor(
                n_estimators=180,
                learning_rate=0.05,
                max_depth=3,
                random_state=42,
            ),
            "ridge": make_pipeline(StandardScaler(), Ridge(alpha=1.0, random_state=42)),
        }

        metrics: dict[str, dict[str, float]] = {}
        predictions: dict[str, np.ndarray] = {}
        for name, model in models.items():
            model.fit(X_train, y_train)
            pred = np.clip(model.predict(X_test), 0, None)
            predictions[name] = pred
            metrics[name] = {
                "r2": round(_r2(y_test, pred), 4),
                "mae": round(float(mean_absolute_error(y_test, pred)), 2),
                "rmse": round(float(math.sqrt(mean_squared_error(y_test, pred))), 2),
            }

        raw_weights = np.array(
            [max(0.0, metrics[name]["r2"]) + 0.05 for name in models], dtype=float
        )
        weights = raw_weights / raw_weights.sum()

        ensemble_pred = np.zeros_like(y_test, dtype=float)
        for weight, name in zip(weights, models, strict=True):
            ensemble_pred += weight * predictions[name]
        residuals = y_test - ensemble_pred
        residual_std = float(np.std(residuals, ddof=1)) if len(residuals) > 2 else float(
            np.std(y_test)
        )

        importance = np.zeros(len(FEATURE_COLUMNS), dtype=float)
        for weight, name in zip(weights, models, strict=True):
            model = models[name]
            if hasattr(model, "feature_importances_"):
                values = np.asarray(model.feature_importances_, dtype=float)
            elif hasattr(model, "named_steps") and "ridge" in model.named_steps:
                values = np.abs(np.asarray(model.named_steps["ridge"].coef_, dtype=float)).ravel()
            else:
                values = np.zeros(len(FEATURE_COLUMNS), dtype=float)
            if values.size != len(FEATURE_COLUMNS):
                values = np.zeros(len(FEATURE_COLUMNS), dtype=float)
            total = values.sum()
            if total > 0:
                values = values / total
            importance += weight * values

        order = np.argsort(importance)[::-1]
        feature_importance = [
            {
                "feature": FEATURE_COLUMNS[i],
                "label": FEATURE_LABELS[FEATURE_COLUMNS[i]],
                "importance": round(float(importance[i]), 4),
                "percentage": round(float(importance[i] * 100), 2),
            }
            for i in order
            if importance[i] > 0
        ][:10]

        overall = {
            "r2": round(_r2(y_test, ensemble_pred), 4),
            "mae": round(float(mean_absolute_error(y_test, ensemble_pred)), 2),
            "rmse": round(float(math.sqrt(mean_squared_error(y_test, ensemble_pred))), 2),
        }

        return {
            "models": models,
            "weights": weights,
            "residual_std": residual_std,
            "metrics": overall,
            "component_metrics": metrics,
            "feature_importance": feature_importance,
            "holdout_days": holdout,
        }

    @staticmethod
    def _ensemble_predict(bundle: dict[str, Any], matrix: np.ndarray) -> np.ndarray:
        result = np.zeros(matrix.shape[0], dtype=float)
        for weight, model in zip(bundle["weights"], bundle["models"].values(), strict=True):
            result += weight * np.asarray(model.predict(matrix), dtype=float)
        return np.clip(result, 0, None)

    def _forecast_series(
        self, bundle: dict[str, Any], series: DailySeries, days: int = 30
    ) -> list[dict[str, Any]]:
        dates = list(series.dates)
        values = np.asarray(series.values, dtype=float).copy()
        rows: list[dict[str, Any]] = []
        std = bundle["residual_std"]

        for _ in range(days):
            next_date = dates[-1] + timedelta(days=1)
            dates.append(next_date)
            values = np.append(values, 0.0)
            feature = _feature_row(dates, values, len(values) - 1)
            row = np.asarray([feature], dtype=float)
            if not np.isfinite(row).all():
                row = np.nan_to_num(row, nan=0.0)
            prediction = float(self._ensemble_predict(bundle, row)[0])
            prediction = max(0.0, prediction)
            values[-1] = prediction
            rows.append(
                {
                    "date": next_date.strftime("%Y-%m-%d"),
                    "predicted": round(prediction, 2),
                    "lower_bound": round(max(0.0, prediction - 1.28 * std), 2),
                    "upper_bound": round(prediction + 1.28 * std, 2),
                }
            )
        return rows

    # ------------------------------------------------------------------
    # Anomaly pillar
    # ------------------------------------------------------------------
    def _train_anomaly(self, records: list[ExpenseRecord]) -> dict[str, Any]:
        if len(records) < 20:
            raise MLDataError("Butuh minimal 20 transaksi pengeluaran untuk deteksi anomali.")

        categories = sorted(EXPENSE_CATEGORIES)
        category_codes = {name: i for i, name in enumerate(categories)}
        amounts = np.asarray([record.amount for record in records], dtype=float)
        global_median = float(np.median(amounts))

        medians: dict[str, float] = {}
        mads: dict[str, float] = {}
        for category in categories:
            group = np.asarray(
                [record.amount for record in records if record.category == category], dtype=float
            )
            if len(group) == 0:
                continue
            median = float(np.median(group))
            mad = float(np.median(np.abs(group - median)))
            medians[category] = median
            mads[category] = mad if mad > 0 else max(median * 0.25, 1.0)

        def vector(record: ExpenseRecord) -> list[float]:
            code = category_codes.get(record.category, -1)
            median = float(medians.get(record.category, global_median))
            ratio = record.amount / median if median > 0 else 1.0
            return [
                math.log1p(max(0.0, record.amount)),
                float(code),
                float(record.moment.hour),
                float(record.moment.weekday()),
                float(ratio),
            ]

        matrix = np.asarray([vector(record) for record in records], dtype=float)

        contamination = min(0.05, max(0.012, 6.0 / len(records)))
        isolation = IsolationForest(
            n_estimators=220,
            contamination=contamination,
            random_state=42,
            n_jobs=-1,
        )
        isolation.fit(matrix)
        raw_scores = -isolation.score_samples(matrix)
        low, high = float(raw_scores.min()), float(raw_scores.max())
        normalized = (raw_scores - low) / (high - low + 1e-9)

        z_scores = []
        for record in records:
            median = float(medians.get(record.category, global_median))
            mad = float(mads.get(record.category, max(global_median * 0.25, 1.0)))
            z_scores.append(0.6745 * (record.amount - median) / mad if mad > 0 else 0.0)
        z_array = np.asarray(z_scores, dtype=float)
        z_normalized = np.clip(np.abs(z_array) / 6.0, 0, 1)
        combined = 0.6 * normalized + 0.4 * z_normalized
        threshold = max(0.55, float(np.quantile(combined, 0.965)))

        return {
            "model": isolation,
            "category_codes": category_codes,
            "medians": {key: float(value) for key, value in medians.items()},
            "mads": mads,
            "global_median": global_median,
            "score_low": low,
            "score_high": high,
            "threshold": threshold,
            "contamination": contamination,
        }

    def _score_anomaly(
        self, bundle: dict[str, Any], amount: float, category: str, moment: datetime
    ) -> tuple[bool, float, str]:
        code = bundle["category_codes"].get(category, -1)
        median = float(bundle["medians"].get(category, bundle["global_median"]))
        ratio = amount / median if median > 0 else 1.0
        row = np.array(
            [
                [
                    math.log1p(max(0.0, amount)),
                    float(code),
                    float(moment.hour),
                    float(moment.weekday()),
                    float(ratio),
                ]
            ],
            dtype=float,
        )
        raw = float(-bundle["model"].score_samples(row)[0])
        normalized = (raw - bundle["score_low"]) / (
            bundle["score_high"] - bundle["score_low"] + 1e-9
        )
        normalized = float(np.clip(normalized, 0, 1))

        mad = float(bundle["mads"].get(category, max(median * 0.25, 1.0)))
        z = 0.6745 * (amount - median) / mad if mad > 0 else 0.0
        z_normalized = float(np.clip(abs(z) / 6.0, 0, 1))
        combined = 0.6 * normalized + 0.4 * z_normalized
        combined = float(np.clip(combined, 0, 1))

        large_enough = amount >= max(100_000.0, median * 1.6)
        is_anomaly = bool(combined >= bundle["threshold"] and large_enough)

        if is_anomaly:
            if median > 0 and ratio >= 2.0:
                reason = (
                    "Pengeluaran Rp {:,} pada kategori {} {:.1f}x lebih tinggi dari median "
                    "historis kategori ini (Rp {:,})."
                ).format(int(amount), category, ratio, int(median))
            elif abs(z) >= 3.5:
                reason = (
                    "Nilai Rp {:,} menyimpang {:.1f} standar deviasi dari pola kategori {} "
                    "(modified z-score {:.2f})."
                ).format(int(amount), abs(z) / 0.6745, category, z)
            else:
                reason = (
                    "Pola transaksi Rp {:,} pada kategori {} tidak biasa dibanding riwayat "
                    "180 hari terakhir."
                ).format(int(amount), category)
            if moment.hour >= 22 or moment.hour <= 4:
                reason += " Transaksi terjadi larut malam."
        else:
            reason = ""

        return is_anomaly, round(combined, 4), reason

    # ------------------------------------------------------------------
    # NLP categorization pillar
    # ------------------------------------------------------------------
    @staticmethod
    def _text_pipeline() -> Any:
        return TextSvmCategorizer()

    def _train_categorizer(
        self, rows: list[Transaction], tx_type: str
    ) -> dict[str, Any]:
        corpus = EXPENSE_CORPUS if tx_type == "expense" else INCOME_CORPUS
        texts: list[str] = []
        labels: list[str] = []
        for category, phrases in corpus.items():
            for phrase in phrases:
                texts.append(phrase)
                labels.append(category)

        for row in rows:
            if row.type == tx_type and row.category in corpus:
                texts.append(str(row.title))
                labels.append(str(row.category))

        if len(set(labels)) < 2:
            raise MLDataError("Korpus kategori belum cukup untuk melatih model NLP.")

        pipeline = self._text_pipeline()
        pipeline.fit(texts, labels)
        return {"model": pipeline, "classes": list(pipeline.classes_)}

    def _predict_category(
        self, bundle: dict[str, Any], title: str, tx_type: str
    ) -> dict[str, Any]:
        allowed = set(EXPENSE_CATEGORIES if tx_type == "expense" else INCOME_CATEGORIES)
        probabilities = bundle["model"].predict_proba([title.strip().lower()])[0]
        classes = bundle["classes"]
        candidates = [
            {"category": category, "confidence": round(float(score), 4)}
            for category, score in zip(classes, probabilities, strict=True)
            if category in allowed
        ]
        candidates.sort(key=lambda item: item["confidence"], reverse=True)
        if not candidates:
            fallback = "Lainnya"
            return {
                "category": fallback,
                "confidence": 0.0,
                "top_3_candidates": [{"category": fallback, "confidence": 0.0}],
            }
        return {
            "category": candidates[0]["category"],
            "confidence": candidates[0]["confidence"],
            "top_3_candidates": candidates[:3],
        }

    # ------------------------------------------------------------------
    # Persona pillar
    # ------------------------------------------------------------------
    @staticmethod
    def _build_persona(
        rows: list[Transaction], goals: list[SavingsGoal]
    ) -> dict[str, Any]:
        expenses = [row for row in rows if row.type == "expense"]
        if not expenses:
            raise MLDataError("Belum ada pengeluaran untuk analisis persona.")

        weeks: dict[str, dict[str, float]] = {}
        week_tx_count: dict[str, int] = {}
        week_weekend: dict[str, float] = {}
        week_impulse: dict[str, int] = {}
        all_amounts = np.asarray([float(row.amount) for row in expenses], dtype=float)
        median_amount = float(np.median(all_amounts))

        for row in expenses:
            key = _week_key(row.transaction_date)
            bucket = weeks.setdefault(key, {category: 0.0 for category in EXPENSE_CATEGORIES})
            amount = float(row.amount)
            bucket[row.category] = bucket.get(row.category, 0.0) + amount
            week_tx_count[key] = week_tx_count.get(key, 0) + 1
            if row.transaction_date.weekday() >= 5:
                week_weekend[key] = week_weekend.get(key, 0.0) + amount
            if (
                amount >= median_amount * 1.5
                and (row.transaction_date.hour >= 21 or row.transaction_date.hour <= 5)
            ):
                week_impulse[key] = week_impulse.get(key, 0) + 1

        ordered_weeks = sorted(weeks.keys())
        if len(ordered_weeks) < 4:
            raise MLDataError("Butuh minimal 4 minggu data untuk clustering persona.")

        span_days = max(
            (
                _as_date(max(row.transaction_date for row in rows))
                - _as_date(min(row.transaction_date for row in rows))
            ).days,
            30,
        )
        months = max(span_days / 30.44, 1.0)
        monthly_income = (
            sum(float(row.amount) for row in rows if row.type == "income") / months
        )
        goal_total = sum(float(goal.current_amount) for goal in goals)
        savings_velocity = float(
            np.clip((goal_total / months) / max(monthly_income, 1.0), 0, 1)
        )

        feature_rows: list[list[float]] = []
        weekend_ratios: list[float] = []
        impulse_freqs: list[float] = []
        for key in ordered_weeks:
            bucket = weeks[key]
            total = sum(bucket.values())
            denominator = total if total > 0 else 1.0
            shares = [bucket.get(category, 0.0) / denominator for category in EXPENSE_CATEGORIES]
            weekend_ratio = float(np.clip(week_weekend.get(key, 0.0) / denominator, 0, 1))
            impulse_freq = float(
                np.clip(
                    week_impulse.get(key, 0) / max(week_tx_count.get(key, 1), 1),
                    0,
                    1,
                )
            )
            weekend_ratios.append(weekend_ratio)
            impulse_freqs.append(impulse_freq)
            feature_rows.append(shares + [weekend_ratio, impulse_freq, savings_velocity])

        feature_matrix = np.asarray(feature_rows, dtype=float)
        scaler = StandardScaler()
        scaled = scaler.fit_transform(feature_matrix)
        clusters = min(4, len(feature_matrix))
        labels, _ = _kmeans_fit(scaled, clusters)
        coordinates, projection, coordinate_mean = _pca_fit(scaled, 2)
        scaled_centroid = scaled.mean(axis=0)
        current_point = (scaled_centroid - coordinate_mean) @ projection.T

        shares_mean = np.mean(feature_matrix[:, : len(EXPENSE_CATEGORIES)], axis=0)
        share_lookup = {
            category: float(shares_mean[index])
            for index, category in enumerate(EXPENSE_CATEGORIES)
        }
        food_share = share_lookup.get("Makanan & Minuman", 0.0)
        entertainment_share = share_lookup.get("Hiburan", 0.0)
        utility_share = share_lookup.get("Tagihan & Utilitas", 0.0)
        weekend_mean = float(np.mean(weekend_ratios))
        impulse_mean = float(np.mean(impulse_freqs))

        if weekend_mean >= 0.38 and entertainment_share >= 0.12:
            persona = "Weekend Lifestyle Spender"
        elif impulse_mean >= 0.22:
            persona = "High-Volatility Impulse Buyer"
        elif utility_share >= 0.30:
            persona = "Subscription & Utility Heavy"
        elif savings_velocity >= 0.12 and weekend_mean < 0.35:
            persona = "Disciplined Wealth Builder"
        else:
            persona = "Balanced Planner"

        info = PERSONAS[persona]
        points = [
            {
                "x": round(float(coordinates[i, 0]), 4),
                "y": round(float(coordinates[i, 1]), 4),
                "week": ordered_weeks[i],
                "cluster": int(labels[i]),
            }
            for i in range(len(feature_matrix))
        ]

        return {
            "persona": persona,
            "description": info["description"],
            "recommendations": info["recommendations"],
            "cluster_count": clusters,
            "current_point": {
                "x": round(float(current_point[0]), 4),
                "y": round(float(current_point[1]), 4),
            },
            "points": points,
            "signals": {
                "food_share": round(food_share, 4),
                "entertainment_share": round(entertainment_share, 4),
                "utility_share": round(utility_share, 4),
                "weekend_ratio": round(weekend_mean, 4),
                "impulse_frequency": round(impulse_mean, 4),
                "savings_velocity": round(savings_velocity, 4),
            },
        }

    # ------------------------------------------------------------------
    # Training orchestration
    # ------------------------------------------------------------------
    def _train_all(self, db: Session, user_id: int) -> dict[str, Any]:
        started = time.perf_counter()
        rows = self._fetch_rows(db, user_id)
        start, end = self._date_bounds(rows)
        # Anomalies are modelled by the anomaly pillar and must not distort the
        # baseline forecast (a single Rp 5 juta day otherwise poisons rolling
        # features for two weeks). The transaction ledger itself is unchanged.
        expense_series = self._daily_series(
            rows, "expense", start, end, exclude_anomalies=True
        )
        income_series = self._daily_series(
            rows, "income", start, end, exclude_anomalies=True
        )

        expense_bundle = self._train_target(expense_series)
        income_bundle = self._train_target(income_series)

        expense_forecast = self._forecast_series(expense_bundle, expense_series, 30)
        income_forecast = self._forecast_series(income_bundle, income_series, 30)

        expense_records = self._expense_records(rows)
        anomaly_bundle = self._train_anomaly(expense_records)
        expense_nlp = self._train_categorizer(rows, "expense")
        income_nlp = self._train_categorizer(rows, "income")
        goals = db.scalars(
            select(SavingsGoal).where(SavingsGoal.user_id == user_id)
        ).all()
        persona = self._build_persona(rows, list(goals))

        income_total = sum(float(row.amount) for row in rows if row.type == "income")
        expense_total = sum(float(row.amount) for row in rows if row.type == "expense")
        balance = income_total - expense_total
        today = utcnow().date()
        net_today = 0.0
        for expense_row, income_row in zip(
            expense_forecast, income_forecast, strict=True
        ):
            day = datetime.strptime(expense_row["date"], "%Y-%m-%d").date()
            if day.month == today.month and day.year == today.year:
                net_today += income_row["predicted"] - expense_row["predicted"]

        for expense_row, income_row in zip(
            expense_forecast, income_forecast, strict=True
        ):
            expense_row["predicted_income"] = income_row["predicted"]
            expense_row["net"] = round(income_row["predicted"] - expense_row["predicted"], 2)

        bundle = {
            "version": MODEL_VERSION,
            "database": self._db_fingerprint(db),
            "trained_on": utcnow().date().isoformat(),
            "transaction_count": len(rows),
            "anomaly_count": sum(1 for row in rows if row.is_anomaly),
            "trained_at": utcnow().isoformat(),
            "duration_ms": int((time.perf_counter() - started) * 1000),
            "expense_bundle": expense_bundle,
            "income_bundle": income_bundle,
            "expense_forecast": expense_forecast,
            "income_forecast": income_forecast,
            "anomaly_bundle": anomaly_bundle,
            "expense_nlp": expense_nlp,
            "income_nlp": income_nlp,
            "persona": persona,
            "balance": balance,
            "projected_end_of_month_balance": round(balance + net_today, 2),
            "frame_start": start.strftime("%Y-%m-%d"),
            "frame_end": end.strftime("%Y-%m-%d"),
            "daily_series": {
                "dates": [day.strftime("%Y-%m-%d") for day in expense_series.dates],
                "income": [round(float(value), 2) for value in income_series.values],
                "expense": [round(float(value), 2) for value in expense_series.values],
            },
        }
        self._save_artifact(user_id, self._db_fingerprint(db), bundle)
        return bundle

    def _artifact_path(self, user_id: int, database: str):
        digest = hashlib.sha256(database.encode("utf-8")).hexdigest()[:12]
        return (
            settings.artifacts_dir
            / f"user_{user_id}"
            / digest
            / "finance_bundle.joblib"
        )

    @staticmethod
    def _db_fingerprint(db: Session) -> str:
        """Identify the underlying database so test/dev artifacts never mix."""
        try:
            return str(db.get_bind().url)
        except Exception:
            return "unknown"

    def _save_artifact(
        self, user_id: int, database: str, bundle: dict[str, Any]
    ) -> None:
        path = self._artifact_path(user_id, database)
        path.parent.mkdir(parents=True, exist_ok=True)
        try:
            joblib.dump(bundle, path)
        except Exception:
            # Artifact persistence must never break inference.
            pass

    def _load_artifact(
        self,
        user_id: int,
        transaction_count: int,
        anomaly_count: int,
        database: str,
    ) -> dict[str, Any] | None:
        path = self._artifact_path(user_id, database)
        if not path.exists():
            return None
        try:
            bundle = joblib.load(path)
        except Exception:
            return None
        if (
            isinstance(bundle, dict)
            and bundle.get("version") == MODEL_VERSION
            and bundle.get("database") == database
            and bundle.get("trained_on") == utcnow().date().isoformat()
            and int(bundle.get("transaction_count", -1)) == transaction_count
            and int(bundle.get("anomaly_count", -1)) == anomaly_count
        ):
            return bundle
        return None

    def ensure_models(
        self, db: Session, user_id: int, force: bool = False
    ) -> dict[str, Any]:
        actual_count = int(
            db.scalar(
                select(func.count(Transaction.id)).where(Transaction.user_id == user_id)
            )
            or 0
        )
        anomaly_count = int(
            db.scalar(
                select(func.count(Transaction.id)).where(
                    Transaction.user_id == user_id,
                    Transaction.is_anomaly.is_(True),
                )
            )
            or 0
        )
        database = self._db_fingerprint(db)

        with self._lock:
            cached = self._cache.get(user_id)
            if (
                not force
                and cached is not None
                and cached.get("transaction_count") == actual_count
                and cached.get("anomaly_count") == anomaly_count
                and cached.get("database") == database
            ):
                return cached

            if not force:
                loaded = self._load_artifact(
                    user_id, actual_count, anomaly_count, database
                )
                if loaded is not None:
                    self._cache[user_id] = loaded
                    return loaded

            bundle = self._train_all(db, user_id)
            self._cache[user_id] = bundle
            return bundle

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------
    def predict_category(
        self, db: Session, user_id: int, title: str, tx_type: str
    ) -> dict[str, Any]:
        bundle = self.ensure_models(db, user_id)
        nlp = bundle["expense_nlp"] if tx_type == "expense" else bundle["income_nlp"]
        return self._predict_category(nlp, title, tx_type)

    def score_transaction(
        self, db: Session, user_id: int, amount: float, category: str, moment: datetime
    ) -> dict[str, Any]:
        bundle = self.ensure_models(db, user_id)
        is_anomaly, score, reason = self._score_anomaly(
            bundle["anomaly_bundle"], amount, category, moment
        )
        return {"is_anomaly": is_anomaly, "anomaly_score": score, "anomaly_reason": reason}

    def get_insights(self, db: Session, user: User) -> dict[str, Any]:
        bundle = self.ensure_models(db, user.id)
        anomalies = db.scalars(
            select(Transaction)
            .where(
                Transaction.user_id == user.id,
                Transaction.type == "expense",
                Transaction.is_anomaly.is_(True),
            )
            .order_by(Transaction.anomaly_score.desc(), Transaction.transaction_date.desc())
            .limit(25)
        ).all()

        forecast = []
        for expense_row, income_row in zip(
            bundle["expense_forecast"], bundle["income_forecast"], strict=True
        ):
            forecast.append(
                {
                    **expense_row,
                    "predicted_income": income_row["predicted"],
                    "income_lower_bound": income_row["lower_bound"],
                    "income_upper_bound": income_row["upper_bound"],
                    "net": round(income_row["predicted"] - expense_row["predicted"], 2),
                }
            )

        def total(predicate) -> float:
            return round(sum(predicate(row) for row in forecast), 2)

        totals = {
            "expense_7d": total(lambda row: row["predicted"] if _day_diff(row["date"]) < 7 else 0),
            "expense_14d": total(lambda row: row["predicted"] if _day_diff(row["date"]) < 14 else 0),
            "expense_30d": total(lambda row: row["predicted"]),
            "income_7d": total(
                lambda row: row["predicted_income"] if _day_diff(row["date"]) < 7 else 0
            ),
            "income_14d": total(
                lambda row: row["predicted_income"] if _day_diff(row["date"]) < 14 else 0
            ),
            "income_30d": total(lambda row: row["predicted_income"]),
        }

        return {
            "generated_at": utcnow().isoformat(),
            "model_version": MODEL_VERSION,
            "transaction_count": bundle["transaction_count"],
            "training_range": {
                "start": bundle["frame_start"],
                "end": bundle["frame_end"],
            },
            "metrics": {
                "expense": bundle["expense_bundle"]["metrics"],
                "income": bundle["income_bundle"]["metrics"],
                "expense_components": bundle["expense_bundle"]["component_metrics"],
                "income_components": bundle["income_bundle"]["component_metrics"],
                "holdout_days": bundle["expense_bundle"]["holdout_days"],
                "ensemble_weights": {
                    "random_forest": round(float(bundle["expense_bundle"]["weights"][0]), 4),
                    "gradient_boosting": round(
                        float(bundle["expense_bundle"]["weights"][1]), 4
                    ),
                    "ridge": round(float(bundle["expense_bundle"]["weights"][2]), 4),
                },
            },
            "feature_importance": bundle["expense_bundle"]["feature_importance"],
            "forecast": forecast,
            "forecast_totals": totals,
            "current_balance": round(bundle["balance"], 2),
            "projected_end_of_month_balance": round(
                bundle["projected_end_of_month_balance"], 2
            ),
            "anomalies": [
                {
                    "id": row.id,
                    "title": row.title,
                    "amount": row.amount,
                    "category": row.category,
                    "transaction_date": row.transaction_date.isoformat(),
                    "anomaly_score": row.anomaly_score,
                    "anomaly_reason": row.anomaly_reason,
                    "is_reviewed": row.is_reviewed,
                    "payment_method": row.payment_method,
                }
                for row in anomalies
            ],
            "anomaly_count": len(anomalies),
            "persona": bundle["persona"],
            "explanation": (
                "Forecast memakai ensemble RandomForest + GradientBoosting + Ridge dengan "
                "validasi temporal dan interval prediksi 80%. Anomali memakai IsolationForest "
                "dan modified z-score per kategori."
            ),
        }

    def retrain(self, db: Session, user_id: int) -> dict[str, Any]:
        started = time.perf_counter()
        with self._lock:
            self._cache.pop(user_id, None)
            bundle = self._train_all(db, user_id)
            self._cache[user_id] = bundle
        rescanned = self.rescan_anomalies(db, user_id, bundle=bundle)
        return {
            "status": "ok",
            "trained_at": utcnow(),
            "transactions_used": bundle["transaction_count"],
            "metrics": {
                "expense": bundle["expense_bundle"]["metrics"],
                "income": bundle["income_bundle"]["metrics"],
            },
            "anomalies_rescanned": rescanned,
            "duration_ms": int((time.perf_counter() - started) * 1000),
        }

    def rescan_anomalies(
        self, db: Session, user_id: int, bundle: dict[str, Any] | None = None
    ) -> int:
        bundle = bundle or self.ensure_models(db, user_id)
        rows = db.scalars(
            select(Transaction).where(
                Transaction.user_id == user_id, Transaction.type == "expense"
            )
        ).all()
        updated = 0
        for row in rows:
            is_anomaly, score, reason = self._score_anomaly(
                bundle["anomaly_bundle"],
                float(row.amount),
                row.category,
                row.transaction_date,
            )
            if (
                row.is_anomaly != is_anomaly
                or abs((row.anomaly_score or 0) - score) > 0.0001
                or (row.anomaly_reason or "") != reason
            ):
                row.is_anomaly = is_anomaly
                row.anomaly_score = score
                row.anomaly_reason = reason or None
                updated += 1
        if updated:
            db.commit()
        return updated

    def simulate(
        self, db: Session, user: User, request: SimulateRequest
    ) -> dict[str, Any]:
        rows = self._fetch_rows(db, user.id)
        expenses = [row for row in rows if row.type == "expense"]
        incomes = [row for row in rows if row.type == "income"]

        expense_months: dict[str, float] = {}
        income_months: dict[str, float] = {}
        category_months: dict[str, dict[str, float]] = {}
        for row in expenses:
            key = row.transaction_date.strftime("%Y-%m")
            expense_months[key] = expense_months.get(key, 0.0) + float(row.amount)
            bucket = category_months.setdefault(key, {})
            bucket[row.category] = bucket.get(row.category, 0.0) + float(row.amount)
        for row in incomes:
            key = row.transaction_date.strftime("%Y-%m")
            income_months[key] = income_months.get(key, 0.0) + float(row.amount)

        recent_expense_months = sorted(expense_months.keys())[-3:]
        recent_income_months = sorted(income_months.keys())[-3:]
        avg_expense = (
            float(np.mean([expense_months[key] for key in recent_expense_months]))
            if recent_expense_months
            else sum(float(row.amount) for row in expenses) / 6.0
        )
        avg_income = (
            float(np.mean([income_months[key] for key in recent_income_months]))
            if recent_income_months
            else sum(float(row.amount) for row in incomes) / 6.0
        )

        category_monthly: dict[str, float] = {}
        divisor = max(len(recent_expense_months), 1)
        for category in EXPENSE_CATEGORIES:
            category_monthly[category] = (
                sum(category_months.get(key, {}).get(category, 0.0) for key in recent_expense_months)
                / divisor
            )

        fixed_categories = {"Tagihan & Utilitas", "Cicilan & Utang", "Kesehatan", "Pendidikan"}
        overall_cut = request.expense_reduction_pct / 100.0
        calibrated: dict[str, float] = {}
        for category in EXPENSE_CATEGORIES:
            base = float(category_monthly.get(category, 0.0))
            cut = 0.0 if category in fixed_categories else overall_cut
            target_cut = float(request.target_category_cuts.get(category, 0.0) or 0.0)
            cut = max(cut, min(max(target_cut, 0.0) / 100.0, 0.9))
            calibrated[category] = base * (1.0 - cut)

        optimized_expense = sum(calibrated.values())
        baseline_net = avg_income - avg_expense
        optimized_net = (avg_income + request.additional_monthly_income) - optimized_expense

        balance = sum(float(row.amount) for row in incomes) - sum(
            float(row.amount) for row in expenses
        )
        today = utcnow().date()
        baseline_trajectory: list[dict[str, Any]] = []
        simulated_trajectory: list[dict[str, Any]] = []
        baseline_balance = balance
        simulated_balance = balance

        for month in range(1, request.simulation_months + 1):
            baseline_balance += baseline_net
            simulated_balance += optimized_net
            baseline_trajectory.append(
                {
                    "month": month,
                    "label": _add_months(today, month).strftime("%b %Y"),
                    "balance": round(baseline_balance, 2),
                }
            )
            simulated_trajectory.append(
                {
                    "month": month,
                    "label": _add_months(today, month).strftime("%b %Y"),
                    "balance": round(simulated_balance, 2),
                    "gain_vs_baseline": round(simulated_balance - baseline_balance, 2),
                }
            )

        goals = db.scalars(
            select(SavingsGoal).where(SavingsGoal.user_id == user.id)
        ).all()
        remaining_total = sum(
            max(0.0, goal.target_amount - goal.current_amount) for goal in goals
        )
        goal_rows: list[dict[str, Any]] = []

        for goal in goals:
            remaining = max(0.0, goal.target_amount - goal.current_amount)
            share = remaining / remaining_total if remaining_total > 0 else 0.0
            baseline_monthly = max(0.0, baseline_net) * share
            optimized_monthly = max(0.0, optimized_net) * share

            baseline_months = (
                math.ceil(remaining / baseline_monthly)
                if baseline_monthly > 0 and remaining > 0
                else 0
            )
            optimized_months = (
                math.ceil(remaining / optimized_monthly)
                if optimized_monthly > 0 and remaining > 0
                else 0
            )

            goal_rows.append(
                {
                    "id": goal.id,
                    "title": goal.title,
                    "remaining_amount": round(remaining, 2),
                    "baseline_completion_date": (
                        _add_months(today, baseline_months).isoformat()
                        if baseline_months
                        else None
                    ),
                    "accelerated_completion_date": (
                        _add_months(today, optimized_months).isoformat()
                        if optimized_months
                        else None
                    ),
                    "days_saved": (
                        max(0, (baseline_months - optimized_months) * 30)
                        if baseline_months and optimized_months
                        else 0
                    ),
                    "accelerated": bool(
                        optimized_months and baseline_months and optimized_months < baseline_months
                    ),
                }
            )

        burn_baseline = avg_expense / 30.0 if avg_expense > 0 else 0.0
        burn_optimized = optimized_expense / 30.0 if optimized_expense > 0 else 0.0

        return {
            "assumptions": {
                "average_monthly_income": round(avg_income, 2),
                "average_monthly_expense": round(avg_expense, 2),
                "expense_reduction_pct": request.expense_reduction_pct,
                "additional_monthly_income": request.additional_monthly_income,
                "simulation_months": request.simulation_months,
                "fixed_categories": sorted(fixed_categories),
            },
            "baseline": {
                "monthly_net": round(baseline_net, 2),
                "runway_days": round(balance / burn_baseline, 1) if burn_baseline > 0 else None,
                "trajectory": baseline_trajectory,
            },
            "simulated": {
                "monthly_net": round(optimized_net, 2),
                "monthly_saving_vs_baseline": round(optimized_net - baseline_net, 2),
                "runway_days": (
                    round(balance / burn_optimized, 1) if burn_optimized > 0 else None
                ),
                "trajectory": simulated_trajectory,
            },
            "category_cuts": {
                category: {
                    "baseline": round(float(category_monthly.get(category, 0.0)), 2),
                    "optimized": round(calibrated[category], 2),
                }
                for category in EXPENSE_CATEGORIES
            },
            "goals": goal_rows,
            "summary": (
                "Dengan asumsi ini, arus kas bulanan berubah dari Rp {:,.0f} menjadi "
                "Rp {:,.0f} (selisih Rp {:,.0f}/bulan)."
            ).format(baseline_net, optimized_net, optimized_net - baseline_net),
        }


def _day_diff(date_string: str) -> int:
    day = datetime.strptime(date_string, "%Y-%m-%d").date()
    return (day - utcnow().date()).days


def _add_months(start, months: int):
    month_index = start.month - 1 + months
    year = start.year + month_index // 12
    month = month_index % 12 + 1
    day = min(start.day, 28)
    return start.replace(year=year, month=month, day=day)


ml_engine = FinanceMLEngine()
