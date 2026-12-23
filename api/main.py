"""
FastAPI prediction service for Cricket Score Predictor (Crease Master).
"""

from __future__ import annotations

from html import escape
import json
import os
import random
from typing import Any, Dict, List, Literal, Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field, model_validator

from api.db import (
    cast_moment_vote,
    get_admin_overview,
    get_leaderboard,
    get_moment_votes,
    get_umpire_leaderboard,
    pick_umpire_round_ids,
    record_site_visit,
    submit_score,
    submit_umpire_score,
)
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
    allow_origin_regex=r"https://.*\.vercel\.app",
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

        try:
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
        except ModelNotFoundError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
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

    try:
        lb_res = submit_score("guess_score", payload.player_name, user_total_marks)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {
        "user_total_score": user_total_marks,
        "lstm_total_score": lstm_total_marks,
        "max_score": 100,
        "results": results,
        **lb_res,
    }


class SuperOverSubmitRequest(BaseModel):
    player_name: str = Field(..., min_length=1, max_length=32)
    runs: int = Field(..., ge=0, le=100)
    wickets: int = Field(..., ge=0, le=2)
    balls: int = Field(..., ge=0, le=6)


@app.post("/game/super-over/submit")
def submit_super_over_score(payload: SuperOverSubmitRequest):
    """Save Super Over score and return updated Global Top 10 leaderboard."""
    try:
        lb_res = submit_score("super_over", payload.player_name, payload.runs)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {
        "runs": payload.runs,
        "wickets": payload.wickets,
        "balls": payload.balls,
        **lb_res,
    }


@app.get("/leaderboard")
def read_leaderboard(
    game: str = Query(default="guess_score"),
    limit: int = Query(default=10, ge=1, le=25),
):
    """Return top players for a given game."""
    return {"game_id": game, "leaderboard": get_leaderboard(game, limit=limit)}


# ---------------------------------------------------------------------------
# Third Umpire Craft (LBW + Run Out, 100+100 scenarios, persistent Top 10)
# ---------------------------------------------------------------------------

UmpireMode = Literal["lbw", "runout", "combined"]
_UMPIRE_POOL_CACHE: Dict[str, List[Dict[str, Any]]] = {}
_SECRET_FIELDS = {"verdict", "deciding_rule", "explanation", "category", "contact_type"}


def _get_umpire_pool(mode: Literal["lbw", "runout"]) -> List[Dict[str, Any]]:
    if mode not in _UMPIRE_POOL_CACHE:
        fname = "lbw_scenarios.json" if mode == "lbw" else "runout_scenarios.json"
        root_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        path = os.path.join(root_dir, "api", "data", fname)
        if not os.path.exists(path):
            raise HTTPException(status_code=500, detail=f"{fname} not generated.")
        with open(path, encoding="utf-8") as f:
            _UMPIRE_POOL_CACHE[mode] = json.load(f)
    return _UMPIRE_POOL_CACHE[mode]


def _sanitize_umpire_scenario(rec: Dict[str, Any]) -> Dict[str, Any]:
    return {k: v for k, v in rec.items() if k not in _SECRET_FIELDS}


class UmpireRoundRequest(BaseModel):
    player_name: str = Field(..., min_length=1, max_length=24)
    mode: UmpireMode


class UmpireCheckRequest(BaseModel):
    mode: UmpireMode
    scenario_id: str = Field(..., min_length=1, max_length=32)
    choice: Literal["OUT", "NOT OUT", "TIMEOUT"]
    decision_time_ms: int = Field(..., ge=0, le=15000)


class UmpireAnswerItem(BaseModel):
    scenario_id: str = Field(..., min_length=1, max_length=32)
    choice: Literal["OUT", "NOT OUT", "TIMEOUT"]
    decision_time_ms: int = Field(..., ge=0, le=15000)


class UmpireSubmitRequest(BaseModel):
    player_name: str = Field(..., min_length=1, max_length=24)
    mode: UmpireMode
    answers: List[UmpireAnswerItem] = Field(..., min_length=3, max_length=6)

    @model_validator(mode="after")
    def validate_answer_count(self) -> "UmpireSubmitRequest":
        expected = 6 if self.mode == "combined" else 3
        if len(self.answers) != expected:
            raise ValueError(f"Expected {expected} answers for mode={self.mode}.")
        return self


@app.post("/game/umpire/round")
def start_umpire_round(payload: UmpireRoundRequest):
    """Return 3 (or 6 combined: 3 LBW + 3 Run Out) random unseen scenarios without leaking verdicts."""
    if not payload.player_name.strip():
        raise HTTPException(status_code=422, detail="player_name cannot be blank.")
    if payload.mode == "combined":
        lbw_pool = _get_umpire_pool("lbw")
        ro_pool = _get_umpire_pool("runout")
        lbw_by_id = {s["id"]: s for s in lbw_pool}
        ro_by_id = {s["id"]: s for s in ro_pool}
        lbw_ids = pick_umpire_round_ids(payload.player_name, "lbw", lbw_pool, count=3)
        ro_ids = pick_umpire_round_ids(payload.player_name, "runout", ro_pool, count=3)
        scenarios = [_sanitize_umpire_scenario(lbw_by_id[sid]) for sid in lbw_ids] + [
            _sanitize_umpire_scenario(ro_by_id[sid]) for sid in ro_ids
        ]
        random.shuffle(scenarios)
        return {"mode": payload.mode, "scenarios": scenarios}

    pool = _get_umpire_pool(payload.mode)
    by_id = {s["id"]: s for s in pool}
    chosen_ids = pick_umpire_round_ids(payload.player_name, payload.mode, pool, count=3)
    return {
        "mode": payload.mode,
        "scenarios": [_sanitize_umpire_scenario(by_id[sid]) for sid in chosen_ids],
    }


@app.post("/game/umpire/check")
def check_umpire_decision(payload: UmpireCheckRequest):
    """Evaluate a single scenario decision and return verdict, rule & replay metadata."""
    if payload.mode == "combined":
        lbw_pool = _get_umpire_pool("lbw")
        ro_pool = _get_umpire_pool("runout")
        rec = next((s for s in lbw_pool if s["id"] == payload.scenario_id), None)
        actual_mode: Literal["lbw", "runout"] = "lbw"
        if rec is None:
            rec = next((s for s in ro_pool if s["id"] == payload.scenario_id), None)
            actual_mode = "runout"
    else:
        actual_mode = payload.mode
        pool = _get_umpire_pool(payload.mode)
        rec = next((s for s in pool if s["id"] == payload.scenario_id), None)
    if rec is None:
        raise HTTPException(status_code=404, detail="Scenario not found.")
    correct = payload.choice != "TIMEOUT" and payload.choice == rec["verdict"]
    pts = int(rec["difficulty"]) if correct else 0

    lbw_meta: Dict[str, Any] = {}
    if actual_mode == "lbw":
        from api.umpire_engine import BALL_RADIUS, STUMP_HALF_WIDTH, STUMP_TOP_Y, _is_leg_side, _is_off_side

        hand = rec.get("batter_hand", "R")
        pitch_z = float(rec.get("pitch_z", 0.0))
        impact_z = float(rec.get("impact_z", 0.0))
        proj_z = float(rec.get("projected_stump_z", 0.0))
        proj_y = float(rec.get("projected_stump_y", 0.35))

        if rec.get("full_toss"):
            pitch_label = "FULL TOSS"
        elif _is_leg_side(pitch_z, hand):
            pitch_label = "OUTSIDE LEG"
        elif _is_off_side(pitch_z, hand):
            pitch_label = "OUTSIDE OFF"
        else:
            pitch_label = "IN-LINE"

        if _is_leg_side(impact_z, hand):
            impact_label = "OUTSIDE LEG"
        elif _is_off_side(impact_z, hand):
            impact_label = "OUTSIDE OFF (SHOT)" if rec.get("shot_offered", True) else "OUTSIDE OFF (NO SHOT)"
        else:
            impact_label = "IN-LINE"

        hits_stumps = (
            abs(proj_z) <= STUMP_HALF_WIDTH + BALL_RADIUS * 0.35
            and 0.0 <= proj_y <= STUMP_TOP_Y + BALL_RADIUS * 0.35
        )
        wickets_label = (
            "HITTING"
            if hits_stumps
            else ("GOING OVER" if proj_y > STUMP_TOP_Y + BALL_RADIUS * 0.35 else "MISSING")
        )
        lbw_meta = {
            "no_ball": bool(rec.get("no_ball", False)),
            "pitch_label": pitch_label,
            "impact_label": impact_label,
            "wickets_label": wickets_label,
        }

    runout_meta: Dict[str, Any] = {}
    if actual_mode == "runout":
        cat = rec.get("category", "")
        bat_x = float(rec.get("bat_x", 0.0))
        bat_y = float(rec.get("bat_y", 0.0))
        foot_x = float(rec.get("foot_x", 0.0))
        foot_y = float(rec.get("foot_y", 0.0))
        direct_hit = bool(rec.get("direct_hit", False))
        fielder_control = bool(rec.get("fielder_has_control", True))

        if cat == "grounded_then_bounced":
            bat_grounded_label = "YES (BOUNCED)"
            bat_safe = True
        elif bat_y <= 0.005:
            bat_grounded_label = "YES (TURF)"
            bat_safe = True
        else:
            bat_grounded_label = "NO (IN AIR)"
            bat_safe = False

        if foot_y <= 0.005:
            foot_grounded_label = "YES (TURF)"
            foot_safe = True
        else:
            foot_grounded_label = "NO (IN AIR)"
            foot_safe = False

        if cat == "on_the_line":
            crease_label = "ON THE LINE"
            crease_safe = False
        elif bat_x > 0.005 or foot_x > 0.005:
            crease_label = "BEHIND CREASE"
            crease_safe = True
        else:
            crease_label = "SHORT OF LINE"
            crease_safe = False

        if not direct_hit and not fielder_control:
            wicket_label = "NO CONTROL"
            wicket_broken_out = False
        elif cat == "stumps_hit_bail_delayed":
            wicket_label = "BAIL DELAYED"
            wicket_broken_out = False
        else:
            wicket_label = "BAIL REMOVED"
            wicket_broken_out = True

        runout_meta = {
            "bat_grounded_label": bat_grounded_label,
            "bat_grounded_safe": bat_safe,
            "foot_grounded_label": foot_grounded_label,
            "foot_grounded_safe": foot_safe,
            "crease_label": crease_label,
            "crease_safe": crease_safe,
            "wicket_label": wicket_label,
            "wicket_broken_out": wicket_broken_out,
        }

    return {
        "scenario_id": rec["id"],
        "correct": correct,
        "verdict": rec["verdict"],
        "deciding_rule": rec["deciding_rule"],
        "explanation": rec["explanation"],
        "points_earned": pts,
        "contact_type": rec.get("contact_type"),
        **lbw_meta,
        **runout_meta,
    }


@app.post("/game/umpire/submit")
def submit_umpire_round(payload: UmpireSubmitRequest):
    """Score a completed 3-scenario round and update Global Top 10 leaderboard."""
    if not payload.player_name.strip():
        raise HTTPException(status_code=422, detail="player_name cannot be blank.")
    if len({item.scenario_id for item in payload.answers}) != len(payload.answers):
        raise HTTPException(status_code=422, detail="Duplicate scenario_id in answers.")
    if payload.mode == "combined":
        by_id = {s["id"]: s for s in (_get_umpire_pool("lbw") + _get_umpire_pool("runout"))}
    else:
        pool = _get_umpire_pool(payload.mode)
        by_id = {s["id"]: s for s in pool}

    total_points = 0
    max_points = 0
    correct_count = 0
    total_time_ms = 0

    for item in payload.answers:
        rec = by_id.get(item.scenario_id)
        if rec is None:
            raise HTTPException(status_code=404, detail=f"Scenario {item.scenario_id} not found.")
        diff = int(rec["difficulty"])
        max_points += diff
        total_time_ms += min(10000, max(0, int(item.decision_time_ms)))
        if item.choice != "TIMEOUT" and item.choice == rec["verdict"]:
            correct_count += 1
            total_points += diff

    try:
        lb_res = submit_umpire_score(payload.mode, payload.player_name, total_points, total_time_ms)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {
        "mode": payload.mode,
        "total_points": total_points,
        "max_points": max_points,
        "correct_count": correct_count,
        "total_time_ms": total_time_ms,
        **lb_res,
    }


@app.get("/game/umpire/leaderboard")
def read_umpire_leaderboard(
    mode: UmpireMode = Query(default="lbw"),
    limit: int = Query(default=10, ge=1, le=25),
):
    """Return Global Top 10 leaderboard for LBW or Run Out."""
    return {"mode": mode, "leaderboard": get_umpire_leaderboard(mode, limit=limit)}


VoteCategory = Literal["2026", "2025", "2024", "historic"]


class MomentVoteRequest(BaseModel):
    category: VoteCategory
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
    category: VoteCategory = Query(default="2026"),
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


class VisitRequest(BaseModel):
    visitor_id: str = Field(..., min_length=1, max_length=64)


@app.post("/analytics/visit")
def track_site_visit(payload: VisitRequest):
    """Increment unique & total visitor counters."""
    return record_site_visit(payload.visitor_id)


def _verify_admin_key(key: str) -> None:
    expected = os.getenv("ADMIN_KEY", "srh-admin-2026")
    if key != expected:
        raise HTTPException(status_code=403, detail="Invalid admin key.")


@app.get("/admin/stats")
def admin_stats(key: str = Query(...)):
    """Return full database snapshot (visitors, all player scores, and votes)."""
    _verify_admin_key(key)
    return get_admin_overview()


@app.get("/admin/dashboard", response_class=HTMLResponse)
def admin_dashboard(key: str = Query(...)):
    """Simple browser-ready admin dashboard showing visitors and all players/scores."""
    _verify_admin_key(key)
    data = get_admin_overview()

    def rows_html(items: List[Dict[str, Any]], cols: List[str]) -> str:
        if not items:
            return f"<tr><td colspan='{len(cols)}'>No records yet</td></tr>"
        out = []
        for item in items:
            tds = "".join(f"<td>{escape(str(item.get(c, '')))}</td>" for c in cols)
            out.append(f"<tr>{tds}</tr>")
        return "".join(out)

    html = f"""<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Crease Master 3D — Admin Dashboard</title>
  <style>
    body {{ font-family: ui-monospace, SFMono-Regular, Menlo, monospace; background: #0f172a; color: #f8fafc; padding: 24px; max-width: 1000px; margin: auto; }}
    h1 {{ color: #fb923c; }} h2 {{ color: #facc15; margin-top: 28px; }}
    .cards {{ display: flex; gap: 16px; margin: 16px 0; flex-wrap: wrap; }}
    .card {{ background: #1e293b; border: 2px solid #475569; padding: 14px 20px; border-radius: 6px; }}
    .num {{ font-size: 26px; font-weight: 800; color: #4ade80; }}
    table {{ width: 100%; border-collapse: collapse; margin-top: 8px; background: #1e293b; }}
    th, td {{ border: 1px solid #334155; padding: 8px 10px; text-align: left; font-size: 13px; }}
    th {{ background: #0284c7; color: #fff; }}
  </style>
</head>
<body>
  <h1>Crease Master 3D — Admin Dashboard</h1>
  <p>DB Path: <code>{escape(str(data['db_path']))}</code></p>
  <div class="cards">
    <div class="card"><div>Unique Visitors</div><div class="num">{data['visitors']['unique_visitors']}</div></div>
    <div class="card"><div>Total Page Visits</div><div class="num">{data['visitors']['total_visits']}</div></div>
    <div class="card"><div>Guess Score Players</div><div class="num">{len(data['guess_score'])}</div></div>
    <div class="card"><div>Super Over Players</div><div class="num">{len(data['super_over'])}</div></div>
    <div class="card"><div>Umpire Players</div><div class="num">{len(data['umpire'])}</div></div>
  </div>

  <h2>Guess the Score (All Players)</h2>
  <table><tr><th>Player</th><th>Best Score</th><th>Updated (UTC)</th></tr>
  {rows_html(data['guess_score'], ['player_name', 'best_score', 'updated_at'])}</table>

  <h2>Super Over (All Players)</h2>
  <table><tr><th>Player</th><th>Best Runs</th><th>Updated (UTC)</th></tr>
  {rows_html(data['super_over'], ['player_name', 'best_score', 'updated_at'])}</table>

  <h2>Act Like Umpire (All Players)</h2>
  <table><tr><th>Mode</th><th>Player</th><th>Best Points</th><th>Time (ms)</th><th>Updated (UTC)</th></tr>
  {rows_html(data['umpire'], ['mode', 'player_name', 'best_points', 'best_time_ms', 'updated_at'])}</table>

  <h2>2026 Best Moments Votes</h2>
  <table><tr><th>Moment</th><th>Votes</th><th>Share</th><th>Leader</th></tr>
  {rows_html(data.get('moments_by_category', {}).get('2026', []), ['title', 'votes', 'percentage', 'status'])}</table>

  <h2>2025 Best Moments Votes</h2>
  <table><tr><th>Moment</th><th>Votes</th><th>Share</th><th>Leader</th></tr>
  {rows_html(data.get('moments_by_category', {}).get('2025', []), ['title', 'votes', 'percentage', 'status'])}</table>

  <h2>2024 Best Moments Votes</h2>
  <table><tr><th>Moment</th><th>Votes</th><th>Share</th><th>Leader</th></tr>
  {rows_html(data.get('moments_by_category', {}).get('2024', []), ['title', 'votes', 'percentage', 'status'])}</table>

  <h2>2013–2026 Historic Moments Votes</h2>
  <table><tr><th>Moment</th><th>Votes</th><th>Share</th><th>Leader</th></tr>
  {rows_html(data.get('moments_by_category', {}).get('historic', []), ['title', 'votes', 'percentage', 'status'])}</table>
</body>
</html>"""
    return HTMLResponse(content=html)
