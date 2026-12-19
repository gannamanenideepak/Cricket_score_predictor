import pytest
from fastapi.testclient import TestClient

from api import predictor
from api.main import app

client = TestClient(app)


def test_health_does_not_load_models(monkeypatch):
    predictor._MODEL_CACHE.clear()

    def fail_if_called(*args, **kwargs):
        raise AssertionError("Health check must not load models")

    monkeypatch.setattr(predictor, "get_model_and_scaler", fail_if_called)
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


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
    for fmt in ("ipl", "t20", "odi"):
        assert fmt in data
        entry = data[fmt]
        assert entry["format"] == fmt
        assert entry["best_algorithm"] == "random_forest"
        assert entry["samples"] > 0
        assert entry["test_samples"] > 0
        algos = entry["algorithms"]
        assert len(algos) == 4
        algo_ids = {a["id"] for a in algos}
        assert algo_ids == {
            "random_forest",
            "gradient_boosting",
            "decision_tree",
            "ridge_regression",
        }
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
    for key in (
        "predicted",
        "min_score",
        "max_score",
        "crr",
        "crr_projection",
        "remaining_overs",
        "remaining_runs",
        "balls_left",
        "runs_per_remaining_over",
    ):
        assert key in body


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
