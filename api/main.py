"""
FastAPI prediction service for Cricket Score Predictor (Crease Master).
"""

from __future__ import annotations

import os
from typing import Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, model_validator

from api.predictor import (
    FORMATS,
    ModelNotFoundError,
    get_algorithm_comparison,
    get_all_metrics,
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

        return self


@app.get("/health")
def health_check():
    """Fast liveness/wake-up endpoint. Never loads ML models."""
    return {"status": "ok", "service": "cricket-score-predictor-api"}


@app.get("/metrics")
def read_metrics():
    """Return saved model evaluation metrics and feature importances for all formats."""
    try:
        return get_all_metrics()
    except ModelNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.get("/comparison")
def read_comparison():
    """Return offline ML algorithm benchmark comparison across IPL, T20I, and ODI."""
    return get_algorithm_comparison()


@app.post("/predict")
def predict(payload: PredictRequest):
    """Predict final innings total from current match state."""
    try:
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
