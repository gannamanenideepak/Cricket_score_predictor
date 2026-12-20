"""
FastAPI prediction service for Cricket Score Predictor (Crease Master).
"""

from __future__ import annotations

import json
import os
import random
from typing import Dict, List, Literal, Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, model_validator

from api.db import cast_moment_vote, get_leaderboard, get_moment_votes, submit_score
from api.predictor import (
    FORMATS,
    ModelNotFoundError,
    get_algorithm_comparison,
    get_all_metrics,
    get_venues,
    predict_lr_score,
    predict_lstm_score,
    predict_match_score,
)

app = FastAPI(
    title="Cricket Score Predictor API",
    description="Predicts final 1st-innings cricket scores from live mid-innings match state.",
    version="1.0.0",
)


def _get_allowed_origins() -> list[str]:
    origins = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]
    raw_env = os.getenv("ALLOWED_ORIGINS", "")
    for item in raw_env.split(","):
        cleaned = item.strip().rstrip("/")
        if cleaned and cleaned not in origins:
            origins.append(cleaned)
    return origins


app.add_middleware(
    CORSMiddleware,
    allow_origins=_get_allowed_origins(),
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


class PredictRequest(BaseModel):
    format: Literal["ipl", "t20", "odi"] = Field(
        ..., description="Cricket format: ipl, t20, or odi"
    )
    runs: int = Field(..., ge=0, description="Current total runs scored (>= 0)")
    wickets: int = Field(..., ge=0, le=10, description="Wickets fallen (0-10)")
    overs: float = Field(
        ...,
        ge=0.0,
        description="Overs completed in cricket notation (e.g. 12.3 = 12 overs, 3 balls)",
    )
    striker: int = Field(..., ge=0, description="Runs scored by the striker (>= 0)")
    non_striker: int = Field(
        ..., ge=0, description="Runs scored by the non-striker (>= 0)"
    )
    model_type: Literal["lstm", "rf", "lr"] = Field(
        default="rf", description="Prediction model: lstm, rf, or lr"
    )
    venue: Optional[str] = Field(
        default=None, description="Stadium name for LSTM venue over-by-over RR lookup"
    )
    runs_last_5: Optional[int] = Field(
        default=None, ge=0, description="Runs scored in the last 5 overs (>= 0)"
    )
    wickets_last_5: Optional[int] = Field(
        default=None, ge=0, le=10, description="Wickets fallen in the last 5 overs (0-10)"
    )

    @model_validator(mode="after")
    def validate_cricket_rules(self) -> "PredictRequest":
        max_overs = FORMATS[self.format]["max_overs"]
        if self.overs > max_overs:
            raise ValueError(
                f"Overs ({self.overs}) cannot exceed {max_overs}.0 for {self.format.upper()}."
            )

        # Validate cricket ball notation (decimal part must be 0..6, e.g. 12.3; reject 12.7)
        completed_overs = int(self.overs)
        remainder = round((self.overs - completed_overs) * 10, 6)
        ball = int(round(remainder))
        if abs(remainder - ball) > 1e-4 or ball < 0 or ball > 6:
            raise ValueError(
                f"Invalid overs notation ({self.overs}). The decimal part represents balls (0-6), e.g., 12.3."
            )

        if completed_overs == max_overs and ball > 0:
            raise ValueError(
                f"Overs ({self.overs}) cannot exceed {max_overs}.0 for {self.format.upper()}."
            )

        if self.striker + self.non_striker > self.runs:
            raise ValueError(
                f"Striker ({self.striker}) + non-striker ({self.non_striker}) runs cannot exceed total runs ({self.runs})."
            )

        if self.runs_last_5 is not None and self.runs_last_5 > self.runs:
            raise ValueError(
                f"Runs in last 5 overs ({self.runs_last_5}) cannot exceed total runs ({self.runs})."
            )

        if self.wickets_last_5 is not None and self.wickets_last_5 > self.wickets:
            raise ValueError(
                f"Wickets in last 5 overs ({self.wickets_last_5}) cannot exceed total wickets ({self.wickets})."
            )

        return self


@app.get("/health")
def health_check():
    """Fast liveness/wake-up endpoint. Never loads ML models."""
    return {"status": "ok", "service": "cricket-score-predictor-api"}


@app.get("/venues")
def read_venues():
    """Return available stadium names with popular IPL venues sorted first."""
    try:
        return {"venues": get_venues()}
    except ModelNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.get("/metrics")
def read_metrics():
    """Return saved model evaluation metrics and feature importances for all formats."""
    try:
        return get_all_metrics()
    except ModelNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.get("/comparison")
def read_comparison():
    """Return verified 3-model benchmark comparison (Sequence LSTM, Random Forest, Linear Regression)."""
    try:
        return get_algorithm_comparison()
    except ModelNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.post("/predict")
def predict(payload: PredictRequest):
    """Predict final innings total from current match state."""
    try:
        if payload.model_type == "lstm":
            return predict_lstm_score(
                runs=payload.runs,
                wickets=payload.wickets,
                overs=payload.overs,
                striker=payload.striker,
                non_striker=payload.non_striker,
                venue=payload.venue,
                runs_last_5=payload.runs_last_5,
                wickets_last_5=payload.wickets_last_5,
            )
        if payload.model_type == "lr":
            return predict_lr_score(
                runs=payload.runs,
                wickets=payload.wickets,
                overs=payload.overs,
                striker=payload.striker,
                non_striker=payload.non_striker,
            )
        return predict_match_score(
            format_key=payload.format,
            runs=payload.runs,
            wickets=payload.wickets,
            overs=payload.overs,
            striker=payload.striker,
            non_striker=payload.non_striker,
        )
    except ModelNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


_GUESS_SNAPSHOTS_CACHE: Optional[List[Dict]] = None


def _get_guess_snapshots() -> List[Dict]:
    global _GUESS_SNAPSHOTS_CACHE
    if _GUESS_SNAPSHOTS_CACHE is None:
        snap_path = os.path.join(
            os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
            "models",
            "ipl_guess_snapshots.json",
        )
        if not os.path.exists(snap_path):
            raise HTTPException(status_code=503, detail="Guess snapshots file not found.")
        with open(snap_path, "r", encoding="utf-8") as f:
            _GUESS_SNAPSHOTS_CACHE = json.load(f)
    return _GUESS_SNAPSHOTS_CACHE


def _score_guess(guess: int, actual: int) -> int:
    """Score a single guess out of 50 marks (within 2 runs = full 50 marks)."""
    diff = abs(int(guess) - int(actual))
    if diff <= 2:
        return 50
    return max(0, int(round(50.0 - (diff - 2) * 1.25)))


class GuessAnswerItem(BaseModel):
    snapshot_id: int
    user_guess: int = Field(..., ge=0, le=400)


class GuessEvaluateRequest(BaseModel):
    player_name: str = Field(..., min_length=1, max_length=32)
    answers: List[GuessAnswerItem] = Field(..., min_length=2, max_length=2)


@app.get("/game/guess/round")
def get_guess_round():
    """Return 2 random unseen IPL match snapshots (without actual totals or teams)."""
    snapshots = _get_guess_snapshots()
    chosen = random.sample(snapshots, k=2)
    return {
        "total_questions": 2,
        "marks_per_question": 50,
        "max_score": 100,
        "questions": [
            {
                "snapshot_id": q["id"],
                "venue": q["venue"],
                "overs": q["overs"],
                "runs": q["runs"],
                "wickets": q["wickets"],
                "striker": q["striker"],
                "non_striker": q["non_striker"],
                "runs_last_5": q["runs_last_5"],
                "wickets_last_5": q["wickets_last_5"],
            }
            for q in chosen
        ],
    }


@app.post("/game/guess/evaluate")
def evaluate_guess_round(payload: GuessEvaluateRequest):
    """Evaluate 2 user guesses vs Sequence LSTM & actual IPL totals, and update Top 10 leaderboard."""
    snapshots_by_id = {s["id"]: s for s in _get_guess_snapshots()}
    results = []
    user_total_marks = 0
    lstm_total_marks = 0

    for item in payload.answers:
        snap = snapshots_by_id.get(item.snapshot_id)
        if snap is None:
            raise HTTPException(status_code=404, detail=f"Snapshot {item.snapshot_id} not found.")

        lstm_res = predict_lstm_score(
            runs=snap["runs"],
            wickets=snap["wickets"],
            overs=snap["overs"],
            striker=snap["striker"],
            non_striker=snap["non_striker"],
            venue=snap["venue"],
            runs_last_5=snap["runs_last_5"],
            wickets_last_5=snap["wickets_last_5"],
        )
        lstm_pred = int(lstm_res["predicted"])
        actual = int(snap["actual_total"])
        user_marks = _score_guess(item.user_guess, actual)
        lstm_marks = _score_guess(lstm_pred, actual)
        user_diff = abs(item.user_guess - actual)
        lstm_diff = abs(lstm_pred - actual)

        user_total_marks += user_marks
        lstm_total_marks += lstm_marks

        results.append(
            {
                "snapshot_id": snap["id"],
                "venue": snap["venue"],
                "overs": snap["overs"],
                "runs": snap["runs"],
                "wickets": snap["wickets"],
                "bat_team": snap["bat_team"],
                "bowl_team": snap["bowl_team"],
                "date": snap["date"],
                "actual_total": actual,
                "user_guess": item.user_guess,
                "lstm_predicted": lstm_pred,
                "user_marks": user_marks,
                "lstm_marks": lstm_marks,
                "user_diff": user_diff,
                "lstm_diff": lstm_diff,
                "beat_lstm": user_diff < lstm_diff,
            }
        )

    lb_res = submit_score("guess_score", payload.player_name, user_total_marks)
    return {
        "user_total_score": user_total_marks,
        "lstm_total_score": lstm_total_marks,
        "max_score": 100,
        "results": results,
        **lb_res,
    }


@app.get("/leaderboard")
def read_leaderboard(
    game: str = Query(default="guess_score"),
    limit: int = Query(default=10, ge=1, le=25),
):
    """Return top players for a given game."""
    return {"game_id": game, "leaderboard": get_leaderboard(game, limit=limit)}


class MomentVoteRequest(BaseModel):
    category: Literal["2026", "historic"]
    moment_id: str = Field(..., min_length=1, max_length=128)
    voter_id: str = Field(..., min_length=1, max_length=128)

    @model_validator(mode="after")
    def validate_non_blank(self) -> "MomentVoteRequest":
        if not self.moment_id.strip():
            raise ValueError("moment_id cannot be blank.")
        if not self.voter_id.strip():
            raise ValueError("voter_id cannot be blank.")
        return self


@app.get("/srh/votes")
def read_srh_votes(
    category: Literal["2026", "historic"] = Query(default="2026"),
    voter_id: Optional[str] = Query(default=None),
):
    """Return aggregated SRH moment vote counts for a category."""
    return get_moment_votes(category=category, voter_id=voter_id)


@app.post("/srh/vote")
def submit_srh_vote(payload: MomentVoteRequest):
    """Cast or switch a voter's single active SRH moment vote in a category."""
    return cast_moment_vote(
        category=payload.category,
        moment_id=payload.moment_id.strip(),
        voter_id=payload.voter_id.strip(),
    )
