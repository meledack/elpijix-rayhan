from __future__ import annotations

from datetime import timedelta
from typing import Any

import numpy as np

from .. import registry
from ..config import settings


def _metrics(y_true: np.ndarray, y_pred: np.ndarray) -> dict[str, float | None]:
    mae = float(np.mean(np.abs(y_true - y_pred)))
    rmse = float(np.sqrt(np.mean((y_true - y_pred) ** 2)))
    nonzero = y_true != 0
    mape = float(np.mean(np.abs((y_true[nonzero] - y_pred[nonzero]) / y_true[nonzero])) * 100) if nonzero.any() else None
    ss_res = float(np.sum((y_true - y_pred) ** 2))
    ss_tot = float(np.sum((y_true - y_true.mean()) ** 2))
    r2 = 1.0 - ss_res / ss_tot if ss_tot > 0 and len(y_true) > 2 else None

    return {
        "mae": round(mae, 3),
        "rmse": round(rmse, 3),
        "mape": round(mape, 2) if mape is not None else None,
        "r2": round(r2, 4) if r2 is not None else None,
    }


def _holt_winters(values: np.ndarray, season: int, horizon: int) -> tuple[list[float], float, dict[str, float]]:
    """Holt-Winters aditif dengan optimasi grid parameter smoothing."""
    n = len(values)
    if n < 2 * season:
        raise ValueError("Holt-Winters membutuhkan minimal dua siklus musiman.")

    level = float(np.mean(values[:season]))
    trend = float((np.mean(values[season : 2 * season]) - np.mean(values[:season])) / season)
    initial_seasonals = np.array([float(values[i] - np.mean(values[:season])) for i in range(season)])

    best: dict[str, Any] | None = None
    for alpha in (0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9):
        for beta in (0.01, 0.05, 0.1, 0.2):
            for gamma in (0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9):
                local_level = level
                local_trend = trend
                local_seasonals = initial_seasonals.copy()
                residuals = []

                for index in range(season, n):
                    season_index = index % season
                    forecast = local_level + local_trend + local_seasonals[season_index]
                    residuals.append(float(values[index] - forecast))
                    new_level = alpha * (values[index] - local_seasonals[season_index]) + (1 - alpha) * (local_level + local_trend)
                    new_trend = beta * (new_level - local_level) + (1 - beta) * local_trend
                    local_seasonals[season_index] = gamma * (values[index] - new_level) + (1 - gamma) * local_seasonals[season_index]
                    local_level, local_trend = new_level, new_trend

                sse = float(np.sum(np.square(residuals))) if residuals else 0.0
                if best is None or sse < best["sse"]:
                    best = {
                        "sse": sse,
                        "alpha": alpha,
                        "beta": beta,
                        "gamma": gamma,
                        "level": local_level,
                        "trend": local_trend,
                        "seasonals": local_seasonals.copy(),
                        "residuals": residuals,
                    }

    if best is None:
        raise RuntimeError("Holt-Winters tidak dapat dioptimalkan.")

    forecasts = []
    for step in range(1, horizon + 1):
        seasonal_index = (n + step - 1) % season
        forecasts.append(float(best["level"] + step * best["trend"] + best["seasonals"][seasonal_index]))

    residual_std = float(np.std(best["residuals"])) if best["residuals"] else 0.0
    parameters = {
        "alpha": float(best["alpha"]),
        "beta": float(best["beta"]),
        "gamma": float(best["gamma"]),
        "level": float(best["level"]),
        "trend": float(best["trend"]),
        "sse": float(best["sse"]),
    }
    return forecasts, residual_std, parameters


def _history(daily: list[dict[str, Any]], limit: int = 30) -> list[dict[str, Any]]:
    return [
        {"date": row["date"], "value": round(float(row["qty"]), 2)}
        for row in daily[-limit:]
    ]


def _series(daily: list[dict[str, Any]], forecasts: list[float], residual_std: float) -> list[dict[str, Any]]:
    last_date = daily[-1]["tanggal"]
    result = []
    for step, prediction in enumerate(forecasts, start=1):
        target = last_date + timedelta(days=step)
        result.append(
            {
                "date": target.isoformat(),
                "value": round(max(0.0, prediction), 2),
                "lower": round(max(0.0, prediction - 1.96 * residual_std), 2),
                "upper": round(max(0.0, prediction + 1.96 * residual_std), 2),
            }
        )
    return result


def _moving_average(daily: list[dict[str, Any]], reason: str | None = None) -> dict[str, Any]:
    values = np.array([float(row["qty"]) for row in daily], dtype=float)
    recent = values[-7:] if len(values) >= 7 else values
    mean = float(recent.mean()) if len(recent) else 0.0
    std = float(recent.std()) if len(recent) > 1 else max(0.5, mean * 0.25)
    horizon = settings.forecast_horizon

    by_dow: dict[int, list[float]] = {}
    for row in daily:
        by_dow.setdefault(int(row["dow"]), []).append(float(row["qty"]))
    dow_mean = {key: float(np.mean(items)) for key, items in by_dow.items()}

    last_date = daily[-1]["tanggal"]
    series = []
    for step in range(1, horizon + 1):
        target = last_date + timedelta(days=step)
        prediction = float(dow_mean.get(target.weekday(), mean))
        series.append(
            {
                "date": target.isoformat(),
                "value": round(max(0.0, prediction), 2),
                "lower": round(max(0.0, prediction - 1.96 * std), 2),
                "upper": round(max(0.0, prediction + 1.96 * std), 2),
            }
        )

    total = float(sum(item["value"] for item in series))
    note = "Data historis belum cukup untuk Holt-Winters; dipakai rata-rata bergerak per hari."
    if reason:
        note = f"{note} {reason}"

    result = {
        "method": "moving_average",
        "trained": False,
        "metrics": {},
        "residual_std": round(std, 3),
        "horizon": horizon,
        "daily_avg": round(total / horizon, 2) if horizon else 0.0,
        "total": round(total, 2),
        "series": series,
        "history": _history(daily),
        "feature_importance": [],
        "note": note,
    }

    registry.save_model(
        "forecast",
        {"method": "moving_average", "mean": mean, "std": std, "by_dow": dow_mean},
        {
            "label": "Demand Forecast",
            "method": "moving_average",
            "metrics": {},
            "trained_rows": int(len(daily)),
            "note": note,
        },
    )

    return result


def _holt_winters_result(daily: list[dict[str, Any]]) -> dict[str, Any]:
    values = np.array([float(row["qty"]) for row in daily], dtype=float)
    horizon = settings.forecast_horizon
    metrics: dict[str, float | None] = {}

    if len(values) >= 21:
        holdout = min(14, max(3, len(values) // 5))
        train_values = values[:-holdout]
        if len(train_values) >= 14:
            try:
                holdout_forecasts, _, _ = _holt_winters(train_values, season=7, horizon=holdout)
                metrics = _metrics(values[-holdout:], np.array(holdout_forecasts, dtype=float))
            except Exception:
                metrics = {}

    forecasts, residual_std, parameters = _holt_winters(values, season=7, horizon=horizon)
    residual_std = max(0.5, residual_std)
    series = _series(daily, forecasts, residual_std)
    total = float(sum(item["value"] for item in series))

    note = (
        "Holt-Winters aditif musiman mingguan; parameter smoothing dipilih lewat grid search "
        "dan dievaluasi pada holdout terakhir."
    )

    result = {
        "method": "holt_winters",
        "trained": True,
        "metrics": metrics,
        "residual_std": round(residual_std, 3),
        "horizon": horizon,
        "daily_avg": round(total / horizon, 2) if horizon else 0.0,
        "total": round(total, 2),
        "series": series,
        "history": _history(daily),
        "feature_importance": [],
        "note": note,
    }

    registry.save_model(
        "forecast",
        {"method": "holt_winters", "season": 7, **parameters},
        {
            "label": "Demand Forecast",
            "method": "holt_winters",
            "metrics": metrics,
            "trained_rows": int(len(daily)),
            "horizon": horizon,
            "note": note,
        },
    )

    return result


def train_demand_forecast(daily: list[dict[str, Any]]) -> dict[str, Any]:
    if not daily:
        raise ValueError("Data harian kosong.")

    values = np.array([float(row["qty"]) for row in daily], dtype=float)
    if len(values) < 14 or float(values.sum()) <= 0:
        return _moving_average(daily)

    try:
        return _holt_winters_result(daily)
    except Exception as exc:  # noqa: BLE001 - fallback harus tetap tampil
        return _moving_average(daily, f"Holt-Winters tidak dapat dijalankan ({exc.__class__.__name__}).")
