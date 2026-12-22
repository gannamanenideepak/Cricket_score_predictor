import pytest
from fastapi.testclient import TestClient

from api import predictor
from api.main import app

client = TestClient(app)

EXPECTED_PREDICT_KEYS = (
    "predicted",
    "min_score",
    "max_score",
    "crr",
    "crr_projection",
    "remaining_overs",
    "remaining_runs",
    "balls_left",
    "runs_per_remaining_over",
)


def test_health_does_not_load_models(monkeypatch):
    predictor._MODEL_CACHE.clear()

    def fail_if_called(*args, **kwargs):
        raise AssertionError("Health check must not load models")

    monkeypatch.setattr(predictor, "get_model_and_scaler", fail_if_called)
    monkeypatch.setattr(predictor, "get_lstm_weights", fail_if_called)
    monkeypatch.setattr(predictor, "get_lr_model_and_scaler", fail_if_called)
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_venues_endpoint():
    res = client.get("/venues")
    assert res.status_code == 200
    data = res.json()
    assert "venues" in data
    venues = data["venues"]
    assert isinstance(venues, list)
    assert len(venues) == 35
    assert venues[0] == "Wankhede Stadium"
    assert "M Chinnaswamy Stadium" in venues[:5]
    assert "Eden Gardens" in venues[:5]


def test_metrics_endpoint():
    res = client.get("/metrics")
    assert res.status_code == 200
    data = res.json()
    for fmt in ("ipl", "t20", "odi"):
        assert fmt in data
        assert "r2" in data[fmt]
        assert "acc10" in data[fmt]
        assert "acc20" in data[fmt]
        assert "mae" in data[fmt]
        assert "feature_importances" in data[fmt]
        fi = data[fmt]["feature_importances"]
        assert set(fi.keys()) == {"runs", "wickets", "overs", "striker", "non_striker"}


def test_comparison_endpoint():
    res = client.get("/comparison")
    assert res.status_code == 200
    data = res.json()
    assert data["best_algorithm"] == "Sequence LSTM"
    assert data["train_samples"] > 0
    assert data["test_samples"] > 0
    algos = data["algorithms"]
    assert len(algos) == 3
    algo_ids = {a["id"] for a in algos}
    assert algo_ids == {"lstm", "rf", "lr"}
    assert "rf_rich" not in algo_ids
    for algo in algos:
        for key in ("name", "hyperparams", "is_active", "r2", "mae", "rmse", "acc10", "acc20"):
            assert key in algo


@pytest.mark.parametrize(
    "runs,wickets,overs,striker,non_striker,expected",
    [
        (45, 1, 5.2, 24, 15, 176),
        (105, 2, 12.3, 52, 36, 184),
        (158, 3, 16.2, 72, 30, 192),
        (38, 4, 6.4, 14, 8, 125),
        (178, 2, 15.0, 88, 54, 235),
    ],
)
def test_ipl_known_predictions(runs, wickets, overs, striker, non_striker, expected):
    res = client.post(
        "/predict",
        json={
            "format": "ipl",
            "runs": runs,
            "wickets": wickets,
            "overs": overs,
            "striker": striker,
            "non_striker": non_striker,
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["predicted"] == expected
    for key in EXPECTED_PREDICT_KEYS:
        assert key in body


def test_lstm_predictions():
    # With venue and last-5 stats
    res = client.post(
        "/predict",
        json={
            "format": "ipl",
            "model_type": "lstm",
            "runs": 105,
            "wickets": 2,
            "overs": 12.3,
            "striker": 52,
            "non_striker": 36,
            "venue": "Wankhede Stadium",
            "runs_last_5": 48,
            "wickets_last_5": 1,
        },
    )
    assert res.status_code == 200
    body = res.json()
    for key in EXPECTED_PREDICT_KEYS:
        assert key in body
    assert body["predicted"] >= 105
    assert 130 <= body["predicted"] <= 250

    # Without optional venue / last-5 stats (fallback defaults)
    res_default = client.post(
        "/predict",
        json={
            "format": "ipl",
            "model_type": "lstm",
            "runs": 105,
            "wickets": 2,
            "overs": 12.3,
            "striker": 52,
            "non_striker": 36,
        },
    )
    assert res_default.status_code == 200
    assert res_default.json()["predicted"] >= 105


def test_lr_predictions():
    res = client.post(
        "/predict",
        json={
            "format": "ipl",
            "model_type": "lr",
            "runs": 105,
            "wickets": 2,
            "overs": 12.3,
            "striker": 52,
            "non_striker": 36,
        },
    )
    assert res.status_code == 200
    body = res.json()
    for key in EXPECTED_PREDICT_KEYS:
        assert key in body
    assert body["predicted"] >= 105
    assert 130 <= body["predicted"] <= 250


@pytest.mark.parametrize(
    "payload",
    [
        {"format": "test", "runs": 50, "wickets": 1, "overs": 5.0, "striker": 20, "non_striker": 10},
        {"format": "ipl", "runs": 50, "wickets": 11, "overs": 5.0, "striker": 20, "non_striker": 10},
        {"format": "ipl", "runs": 50, "wickets": -1, "overs": 5.0, "striker": 20, "non_striker": 10},
        {"format": "ipl", "runs": 50, "wickets": 1, "overs": 20.1, "striker": 20, "non_striker": 10},
        {"format": "t20", "runs": 50, "wickets": 1, "overs": 21.0, "striker": 20, "non_striker": 10},
        {"format": "odi", "runs": 50, "wickets": 1, "overs": 50.1, "striker": 20, "non_striker": 10},
        {"format": "ipl", "runs": 50, "wickets": 1, "overs": 12.7, "striker": 20, "non_striker": 10},
        {"format": "ipl", "runs": 50, "wickets": 1, "overs": 12.35, "striker": 20, "non_striker": 10},
        {"format": "ipl", "runs": -1, "wickets": 1, "overs": 5.0, "striker": 0, "non_striker": 0},
        {"format": "ipl", "runs": 50, "wickets": 1, "overs": 5.0, "striker": -1, "non_striker": 0},
        {"format": "ipl", "runs": 50, "wickets": 1, "overs": 5.0, "striker": 30, "non_striker": 25},
        {"format": "ipl", "model_type": "lstm", "runs": 50, "wickets": 1, "overs": 6.0, "striker": 20, "non_striker": 10, "runs_last_5": 55},
        {"format": "ipl", "model_type": "lstm", "runs": 50, "wickets": 1, "overs": 6.0, "striker": 20, "non_striker": 10, "wickets_last_5": 2},
    ],
)
def test_validation_rejects_invalid_inputs(payload):
    res = client.post("/predict", json=payload)
    assert res.status_code == 422


def test_missing_model_returns_503(monkeypatch, tmp_path):
    predictor._MODEL_CACHE.clear()
    monkeypatch.setattr(predictor, "MODEL_DIR", str(tmp_path))
    res = client.post(
        "/predict",
        json={
            "format": "ipl",
            "runs": 50,
            "wickets": 1,
            "overs": 5.0,
            "striker": 20,
            "non_striker": 10,
        },
    )
    assert res.status_code == 503
    predictor._MODEL_CACHE.clear()


def test_guess_round_endpoint():
    res = client.get("/game/guess/round")
    assert res.status_code == 200
    data = res.json()
    assert data["total_questions"] == 2
    assert data["marks_per_question"] == 50
    assert data["max_score"] == 100
    qs = data["questions"]
    assert len(qs) == 2
    assert qs[0]["snapshot_id"] != qs[1]["snapshot_id"]
    for q in qs:
        for hidden in ("actual_total", "bat_team", "bowl_team", "date"):
            assert hidden not in q


def test_guess_evaluate_and_leaderboard_temp_db(monkeypatch, tmp_path):
    from api import db as db_mod, main as main_mod

    monkeypatch.setattr(db_mod, "DB_PATH", str(tmp_path / "test_scores.db"))
    assert main_mod._score_guess(180, 180) == 50
    assert main_mod._score_guess(182, 180) == 50
    assert main_mod._score_guess(190, 180) == 40
    assert main_mod._score_guess(300, 180) == 0

    round_data = client.get("/game/guess/round").json()
    q0, q1 = round_data["questions"]

    res = client.post(
        "/game/guess/evaluate",
        json={
            "player_name": "TestManoj",
            "answers": [
                {"snapshot_id": q0["snapshot_id"], "user_guess": 165},
                {"snapshot_id": q1["snapshot_id"], "user_guess": 175},
            ],
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert 0 <= body["user_total_score"] <= 100
    assert 0 <= body["lstm_total_score"] <= 100
    assert body["is_new_best"] is True
    assert len(body["results"]) == 2
    assert len(body["leaderboard"]) == 1

    lb_res = client.get("/leaderboard?game=guess_score&limit=10")
    assert lb_res.status_code == 200
    assert lb_res.json()["leaderboard"][0]["player_name"] == "TestManoj"

    bad_res = client.post(
        "/game/guess/evaluate",
        json={
            "player_name": "TestManoj",
            "answers": [
                {"snapshot_id": 999999, "user_guess": 165},
                {"snapshot_id": q1["snapshot_id"], "user_guess": 175},
            ],
        },
    )
    assert bad_res.status_code == 404
    assert client.get("/leaderboard?limit=0").status_code == 422
    assert client.get("/leaderboard?limit=26").status_code == 422


def test_srh_moment_votes_temp_db(monkeypatch, tmp_path):
    from api import db as db_mod

    monkeypatch.setattr(db_mod, "DB_PATH", str(tmp_path / "test_srh_votes.db"))

    # Empty initial state
    res0 = client.get("/srh/votes?category=2026&voter_id=fan_1")
    assert res0.status_code == 200
    assert res0.json() == {
        "category": "2026",
        "total_votes": 0,
        "user_vote": None,
        "counts": {},
    }

    # Cast initial vote
    v1 = client.post(
        "/srh/vote",
        json={"category": "2026", "moment_id": "2026_m1", "voter_id": "fan_1"},
    )
    assert v1.status_code == 200
    assert v1.json() == {
        "category": "2026",
        "total_votes": 1,
        "user_vote": "2026_m1",
        "counts": {"2026_m1": 1},
    }

    # Switch vote in same category (still 1 total vote)
    v2 = client.post(
        "/srh/vote",
        json={"category": "2026", "moment_id": "2026_m2", "voter_id": "fan_1"},
    )
    assert v2.status_code == 200
    assert v2.json() == {
        "category": "2026",
        "total_votes": 1,
        "user_vote": "2026_m2",
        "counts": {"2026_m2": 1},
    }

    # Second voter in same category
    v3 = client.post(
        "/srh/vote",
        json={"category": "2026", "moment_id": "2026_m1", "voter_id": "fan_2"},
    )
    assert v3.status_code == 200
    assert v3.json() == {
        "category": "2026",
        "total_votes": 2,
        "user_vote": "2026_m1",
        "counts": {"2026_m1": 1, "2026_m2": 1},
    }

    # Query without voter_id
    no_voter = client.get("/srh/votes?category=2026")
    assert no_voter.status_code == 200
    assert no_voter.json() == {
        "category": "2026",
        "total_votes": 2,
        "user_vote": None,
        "counts": {"2026_m1": 1, "2026_m2": 1},
    }

    # Category isolation: fan_1 votes in 2025, 2024, and historic independently
    for cat, moment_id in (
        ("2025", "2025_m1"),
        ("2024", "2024_m1"),
        ("historic", "hist_2016"),
    ):
        empty_cat = client.get(f"/srh/votes?category={cat}&voter_id=fan_1")
        assert empty_cat.status_code == 200
        assert empty_cat.json() == {
            "category": cat,
            "total_votes": 0,
            "user_vote": None,
            "counts": {},
        }

        vc = client.post(
            "/srh/vote",
            json={"category": cat, "moment_id": moment_id, "voter_id": "fan_1"},
        )
        assert vc.status_code == 200
        assert vc.json() == {
            "category": cat,
            "total_votes": 1,
            "user_vote": moment_id,
            "counts": {moment_id: 1},
        }

    # Switch vote in 2025 and verify 2024/2026/historic remain isolated
    v25_switch = client.post(
        "/srh/vote",
        json={"category": "2025", "moment_id": "2025_m2", "voter_id": "fan_1"},
    )
    assert v25_switch.status_code == 200
    assert v25_switch.json() == {
        "category": "2025",
        "total_votes": 1,
        "user_vote": "2025_m2",
        "counts": {"2025_m2": 1},
    }

    # 2026, 2024, and historic votes remain unchanged
    check_2026 = client.get("/srh/votes?category=2026&voter_id=fan_1")
    assert check_2026.status_code == 200
    assert check_2026.json()["user_vote"] == "2026_m2"
    assert check_2026.json()["total_votes"] == 2

    check_2024 = client.get("/srh/votes?category=2024&voter_id=fan_1")
    assert check_2024.status_code == 200
    assert check_2024.json()["user_vote"] == "2024_m1"
    assert check_2024.json()["total_votes"] == 1

    check_hist = client.get("/srh/votes?category=historic&voter_id=fan_1")
    assert check_hist.status_code == 200
    assert check_hist.json()["user_vote"] == "hist_2016"
    assert check_hist.json()["total_votes"] == 1

    # Validation checks
    assert client.get("/srh/votes?category=invalid").status_code == 422
    assert (
        client.post(
            "/srh/vote",
            json={"category": "invalid", "moment_id": "m1", "voter_id": "fan_1"},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/srh/vote",
            json={"category": "2026", "moment_id": "   ", "voter_id": "fan_1"},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/srh/vote",
            json={"category": "2026", "moment_id": "m1", "voter_id": ""},
        ).status_code
        == 422
    )
