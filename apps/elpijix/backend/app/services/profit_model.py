"""Monthly profit/loss prediction for the E-LPG Rayhan ledger.

The model forecasts the remaining days of the current calendar month with the
same inverse-MAE weighted ensemble as the four-pillar engine (Random Forest,
Gradient Boosting, Ridge) trained on daily income and expense series. Every
recorded transaction is used because flagged anomalies still affect net cash.
The probability of ending the month at a loss is estimated with a centered
holdout-residual bootstrap (Monte Carlo).
"""

from __future__ import annotations

import math
from calendar import monthrange
from collections import defaultdict
from dataclasses import dataclass
from datetime import date, timedelta
from typing import Any

import numpy as np
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..models import Transaction
from .common import day_start, local_now, to_local
from .ml_engine import (
    HOLDOUT_DAYS,
    MONTHS_ID,
    _features_for_index,
    _matrix,
    _new_estimators,
)

PROFIT_MODEL_VERSION = 1
SIMULATIONS = 5_000
RANDOM_SEED = 42


@dataclass
class _DailyModel:
    weights: dict[str, float]
    residuals: np.ndarray
    estimators: dict[str, Any]
    metrics: dict[str, float]
    weekday_means: dict[int, float]


def _round(value: float, digits: int = 2) -> float:
    return float(round(float(value), digits))


def _daily_ledger(db: Session, end: date, days: int) -> tuple[list[date], np.ndarray, np.ndarray]:
    """Daily income/expense buckets for the trailing window, in local time.

    All ledger rows are included (including flagged anomalies) so the
    projection reflects the cashflow that actually reaches month end.
    """
    start = end - timedelta(days=days - 1)
    statement = select(Transaction.transaction_date, Transaction.type, Transaction.amount).where(
        Transaction.transaction_date >= day_start(start),
        Transaction.transaction_date < day_start(end + timedelta(days=1)),
    )
    income_buckets = {start + timedelta(days=offset): 0.0 for offset in range(days)}
    expense_buckets = dict(income_buckets)
    for transaction_date, tx_type, amount in db.execute(statement).all():
        if tx_type not in {"income", "expense"}:
            continue
        key = to_local(transaction_date).date()
        bucket = income_buckets if tx_type == "income" else expense_buckets
        if key in bucket:
            bucket[key] += float(amount)
    dates = list(income_buckets.keys())
    income = np.asarray([income_buckets[day] for day in dates], dtype=float)
    expense = np.asarray([expense_buckets[day] for day in dates], dtype=float)
    return dates, income, expense


def _weekday_means(values: np.ndarray, dates: list[date]) -> dict[int, float]:
    """Shrink each weekday mean toward the global daily mean.

    Days of the week that have never been observed would otherwise fall back to
    0 and halve/zero the forecast for a partial first week. A small prior
    (strength 2) lets unobserved weekdays inherit the global mean while
    observed weekdays keep their own pattern.
    """
    global_mean = float(np.mean(values)) if len(values) else 0.0
    prior_strength = 2.0
    means: dict[int, float] = {}
    for weekday in range(7):
        subset = [float(value) for value, day in zip(values, dates) if day.weekday() == weekday]
        if subset:
            means[weekday] = (float(np.sum(subset)) + global_mean * prior_strength) / (
                len(subset) + prior_strength
            )
        else:
            means[weekday] = global_mean
    return means


def _fit_daily(values: np.ndarray, dates: list[date]) -> _DailyModel:
    x_all, y_all = _matrix(values, dates)
    weekday_means = _weekday_means(values, dates)
    if len(y_all) < 30:
        residuals = np.asarray(
            [float(value) - weekday_means[day.weekday()] for value, day in zip(values, dates)],
            dtype=float,
        )
        if len(residuals):
            residuals = residuals - float(np.mean(residuals))
        mae = float(np.mean(np.abs(residuals))) if len(residuals) else 0.0
        rmse = math.sqrt(float(np.mean(residuals**2))) if len(residuals) else 0.0
        return _DailyModel(
            weights={"Rata-rata mingguan": 1.0},
            residuals=residuals,
            estimators={},
            metrics={"r2": 0.0, "mae": _round(mae, 4), "rmse": _round(rmse, 4)},
            weekday_means=weekday_means,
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
        holdout_mae[name] = max(1.0, float(np.mean(np.abs(y_hold - prediction))))
    inverse = np.asarray([1.0 / holdout_mae[name] for name in holdout_predictions], dtype=float)
    weights_array = inverse / inverse.sum()
    weights = {name: float(weight) for name, weight in zip(holdout_predictions, weights_array)}
    ensemble_holdout = sum(holdout_predictions[name] * weights[name] for name in holdout_predictions)

    raw_residuals = y_hold - ensemble_holdout
    residuals = raw_residuals - float(np.mean(raw_residuals)) if len(raw_residuals) else raw_residuals
    mae = float(np.mean(np.abs(raw_residuals))) if len(raw_residuals) else 0.0
    rmse = math.sqrt(float(np.mean(raw_residuals**2))) if len(raw_residuals) else 0.0
    ss_res = float(np.sum(raw_residuals**2))
    ss_tot = float(np.sum((y_hold - float(np.mean(y_hold))) ** 2)) if len(y_hold) else 0.0
    r2 = 1.0 - ss_res / ss_tot if ss_tot > 0 else 0.0

    estimators = _new_estimators()
    for estimator in estimators.values():
        estimator.fit(x_all, y_all)
    return _DailyModel(
        weights=weights,
        residuals=residuals,
        estimators=estimators,
        metrics={"r2": _round(r2, 4), "mae": _round(mae, 2), "rmse": _round(rmse, 2)},
        weekday_means=weekday_means,
    )


def _forecast_remaining(model: _DailyModel, values: np.ndarray, dates: list[date], steps: int) -> np.ndarray:
    if steps <= 0:
        return np.zeros(0, dtype=float)
    if not model.estimators:
        return np.asarray(
            [
                max(0.0, model.weekday_means.get((dates[-1] + timedelta(days=step)).weekday(), 0.0))
                for step in range(1, steps + 1)
            ],
            dtype=float,
        )
    future_values = [float(value) for value in values]
    future_dates = list(dates)
    predictions: list[float] = []
    for step in range(1, steps + 1):
        forecast_date = dates[-1] + timedelta(days=step)
        future_dates.append(forecast_date)
        features = _features_for_index(np.asarray(future_values, dtype=float), future_dates, len(future_values))
        row = np.asarray([features], dtype=float)
        prediction = sum(
            float(estimator.predict(row)[0]) * model.weights[name]
            for name, estimator in model.estimators.items()
        )
        prediction = max(0.0, prediction)
        future_values.append(prediction)
        predictions.append(prediction)
    return np.asarray(predictions, dtype=float)


def _monthly_history(
    dates: list[date],
    income: np.ndarray,
    expense: np.ndarray,
    current_month: str,
    partial: bool,
) -> list[dict[str, Any]]:
    buckets: dict[str, dict[str, float]] = defaultdict(lambda: {"income": 0.0, "expense": 0.0})
    for day, income_value, expense_value in zip(dates, income, expense):
        bucket = buckets[f"{day.year:04d}-{day.month:02d}"]
        bucket["income"] += float(income_value)
        bucket["expense"] += float(expense_value)
    history: list[dict[str, Any]] = []
    for key in sorted(buckets):
        total_income = buckets[key]["income"]
        total_expense = buckets[key]["expense"]
        net = total_income - total_expense
        year, month = (int(part) for part in key.split("-"))
        history.append(
            {
                "month": key,
                "label": f"{MONTHS_ID[month - 1]} {year}",
                "income": _round(total_income),
                "expense": _round(total_expense),
                "net": _round(net),
                "outcome": "profit" if net >= 0 else "rugi",
                "is_partial": bool(partial and key == current_month),
            }
        )
    return history


def profit_prediction_payload(db: Session, refresh: bool = False) -> dict[str, Any]:
    """Predict whether the current calendar month ends in profit or loss.

    The projection is always computed fresh from the current ledger; ``refresh``
    is kept for API compatibility and intentionally unused (no cache/fingerprint).
    """
    del refresh
    now = local_now()
    today = now.date()

    days = max(60, int(settings.seed_days))
    dates, income, expense = _daily_ledger(db, today, days)
    if float(income.sum() + expense.sum()) <= 0.0:
        raise ValueError("Belum ada transaksi tercatat untuk memprediksi laba/rugi bulan ini.")

    # Trim leading all-zero days before the first recorded transaction so an
    # empty pre-history window neither dilutes model training nor invents
    # cosmetic zero-income months in the history.
    active = (np.abs(income) > 0.0) | (np.abs(expense) > 0.0)
    if bool(active.any()):
        first_active = int(np.argmax(active))
        if first_active > 0:
            dates = dates[first_active:]
            income = income[first_active:]
            expense = expense[first_active:]

    month_start = today.replace(day=1)
    month_end = today.replace(day=monthrange(today.year, today.month)[1])
    month_key = f"{today.year:04d}-{today.month:02d}"
    month_name = MONTHS_ID[today.month - 1]
    month_label = f"{month_name} {today.year}"
    days_elapsed = today.day
    days_remaining = month_end.day - today.day
    in_month = np.asarray([day >= month_start for day in dates], dtype=bool)
    mtd_income = float(income[in_month].sum())
    mtd_expense = float(expense[in_month].sum())
    mtd_net = mtd_income - mtd_expense

    if days_remaining > 0:
        income_model = _fit_daily(income, dates)
        expense_model = _fit_daily(expense, dates)
        remaining_income_forecast = _forecast_remaining(income_model, income, dates, days_remaining)
        remaining_expense_forecast = _forecast_remaining(expense_model, expense, dates, days_remaining)
        remaining_income = float(remaining_income_forecast.sum())
        remaining_expense = float(remaining_expense_forecast.sum())
        end_income = mtd_income + remaining_income
        end_expense = mtd_expense + remaining_expense
        end_net = end_income - end_expense

        rng = np.random.default_rng(RANDOM_SEED)
        income_residuals = income_model.residuals if len(income_model.residuals) else np.zeros(1)
        expense_residuals = expense_model.residuals if len(expense_model.residuals) else np.zeros(1)
        simulated_income = np.clip(
            remaining_income_forecast[None, :]
            + rng.choice(income_residuals, size=(SIMULATIONS, days_remaining), replace=True),
            0.0,
            None,
        )
        simulated_expense = np.clip(
            remaining_expense_forecast[None, :]
            + rng.choice(expense_residuals, size=(SIMULATIONS, days_remaining), replace=True),
            0.0,
            None,
        )
        simulated_net = (mtd_income + simulated_income.sum(axis=1)) - (
            mtd_expense + simulated_expense.sum(axis=1)
        )
        probability_profit = float(np.mean(simulated_net >= 0.0))
        probability_loss = 1.0 - probability_profit
        lower = float(np.percentile(simulated_net, 5))
        upper = float(np.percentile(simulated_net, 95))
        median_net = float(np.median(simulated_net))
        simulations = SIMULATIONS
        metrics = {"income": income_model.metrics, "expense": expense_model.metrics}
        method = (
            "Ensemble Random Forest + Gradient Boosting + Ridge pada arus kas harian "
            f"(holdout {HOLDOUT_DAYS} hari), dilanjutkan simulasi Monte Carlo {SIMULATIONS:,} jalur "
            "dari residual holdout."
        )
    else:
        remaining_income = 0.0
        remaining_expense = 0.0
        end_income, end_expense, end_net = mtd_income, mtd_expense, mtd_net
        probability_profit = 1.0 if end_net >= 0.0 else 0.0
        probability_loss = 1.0 - probability_profit
        lower = upper = median_net = end_net
        simulations = 0
        metrics = {
            "income": {"r2": 0.0, "mae": 0.0, "rmse": 0.0},
            "expense": {"r2": 0.0, "mae": 0.0, "rmse": 0.0},
        }
        method = "Bulan berjalan sudah berakhir; prediksi memakai realisasi aktual bulan ini."

    prediction = "profit" if probability_profit >= 0.5 else "rugi"
    rounded_profit = _round(probability_profit, 4)
    rounded_loss = _round(1.0 - rounded_profit, 4)
    confidence_percent = round(max(probability_profit, probability_loss) * 100.0, 2)
    remaining_net = remaining_income - remaining_expense
    period_text = (
        f"1 {month_name} - {today.day} {month_name} {today.year}"
        if days_remaining > 0
        else f"1 - {today.day} {month_name} {today.year}"
    )
    if prediction == "profit":
        verdict = f"diprediksi PROFIT dengan proyeksi laba bersih Rp {end_net:,.0f}"
    else:
        verdict = f"diprediksi RUGI dengan proyeksi kerugian Rp {abs(end_net):,.0f}"
    summary = (
        f"Bulan {month_label} {verdict} (peluang profit {rounded_profit * 100:.1f}%, "
        f"peluang rugi {rounded_loss * 100:.1f}%). Realisasi {period_text}: "
        f"pemasukan Rp {mtd_income:,.0f}, pengeluaran Rp {mtd_expense:,.0f}, "
        f"laba bersih Rp {mtd_net:,.0f}."
    )
    factors = [
        {
            "label": "Realisasi bulan berjalan",
            "amount": _round(mtd_net),
            "tone": "positive" if mtd_net >= 0 else "negative",
            "description": (
                f"Pemasukan Rp {mtd_income:,.0f} dikurangi pengeluaran Rp {mtd_expense:,.0f} "
                f"pada {period_text}."
            ),
        },
        {
            "label": "Proyeksi sisa bulan",
            "amount": _round(remaining_net),
            "tone": "positive" if remaining_net >= 0 else "negative",
            "description": (
                f"{days_remaining} hari tersisa diproyeksikan menghasilkan pemasukan "
                f"Rp {remaining_income:,.0f} dan pengeluaran Rp {remaining_expense:,.0f}."
                if days_remaining > 0
                else "Tidak ada hari tersisa pada bulan ini."
            ),
        },
        {
            "label": "Batas bawah keyakinan 90%",
            "amount": _round(lower),
            "tone": "negative" if lower < 0 else "positive",
            "description": (
                f"Pada {simulations:,} simulasi Monte Carlo, 90% hasil bulan ini berada di antara "
                f"Rp {lower:,.0f} dan Rp {upper:,.0f} (median Rp {median_net:,.0f})."
                if simulations
                else "Prediksi memakai angka realisasi penuh bulan ini."
            ),
        },
    ]
    payload: dict[str, Any] = {
        "month": month_key,
        "month_label": month_label,
        "as_of": today.isoformat(),
        "period_start": month_start.isoformat(),
        "period_end": month_end.isoformat(),
        "days_elapsed": days_elapsed,
        "days_remaining": days_remaining,
        "simulations": simulations,
        "model_version": PROFIT_MODEL_VERSION,
        "actual": {
            "income": _round(mtd_income),
            "expense": _round(mtd_expense),
            "net": _round(mtd_net),
        },
        "projected_remaining": {
            "income": _round(remaining_income),
            "expense": _round(remaining_expense),
            "net": _round(remaining_net),
        },
        "projected_month_end": {
            "income": _round(end_income),
            "expense": _round(end_expense),
            "net": _round(end_net),
        },
        "prediction": prediction,
        "probability_profit": rounded_profit,
        "probability_loss": rounded_loss,
        "confidence_percent": confidence_percent,
        "net_interval_90": {"lower": _round(lower), "upper": _round(upper)},
        "history": _monthly_history(dates, income, expense, month_key, days_remaining > 0),
        "factors": factors,
        "metrics": metrics,
        "method": method,
        "summary": summary,
        "note": (
            f"Prediksi memakai seluruh transaksi tercatat hingga {today.isoformat()} "
            "(transaksi bertanda anomali tetap dihitung karena memengaruhi kas bersih). "
            "Angka proyeksi bukan jaminan hasil aktual."
        ),
        "generated_at": now,
    }
    return payload
