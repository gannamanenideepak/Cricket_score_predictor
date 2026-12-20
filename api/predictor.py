"""
Lean prediction and metrics loader for the FastAPI service.
Uses only numpy, scikit-learn, and joblib (no pandas/streamlit/plotly).
Never trains models at runtime.
"""

from __future__ import annotations

import json
import os
from typing import Any, Dict, List, Optional, Tuple

import joblib
import numpy as np

FORMATS: Dict[str, Dict[str, Any]] = {
    "ipl": {"name": "IPL (Indian Premier League)", "max_overs": 20, "par_score": 161},
    "t20": {"name": "T20 International (T20I)", "max_overs": 20, "par_score": 159},
    "odi": {"name": "ODI (One Day International)", "max_overs": 50, "par_score": 256},
}

FEATURE_NAMES = ["runs", "wickets", "overs", "striker", "non_striker"]

LSTM_SEQ_LEN = 20

POPULAR_IPL_VENUES: List[str] = [
    "Wankhede Stadium",
    "M Chinnaswamy Stadium",
    "Eden Gardens",
    "MA Chidambaram Stadium, Chepauk",
    "Feroz Shah Kotla",
    "Rajiv Gandhi International Stadium, Uppal",
    "Sawai Mansingh Stadium",
    "Punjab Cricket Association IS Bindra Stadium, Mohali",
    "Punjab Cricket Association Stadium, Mohali",
    "Maharashtra Cricket Association Stadium",
    "Sardar Patel Stadium, Motera",
    "Dr DY Patil Sports Academy",
    "Brabourne Stadium",
    "Dubai International Cricket Stadium",
    "Sharjah Cricket Stadium",
    "Sheikh Zayed Stadium",
]

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODEL_DIR = os.path.join(BASE_DIR, "models")

_MODEL_CACHE: Dict[str, Tuple[Any, Any]] = {}
_METRICS_CACHE: Dict[str, Dict[str, Any]] = {}
_LSTM_WEIGHTS_CACHE: Optional[Dict[str, np.ndarray]] = None
_VENUE_STATS_CACHE: Optional[Dict[str, Any]] = None
_LR_CACHE: Optional[Tuple[Any, Any]] = None
_COMPARISON_CACHE: Optional[Dict[str, Any]] = None


class ModelNotFoundError(RuntimeError):
    """Raised when a required pre-trained model artifact is missing."""


def _artifact_path(format_key: str, kind: str) -> str:
    return os.path.join(MODEL_DIR, f"{format_key}_{kind}.joblib")


def get_model_and_scaler(format_key: str) -> Tuple[Any, Any]:
    """Lazy-load and cache the pre-trained Random Forest model and scaler for a format."""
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


def get_lstm_weights() -> Dict[str, np.ndarray]:
    """Lazy-load and cache pure-NumPy LSTM weights from models/t20_lstm_weights.npz."""
    global _LSTM_WEIGHTS_CACHE
    if _LSTM_WEIGHTS_CACHE is not None:
        return _LSTM_WEIGHTS_CACHE

    weights_path = os.path.join(MODEL_DIR, "t20_lstm_weights.npz")
    if not os.path.exists(weights_path):
        raise ModelNotFoundError("Pre-trained LSTM weights (t20_lstm_weights.npz) were not found in models/.")

    with np.load(weights_path) as data:
        _LSTM_WEIGHTS_CACHE = {k: data[k].astype(np.float32) for k in data.files}
    return _LSTM_WEIGHTS_CACHE


def get_venue_stats() -> Dict[str, Any]:
    """Lazy-load and cache stadium stats from models/t20_venue_stats.json."""
    global _VENUE_STATS_CACHE
    if _VENUE_STATS_CACHE is not None:
        return _VENUE_STATS_CACHE

    stats_path = os.path.join(MODEL_DIR, "t20_venue_stats.json")
    if not os.path.exists(stats_path):
        raise ModelNotFoundError("Venue stats (t20_venue_stats.json) were not found in models/.")

    with open(stats_path, "r", encoding="utf-8") as f:
        _VENUE_STATS_CACHE = json.load(f)
    return _VENUE_STATS_CACHE


def get_lr_model_and_scaler() -> Tuple[Any, Any]:
    """Lazy-load and cache the pre-trained Linear Regression model and scaler."""
    global _LR_CACHE
    if _LR_CACHE is not None:
        return _LR_CACHE

    lr_path = os.path.join(MODEL_DIR, "t20_lr_model.joblib")
    if not os.path.exists(lr_path):
        raise ModelNotFoundError("Pre-trained Linear Regression model (t20_lr_model.joblib) was not found in models/.")

    bundle = joblib.load(lr_path)
    _LR_CACHE = (bundle["model"], bundle["scaler"])
    return _LR_CACHE


def get_venues() -> List[str]:
    """Return IPL stadium names only, with popular IPL venues sorted first."""
    stats = get_venue_stats()
    ipl_venues = set(stats.get("ipl_venues") or stats.get("venue_avg_total", {}).keys())
    popular = [v for v in POPULAR_IPL_VENUES if v in ipl_venues]
    popular_set = set(popular)
    others = sorted(v for v in ipl_venues if v not in popular_set)
    return popular + others


def _overs_to_balls(overs: float) -> Tuple[int, int, float]:
    """Convert cricket overs notation (e.g. 12.3) to (total_balls, balls_in_over, effective_overs)."""
    completed_overs = int(overs)
    balls_in_over = min(max(int(round((overs - completed_overs) * 10)), 0), 5)
    total_balls = completed_overs * 6 + balls_in_over
    effective_overs = max(completed_overs + (balls_in_over / 6.0), 0.1)
    return total_balls, balls_in_over, effective_overs


def _format_prediction_response(
    raw_pred: float,
    runs: int,
    wickets: int,
    overs: float,
    max_overs: int = 20,
    margin: int = 12,
) -> Dict[str, Any]:
    """Build standardized prediction analytics dictionary."""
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

    _, _, effective_overs = _overs_to_balls(overs)
    crr = runs / effective_overs
    overs_left = max_overs - effective_overs
    balls_left = int(round(overs_left * 6))
    crr_projection = int(round(runs + (crr * overs_left)))

    predicted = max(float(runs), round(raw_pred, 1))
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
    margin = 12 if format_key in ("ipl", "t20") else 20

    if wickets >= 10 or overs >= max_overs:
        return _format_prediction_response(float(runs), runs, wickets, overs, max_overs, margin)

    input_data = np.array([[runs, wickets, overs, striker, non_striker]], dtype=float)
    input_scaled = scaler.transform(input_data)
    raw_pred = float(model.predict(input_scaled)[0])
    return _format_prediction_response(raw_pred, runs, wickets, overs, max_overs, margin)


def predict_lr_score(
    runs: int,
    wickets: int,
    overs: float,
    striker: int,
    non_striker: int,
) -> Dict[str, Any]:
    """Run inference using the cached 5-feature Linear Regression model."""
    model, scaler = get_lr_model_and_scaler()
    if wickets >= 10 or overs >= 20:
        return _format_prediction_response(float(runs), runs, wickets, overs, max_overs=20, margin=12)

    input_data = np.array([[runs, wickets, overs, striker, non_striker]], dtype=float)
    input_scaled = scaler.transform(input_data)
    raw_pred = float(model.predict(input_scaled)[0])
    return _format_prediction_response(raw_pred, runs, wickets, overs, max_overs=20, margin=12)


def _numpy_lstm_forward(X_seq: np.ndarray, weights: Dict[str, np.ndarray]) -> np.ndarray:
    """Exact pure-NumPy forward pass matching Residual CricketScoreLSTM in train_lstm.py."""
    w_ih = weights["w_ih"]
    w_hh = weights["w_hh"]
    b_ih = weights["b_ih"]
    b_hh = weights["b_hh"]
    fc1_w = weights["fc1_w"]
    fc1_b = weights["fc1_b"]
    fc2_w = weights["fc2_w"]
    fc2_b = weights["fc2_b"]
    skip_w = weights["skip_w"]
    skip_b = weights["skip_b"]

    batch_size, seq_len, _ = X_seq.shape
    hidden_size = w_hh.shape[1]
    h = np.zeros((batch_size, hidden_size), dtype=np.float32)
    c = np.zeros((batch_size, hidden_size), dtype=np.float32)

    def sigmoid(z: np.ndarray) -> np.ndarray:
        z = np.clip(z, -40.0, 40.0)
        return 1.0 / (1.0 + np.exp(-z))

    for t in range(seq_len):
        gates = X_seq[:, t, :] @ w_ih.T + b_ih + h @ w_hh.T + b_hh
        i, f, g, o = np.split(gates, 4, axis=1)
        i = sigmoid(i)
        f = sigmoid(f)
        g = np.tanh(g)
        o = sigmoid(o)
        c = f * c + i * g
        h = o * np.tanh(c)

    z1 = np.maximum(0.0, h @ fc1_w.T + fc1_b)
    lstm_out = (z1 @ fc2_w.T + fc2_b).squeeze(-1)
    skip_out = (X_seq[:, -1, :] @ skip_w.T + skip_b).squeeze(-1)
    return skip_out + lstm_out


def predict_lstm_score(
    runs: int,
    wickets: int,
    overs: float,
    striker: int,
    non_striker: int,
    venue: Optional[str] = None,
    runs_last_5: Optional[int] = None,
    wickets_last_5: Optional[int] = None,
) -> Dict[str, Any]:
    """Run pure-NumPy 20-step Sequence LSTM inference with stadium over-by-over RR."""
    weights = get_lstm_weights()
    venue_stats = get_venue_stats()

    if wickets >= 10 or overs >= 20:
        return _format_prediction_response(float(runs), runs, wickets, overs, max_overs=20, margin=12)

    total_balls, _, effective_overs = _overs_to_balls(overs)

    if runs_last_5 is None:
        runs_last_5 = min(runs, int(round(runs * min(effective_overs, 5.0) / max(effective_overs, 0.1))))
    if wickets_last_5 is None:
        wickets_last_5 = min(wickets, int(round(wickets * min(effective_overs, 5.0) / max(effective_overs, 0.1))))

    g_total = float(venue_stats["global_avg_total"])
    g_rr = venue_stats["global_over_rr"]
    v_totals = venue_stats["venue_avg_total"]
    v_rrs = venue_stats["venue_over_rr"]

    venue_key = venue if venue else ""
    venue_avg_total = float(v_totals.get(venue_key, g_total))
    venue_rr_curve = v_rrs.get(venue_key, g_rr)

    window_balls = max(total_balls, 1)
    steps = min(window_balls, LSTM_SEQ_LEN)
    recent_span = float(min(window_balls, 30))
    step_delta_runs = float(runs_last_5) / recent_span
    step_delta_wickets = float(wickets_last_5) / recent_span

    scaler_mean = weights["scaler_mean"]
    scaler_scale = weights["scaler_scale"]

    seq = np.zeros((1, LSTM_SEQ_LEN, len(scaler_mean)), dtype=np.float32)

    for idx in range(steps):
        # k = steps - 1 .. 0 (k=0 is current ball)
        k = steps - 1 - idx
        b_t = max(total_balls - k, 0)
        ov_t = float(b_t // 6) + float(b_t % 6) / 10.0
        ov_float_t = max(float(b_t) / 6.0, 1.0 / 6.0)

        runs_t = max(0.0, float(runs) - k * step_delta_runs)
        wickets_t = max(0.0, float(wickets) - k * step_delta_wickets)
        striker_t = max(0.0, float(striker) - k * step_delta_runs * 0.6)
        non_striker_t = max(0.0, float(non_striker) - k * step_delta_runs * 0.4)

        scale_5 = min(float(max(b_t, 1)), 30.0) / recent_span
        rl5_t = max(0.0, float(runs_last_5) * scale_5)
        wl5_t = max(0.0, float(wickets_last_5) * scale_5)

        crr_t = min(runs_t / ov_float_t, 36.0)
        recent_rr_t = min(rl5_t / min(ov_float_t, 5.0), 36.0)
        balls_left_t = max(120.0 - float(b_t), 0.0)
        wickets_in_hand_t = max(10.0 - wickets_t, 0.0)
        is_pp = 1.0 if ov_t < 6.0 else 0.0
        is_mid = 1.0 if (6.0 <= ov_t < 15.0) else 0.0
        is_death = 1.0 if ov_t >= 15.0 else 0.0
        is_ipl = 1.0

        ob_t = min(max(int(np.ceil(max(b_t, 1) / 6.0)), 1), 20)
        v_over_rr_t = float(venue_rr_curve[ob_t - 1])
        runs_above_par_t = runs_t - v_over_rr_t * ov_float_t

        feat = np.array(
            [
                runs_t,
                wickets_t,
                ov_t,
                striker_t,
                non_striker_t,
                rl5_t,
                wl5_t,
                crr_t,
                recent_rr_t,
                balls_left_t,
                wickets_in_hand_t,
                is_pp,
                is_mid,
                is_death,
                is_ipl,
                venue_avg_total,
                v_over_rr_t,
                runs_above_par_t,
                step_delta_runs,
                step_delta_wickets,
            ],
            dtype=np.float32,
        )
        seq_pos = LSTM_SEQ_LEN - steps + idx
        seq[0, seq_pos, :] = (feat - scaler_mean) / scaler_scale

    pred_norm = float(_numpy_lstm_forward(seq, weights)[0])
    target_mean = float(weights["target_mean"][0])
    target_std = float(weights["target_std"][0])
    raw_pred = pred_norm * target_std + target_mean
    raw_pred = min(raw_pred, float(max(runs, 360)))
    return _format_prediction_response(raw_pred, runs, wickets, overs, max_overs=20, margin=12)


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


def get_algorithm_comparison() -> Dict[str, Any]:
    """Return verified 3-model comparison (Sequence LSTM, Random Forest, Linear Regression)."""
    global _COMPARISON_CACHE
    if _COMPARISON_CACHE is not None:
        return _COMPARISON_CACHE

    comp_path = os.path.join(MODEL_DIR, "t20_model_comparison.json")
    if not os.path.exists(comp_path):
        raise ModelNotFoundError("Model comparison (t20_model_comparison.json) was not found in models/.")

    with open(comp_path, "r", encoding="utf-8") as f:
        raw = json.load(f)

    metadata_map = {
        "lstm": {
            "id": "lstm",
            "name": "Sequence LSTM",
            "hyperparams": "20-ball sequence + Stadium RR",
            "is_active": True,
        },
        "rf_5": {
            "id": "rf",
            "name": "Random Forest",
            "hyperparams": "80 trees, max_depth=16 (5 base features)",
            "is_active": False,
        },
        "lr_5": {
            "id": "lr",
            "name": "Linear Regression",
            "hyperparams": "OLS + StandardScaler (5 base features)",
            "is_active": False,
        },
    }

    filtered_algos = []
    for algo in raw.get("algorithms", []):
        algo_id = algo.get("id")
        if algo_id not in metadata_map:
            continue
        meta = metadata_map[algo_id]
        filtered_algos.append(
            {
                "id": meta["id"],
                "name": meta["name"],
                "hyperparams": meta["hyperparams"],
                "is_active": meta["is_active"],
                "r2": algo["r2"],
                "mae": algo["mae"],
                "rmse": algo["rmse"],
                "acc10": algo["acc10"],
                "acc20": algo["acc20"],
            }
        )

    _COMPARISON_CACHE = {
        "dataset": raw["dataset"],
        "split": raw["split"],
        "train_samples": raw["train_samples"],
        "test_samples": raw["test_samples"],
        "best_algorithm": "Sequence LSTM",
        "algorithms": filtered_algos,
    }
    return _COMPARISON_CACHE
