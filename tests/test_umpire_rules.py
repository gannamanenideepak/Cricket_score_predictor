"""Automated validation of all 100 LBW + 100 Run-Out Third Umpire Craft scenarios."""

import json
import os
from collections import Counter

from api.umpire_engine import (
    BALL_RADIUS,
    STUMP_HALF_WIDTH,
    STUMP_TOP_Y,
    compute_lbw_verdict,
    compute_runout_verdict,
)

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(BASE_DIR, "api", "data")


def test_lbw_pool_and_rules():
    with open(os.path.join(DATA_DIR, "lbw_scenarios.json"), encoding="utf-8") as f:
        records = json.load(f)

    assert len(records) == 100
    verdicts = Counter(r["verdict"] for r in records)
    assert verdicts["OUT"] == 50
    assert verdicts["NOT OUT"] == 50

    cats = Counter(r["category"] for r in records)
    assert cats == {
        "plain_inline": 28,
        "no_shot_off": 10,
        "full_toss": 6,
        "yorker_boot": 6,
        "missing_or_over": 24,
        "pitched_outside_leg": 12,
        "outside_off_shot": 9,
        "no_ball": 5,
    }

    for rec in records:
        computed = compute_lbw_verdict(rec)
        assert computed["verdict"] == rec["verdict"], f"Mismatch on {rec['id']}"
        assert computed["deciding_rule"] == rec["deciding_rule"], f"Rule mismatch on {rec['id']}"
        # Ensure no simultaneous bat & pad contact
        assert rec["bat_contact_t"] is None, f"Bat should be missed on {rec['id']}"
        # Ensure collinear post-bounce path (zero kink at impact)
        if not rec["full_toss"] and rec["category"] != "outside_off_shot":
            s_imp = (rec["pitch_x"] - rec["impact_x"]) / max(0.2, rec["pitch_x"])
            expected_z = rec["pitch_z"] + (rec["projected_stump_z"] - rec["pitch_z"]) * s_imp
            assert abs(rec["impact_z"] - expected_z) < 0.015, f"Non-collinear path on {rec['id']}"
        # Ensure no marginal stump miss under half a ball width
        if rec["category"] == "missing_or_over":
            over = rec["projected_stump_y"] > STUMP_TOP_Y + BALL_RADIUS * 0.5
            wide = abs(rec["projected_stump_z"]) > STUMP_HALF_WIDTH + BALL_RADIUS * 0.5
            assert over or wide, f"Marginal miss on {rec['id']}"


def test_runout_pool_and_rules():
    with open(os.path.join(DATA_DIR, "runout_scenarios.json"), encoding="utf-8") as f:
        records = json.load(f)

    assert len(records) == 100
    verdicts = Counter(r["verdict"] for r in records)
    assert verdicts["OUT"] == 50
    assert verdicts["NOT OUT"] == 50

    cats = Counter(r["category"] for r in records)
    assert cats == {
        "short_of_crease": 20,
        "on_the_line": 12,
        "bat_past_in_air": 8,
        "body_past_in_air": 10,
        "grounded_just_behind": 20,
        "grounded_then_bounced": 12,
        "back_foot_grounded_bat_up": 8,
        "stumps_hit_bail_delayed": 10,
    }

    for rec in records:
        computed = compute_runout_verdict(rec)
        assert computed["verdict"] == rec["verdict"], f"Mismatch on {rec['id']}"
        assert computed["deciding_rule"] == rec["deciding_rule"], f"Rule mismatch on {rec['id']}"
        # Ensure >= 3 cm margin on short/in-air/grounded cases (not on_the_line)
        if rec["category"] == "short_of_crease":
            assert rec["bat_x"] <= -0.05
        elif rec["category"] in ("bat_past_in_air", "body_past_in_air"):
            assert rec["bat_y"] >= 0.04 and rec["foot_y"] >= 0.04
        elif rec["category"] == "grounded_just_behind":
            assert rec["bat_x"] >= 0.04 and rec["bat_y"] == 0.0
        elif rec["category"] == "stumps_hit_bail_delayed":
            assert rec["bail_removed_t"] - rec["stump_hit_t"] >= 0.06
