"""
Lean prediction and metrics loader for the FastAPI service.
Uses only numpy, scikit-learn, and joblib (no pandas/streamlit/plotly).
Never trains models at runtime.
"""

from __future__ import annotations

import os
from typing import Any, Dict, Tuple

import joblib
import numpy as np

FORMATS: Dict[str, Dict[str, Any]] = {
    "ipl": {"name": "IPL (Indian Premier League)", "max_overs": 20, "par_score": 161},
    "t20": {"name": "T20 International (T20I)", "max_overs": 20, "par_score": 159},
    "odi": {"name": "ODI (One Day International)", "max_overs": 50, "par_score": 256},
}

FEATURE_NAMES = ["runs", "wickets", "overs", "striker", "non_striker"]

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODEL_DIR = os.path.join(BASE_DIR, "models")

_MODEL_CACHE: Dict[str, Tuple[Any, Any]] = {}
_METRICS_CACHE: Dict[str, Dict[str, Any]] = {}


class ModelNotFoundError(RuntimeError):
    """Raised when a required pre-trained model artifact is missing."""


def _artifact_path(format_key: str, kind: str) -> str:
    return os.path.join(MODEL_DIR, f"{format_key}_{kind}.joblib")


def get_model_and_scaler(format_key: str) -> Tuple[Any, Any]:
    """Lazy-load and cache the pre-trained model and scaler for a format."""
    if format_key in _MODEL_CACHE:
        return _MODEL_CACHE[format_key]

    model_path = _artifact_path(format_key, "model")
    scaler_path = _artifact_path(format_key, "scaler")

    if not os.path.exists(model_path) or not os.path.exists(scaler_path):
        raise ModelNotFoundError(
            f"Pre-trained model artifacts for format '{format_key}' were not found in models/."
        )

    model = joblib.load(model_path)
    scaler = joblib.load(scaler_path)
    _MODEL_CACHE[format_key] = (model, scaler)
    return model, scaler


def predict_match_score(
    format_key: str,
    runs: int,
    wickets: int,
    overs: float,
    striker: int,
    non_striker: int,
) -> Dict[str, Any]:
    """Run inference using the cached Random Forest model and return analytics."""
    model, scaler = get_model_and_scaler(format_key)
    max_overs = FORMATS[format_key]["max_overs"]

    if wickets >= 10 or overs >= max_overs:
        return {
            "predicted": int(runs),
            "min_score": int(runs),
            "max_score": int(runs),
            "crr": round(runs / max(overs, 0.1), 2),
            "crr_projection": int(runs),
            "remaining_overs": 0.0,
            "remaining_runs": 0,
            "balls_left": 0,
            "runs_per_remaining_over": 0.0,
        }

    completed_overs = int(overs)
    balls = int(round((overs - completed_overs) * 10))
    balls = min(max(balls, 0), 5)
    effective_overs = max(completed_overs + (balls / 6.0), 0.1)

    crr = runs / effective_overs
    overs_left = max_overs - effective_overs
    balls_left = int(round(overs_left * 6))
    crr_projection = int(round(runs + (crr * overs_left)))

    input_data = np.array([[runs, wickets, overs, striker, non_striker]], dtype=float)
    input_scaled = scaler.transform(input_data)
    raw_pred = float(model.predict(input_scaled)[0])

    predicted = max(float(runs), round(raw_pred, 1))
    margin = 12 if format_key in ("ipl", "t20") else 20
    remaining_ratio = overs_left / max_overs
    scaled_margin = max(4, round(margin * remaining_ratio))

    predicted_int = int(round(predicted))
    min_score = max(int(runs), int(round(predicted - scaled_margin)))
    max_score = int(round(predicted + scaled_margin))
    remaining_runs = max(0, int(round(predicted - runs)))

    return {
        "predicted": predicted_int,
        "min_score": min_score,
        "max_score": max_score,
        "crr": round(crr, 2),
        "crr_projection": crr_projection,
        "remaining_overs": round(overs_left, 1),
        "remaining_runs": remaining_runs,
        "balls_left": balls_left,
        "runs_per_remaining_over": round(remaining_runs / max(overs_left, 0.1), 2),
    }


def get_all_metrics() -> Dict[str, Dict[str, Any]]:
    """Return saved metrics and feature importances for all 3 cricket formats."""
    if len(_METRICS_CACHE) == len(FORMATS):
        return _METRICS_CACHE

    result: Dict[str, Dict[str, Any]] = {}
    for fmt in FORMATS:
        metrics_path = _artifact_path(fmt, "metrics")
        if not os.path.exists(metrics_path):
            raise ModelNotFoundError(
                f"Saved metrics for format '{fmt}' were not found in models/."
            )
        metrics = dict(joblib.load(metrics_path))
        model, _ = get_model_and_scaler(fmt)
        importances = {
            name: round(float(val), 4)
            for name, val in zip(FEATURE_NAMES, model.feature_importances_)
        }
        result[fmt] = {
            **metrics,
            "name": FORMATS[fmt]["name"],
            "max_overs": FORMATS[fmt]["max_overs"],
            "par_score": FORMATS[fmt]["par_score"],
            "feature_importances": importances,
        }

    _METRICS_CACHE.update(result)
    return result
