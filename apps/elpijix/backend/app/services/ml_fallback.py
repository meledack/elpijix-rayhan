"""NumPy fallbacks for the scikit-learn estimators used by the dashboard.

Smart App Control can block unsigned scikit-learn compiled extensions on the
demo machine.  These classes implement only the small estimator API surface
that :mod:`app.services.ml_engine` uses, so the dashboard keeps the same
response schema while running without scikit-learn.

The algorithms stay deliberately small and deterministic: bagged/boosted
ridge models for forecasting, robust z-scores for anomaly scoring, k-means
for persona clustering, SVD for PCA, and centroid cosine scores for category
classification.
"""

from __future__ import annotations

import math
from typing import Any

import numpy as np

BACKEND = "numpy-fallback"


def _matrix(values: Any) -> np.ndarray:
    matrix = np.asarray(values, dtype=float)
    if matrix.ndim == 1:
        matrix = matrix.reshape(-1, 1)
    return matrix


def _vector(values: Any) -> np.ndarray:
    return np.asarray(values, dtype=float).reshape(-1)


class StandardScaler:
    def __init__(self, **_: Any) -> None:
        self.mean_: np.ndarray = np.array([])
        self.scale_: np.ndarray = np.array([])

    def fit(self, X: Any, y: Any = None) -> "StandardScaler":
        matrix = _matrix(X)
        self.mean_ = matrix.mean(axis=0)
        scale = matrix.std(axis=0)
        scale[scale < 1e-9] = 1.0
        self.scale_ = scale
        return self

    def transform(self, X: Any) -> np.ndarray:
        return (_matrix(X) - self.mean_) / self.scale_

    def fit_transform(self, X: Any, y: Any = None) -> np.ndarray:
        return self.fit(X, y).transform(X)

    def inverse_transform(self, X: Any) -> np.ndarray:
        return _matrix(X) * self.scale_ + self.mean_


class Ridge:
    """Closed-form ridge regression with internal standardization."""

    def __init__(self, alpha: float = 1.0, fit_intercept: bool = True, **_: Any) -> None:
        self.alpha = max(0.0, float(alpha))
        self.fit_intercept = fit_intercept
        self.coef_: np.ndarray = np.array([])
        self.intercept_ = 0.0
        self._coef_std: np.ndarray = np.array([])
        self._mean: np.ndarray = np.array([])
        self._scale: np.ndarray = np.array([])

    def fit(self, X: Any, y: Any) -> "Ridge":
        matrix = _matrix(X)
        target = _vector(y)
        self._mean = matrix.mean(axis=0)
        scale = matrix.std(axis=0)
        scale[scale < 1e-9] = 1.0
        self._scale = scale
        normalized = (matrix - self._mean) / scale
        center = float(target.mean()) if self.fit_intercept else 0.0
        centered = target - center
        gram = normalized.T @ normalized + self.alpha * np.eye(normalized.shape[1])
        rhs = normalized.T @ centered
        try:
            coef = np.linalg.solve(gram, rhs)
        except np.linalg.LinAlgError:
            coef = np.linalg.lstsq(gram, rhs, rcond=None)[0]
        self._coef_std = coef
        self.coef_ = coef / scale
        self.intercept_ = float(center - self._mean @ self.coef_) if self.fit_intercept else 0.0
        return self

    def predict(self, X: Any) -> np.ndarray:
        matrix = _matrix(X)
        return matrix @ self.coef_ + self.intercept_

    @property
    def feature_importances_(self) -> np.ndarray:
        weights = np.abs(self._coef_std)
        total = float(weights.sum())
        if total <= 0:
            return np.full_like(weights, 1.0 / max(1, len(weights)))
        return weights / total


class Pipeline:
    def __init__(self, steps: list[Any]) -> None:
        self.steps = steps

    def fit(self, X: Any, y: Any = None) -> "Pipeline":
        current = X
        for step in self.steps[:-1]:
            current = step.fit_transform(current, y)
        self.steps[-1].fit(current, y)
        return self

    def predict(self, X: Any) -> np.ndarray:
        current = X
        for step in self.steps[:-1]:
            current = step.transform(current)
        return self.steps[-1].predict(current)


def make_pipeline(*steps: Any) -> Pipeline:
    return Pipeline(list(steps))


class PCA:
    def __init__(self, n_components: int | None = None, random_state: Any = None, **_: Any) -> None:
        self.n_components = n_components
        self.mean_: np.ndarray = np.array([])
        self.components_: np.ndarray = np.array([])
        self.explained_variance_ratio_: np.ndarray = np.array([])

    def fit(self, X: Any, y: Any = None) -> "PCA":
        matrix = _matrix(X)
        self.mean_ = matrix.mean(axis=0)
        centered = matrix - self.mean_
        _, singular, vt = np.linalg.svd(centered, full_matrices=False)
        count = int(self.n_components or min(matrix.shape))
        count = max(1, min(count, vt.shape[0]))
        self.components_ = vt[:count]
        variance = (singular**2) / max(1, matrix.shape[0] - 1)
        total = float(variance.sum())
        self.explained_variance_ratio_ = variance[:count] / total if total > 0 else np.zeros(count)
        return self

    def transform(self, X: Any) -> np.ndarray:
        return (_matrix(X) - self.mean_) @ self.components_.T

    def fit_transform(self, X: Any, y: Any = None) -> np.ndarray:
        return self.fit(X, y).transform(X)


class KMeans:
    """Small deterministic k-means++ implementation."""

    def __init__(
        self,
        n_clusters: int = 8,
        random_state: Any = None,
        n_init: int = 10,
        max_iter: int = 300,
        tol: float = 1e-6,
        **_: Any,
    ) -> None:
        self.n_clusters = max(1, int(n_clusters))
        self.random_state = random_state
        self.n_init = max(1, int(n_init))
        self.max_iter = max(1, int(max_iter))
        self.tol = float(tol)
        self.cluster_centers_: np.ndarray = np.array([])
        self.labels_: np.ndarray = np.array([], dtype=int)
        self.inertia_ = 0.0

    def _initialize(self, matrix: np.ndarray, rng: np.random.Generator) -> np.ndarray:
        centers = [matrix[int(rng.integers(len(matrix)))]]
        while len(centers) < self.n_clusters:
            distances = np.min(
                ((matrix[:, None, :] - np.asarray(centers)[None, :, :]) ** 2).sum(axis=2),
                axis=1,
            )
            total = float(distances.sum())
            if total <= 0:
                index = int(rng.integers(len(matrix)))
            else:
                index = int(rng.choice(len(matrix), p=distances / total))
            centers.append(matrix[index])
        return np.asarray(centers, dtype=float)

    def fit(self, X: Any, y: Any = None) -> "KMeans":
        matrix = _matrix(X)
        clusters = min(self.n_clusters, len(matrix))
        if clusters < 1:
            return self
        self.n_clusters = clusters
        rng = np.random.default_rng(self.random_state)
        best_centers: np.ndarray | None = None
        best_labels: np.ndarray | None = None
        best_inertia = math.inf
        for _ in range(self.n_init):
            centers = self._initialize(matrix, rng)
            labels = np.zeros(len(matrix), dtype=int)
            for _ in range(self.max_iter):
                distances = ((matrix[:, None, :] - centers[None, :, :]) ** 2).sum(axis=2)
                labels = distances.argmin(axis=1)
                next_centers = centers.copy()
                for cluster in range(self.n_clusters):
                    rows = matrix[labels == cluster]
                    if len(rows):
                        next_centers[cluster] = rows.mean(axis=0)
                    else:
                        farthest = int(distances[:, cluster].argmax())
                        next_centers[cluster] = matrix[farthest]
                if np.allclose(next_centers, centers, atol=self.tol):
                    centers = next_centers
                    break
                centers = next_centers
            distances = ((matrix[:, None, :] - centers[None, :, :]) ** 2).sum(axis=2)
            labels = distances.argmin(axis=1)
            inertia = float(distances[np.arange(len(matrix)), labels].sum())
            if inertia < best_inertia:
                best_inertia = inertia
                best_centers = centers
                best_labels = labels
        self.cluster_centers_ = best_centers if best_centers is not None else matrix[: self.n_clusters]
        self.labels_ = best_labels if best_labels is not None else np.zeros(len(matrix), dtype=int)
        self.inertia_ = best_inertia
        return self

    def fit_predict(self, X: Any, y: Any = None) -> np.ndarray:
        return self.fit(X, y).labels_


class IsolationForest:
    """Robust z-score anomaly detector with the IsolationForest API shape."""

    def __init__(
        self,
        n_estimators: int = 100,
        contamination: float | str = 0.1,
        random_state: Any = None,
        **_: Any,
    ) -> None:
        self.n_estimators = int(n_estimators)
        self.contamination = contamination
        self.random_state = random_state
        self.offset_ = 0.0
        self.center_: np.ndarray = np.array([])
        self.scale_: np.ndarray = np.array([])

    def fit(self, X: Any, y: Any = None) -> "IsolationForest":
        matrix = _matrix(X)
        self.center_ = np.median(matrix, axis=0)
        mad = np.median(np.abs(matrix - self.center_), axis=0)
        scale = 1.4826 * mad
        fallback = matrix.std(axis=0)
        scale[scale < 1e-9] = np.maximum(fallback[scale < 1e-9], 1.0)
        self.scale_ = scale
        scores = self.score_samples(matrix)
        contamination = self.contamination
        if isinstance(contamination, str):
            contamination = 0.1
        contamination = min(0.49, max(0.001, float(contamination)))
        self.offset_ = float(np.quantile(scores, contamination))
        return self

    def score_samples(self, X: Any) -> np.ndarray:
        matrix = _matrix(X)
        if not len(self.center_):
            return np.zeros(len(matrix))
        z_scores = np.abs((matrix - self.center_) / self.scale_)
        z_scores = np.minimum(z_scores, 25.0)
        anomaly = z_scores.mean(axis=1) + 0.5 * z_scores.max(axis=1)
        return -anomaly

    def decision_function(self, X: Any) -> np.ndarray:
        return self.score_samples(X) - self.offset_

    def predict(self, X: Any) -> np.ndarray:
        return np.where(self.decision_function(X) >= 0, 1, -1)


class RandomForestRegressor:
    """Bagged ridge ensemble used when tree DLLs are unavailable."""

    def __init__(self, n_estimators: int = 100, random_state: Any = None, **_: Any) -> None:
        self.n_estimators = max(1, min(int(n_estimators), 60))
        self.random_state = random_state
        self._models: list[tuple[np.ndarray, Ridge]] = []
        self._constant: float | None = None
        self.feature_importances_: np.ndarray = np.array([])

    def fit(self, X: Any, y: Any) -> "RandomForestRegressor":
        matrix = _matrix(X)
        target = _vector(y)
        if len(target) == 0:
            self._constant = 0.0
            return self
        if float(np.std(target)) < 1e-9:
            self._constant = float(target.mean())
            self.feature_importances_ = np.full(matrix.shape[1], 1.0 / max(1, matrix.shape[1]))
            return self
        rng = np.random.default_rng(self.random_state)
        n_features = matrix.shape[1]
        subset_size = max(2, min(n_features, int(math.sqrt(n_features)) * 2))
        importances = np.zeros(n_features)
        self._models = []
        for _ in range(self.n_estimators):
            rows = rng.integers(0, len(matrix), len(matrix))
            features = np.sort(rng.choice(n_features, subset_size, replace=False))
            model = Ridge(alpha=1.2 + 0.2 * float(rng.random())).fit(
                matrix[np.ix_(rows, features)], target[rows]
            )
            self._models.append((features, model))
            importance = np.abs(model._coef_std)
            importances[features] += importance / max(1e-9, float(importance.sum()))
        total = float(importances.sum())
        self.feature_importances_ = importances / total if total > 0 else np.full(n_features, 1.0 / n_features)
        return self

    def predict(self, X: Any) -> np.ndarray:
        matrix = _matrix(X)
        if self._constant is not None:
            return np.full(len(matrix), self._constant)
        if not self._models:
            return np.zeros(len(matrix))
        predictions = np.zeros(len(matrix))
        for features, model in self._models:
            predictions += model.predict(matrix[:, features])
        return predictions / len(self._models)


class GradientBoostingRegressor:
    """Boosted ridge stages with a GradientBoosting-shaped API."""

    def __init__(
        self,
        n_estimators: int = 100,
        learning_rate: float = 0.1,
        random_state: Any = None,
        **_: Any,
    ) -> None:
        self.n_estimators = max(1, min(int(n_estimators), 80))
        self.learning_rate = float(learning_rate)
        self.random_state = random_state
        self._models: list[Ridge] = []
        self._base = 0.0
        self.feature_importances_: np.ndarray = np.array([])

    def fit(self, X: Any, y: Any) -> "GradientBoostingRegressor":
        matrix = _matrix(X)
        target = _vector(y)
        if len(target) == 0:
            return self
        self._base = float(target.mean())
        current = np.full(len(target), self._base)
        importances = np.zeros(matrix.shape[1])
        self._models = []
        for _ in range(self.n_estimators):
            residual = target - current
            if float(np.std(residual)) < 1e-9:
                break
            model = Ridge(alpha=1.0).fit(matrix, residual)
            current += self.learning_rate * model.predict(matrix)
            self._models.append(model)
            importances += np.abs(model._coef_std)
        total = float(importances.sum())
        if total > 0:
            self.feature_importances_ = importances / total
        else:
            self.feature_importances_ = np.full(matrix.shape[1], 1.0 / max(1, matrix.shape[1]))
        return self

    def predict(self, X: Any) -> np.ndarray:
        matrix = _matrix(X)
        prediction = np.full(len(matrix), self._base)
        for model in self._models:
            prediction += self.learning_rate * model.predict(matrix)
        return prediction


class LinearSVC:
    """Centroid cosine classifier exposing the LinearSVC API subset."""

    def __init__(self, C: float = 1.0, class_weight: Any = None, random_state: Any = None, **_: Any) -> None:
        self.C = C
        self.class_weight = class_weight
        self.random_state = random_state
        self.classes_: np.ndarray = np.array([])
        self.centroids_: np.ndarray = np.array([])

    def fit(self, X: Any, y: Any) -> "LinearSVC":
        labels = np.asarray(y)
        classes = np.unique(labels)
        centroids = []
        for label in classes:
            rows = X[labels == label]
            if hasattr(rows, "toarray"):
                values = np.asarray(rows.mean(axis=0)).reshape(-1)
            else:
                values = np.asarray(rows, dtype=float).mean(axis=0)
            norm = float(np.linalg.norm(values))
            centroids.append(values / norm if norm > 0 else values)
        self.classes_ = classes
        self.centroids_ = np.vstack(centroids) if centroids else np.empty((0, 0))
        return self

    def decision_function(self, X: Any) -> np.ndarray:
        if not len(self.centroids_):
            return np.zeros((1, len(self.classes_)))
        scores = X @ self.centroids_.T
        return np.asarray(scores)

    def predict(self, X: Any) -> np.ndarray:
        scores = np.atleast_2d(self.decision_function(X))
        return self.classes_[scores.argmax(axis=1)]


def mean_absolute_error(y_true: Any, y_pred: Any) -> float:
    return float(np.mean(np.abs(_vector(y_true) - _vector(y_pred))))


def mean_squared_error(y_true: Any, y_pred: Any) -> float:
    difference = _vector(y_true) - _vector(y_pred)
    return float(np.mean(difference**2))


def r2_score(y_true: Any, y_pred: Any) -> float:
    truth = _vector(y_true)
    prediction = _vector(y_pred)
    total = float(np.sum((truth - truth.mean()) ** 2))
    if total <= 1e-12:
        return 0.0
    residual = float(np.sum((truth - prediction) ** 2))
    return 1.0 - residual / total
