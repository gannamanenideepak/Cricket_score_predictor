"""Deterministic generator for 100 LBW + 100 Run-Out scenarios for Third Umpire Craft."""

from __future__ import annotations

import json
import math
import os
import random
import sys
from typing import Any, Dict, List

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, BASE_DIR)

from api.umpire_engine import (  # noqa: E402
    BALL_RADIUS,
    STUMP_HALF_WIDTH,
    STUMP_TOP_Y,
    compute_lbw_verdict,
    compute_runout_verdict,
)

OUT_DIR = os.path.join(BASE_DIR, "api", "data")


def _make_ultraedge(bat_t: float | None, pad_t: float | None, rng: random.Random) -> List[float]:
    """Generate 48-sample UltraEdge waveform: sharp narrow spike for bat, broad low thud for pad."""
    samples: List[float] = []
    for i in range(48):
        t = i / 47.0
        val = (rng.random() - 0.5) * 0.06  # ambient noise floor
        if bat_t is not None:
            dist = abs(t - bat_t)
            if dist < 0.045:
                # Sharp high-frequency wooden snick spike
                val += (1.0 - dist / 0.045) * (0.92 if i % 2 == 0 else -0.88)
        if pad_t is not None:
            dist = abs(t - pad_t)
            if dist < 0.11:
                # Broad, lower-amplitude pad thud
                val += math.exp(-((dist / 0.05) ** 2)) * 0.42 * math.sin(i * 1.4)
        samples.append(round(max(-1.0, min(1.0, val)), 3))
    return samples


def generate_lbw_scenarios() -> List[Dict[str, Any]]:
    """
    Generate exact 100 pad-only LBW scenarios (bat always just missed, both fast & spin):
      50 OUT: 28 plain_inline, 10 no_shot_off, 6 full_toss, 6 yorker_boot
      50 NOT OUT: 24 missing_or_over, 12 pitched_outside_leg, 9 outside_off_shot, 5 no_ball
    """
    specs: List[tuple[str, int]] = [
        ("plain_inline", 28),
        ("no_shot_off", 10),
        ("full_toss", 6),
        ("yorker_boot", 6),
        ("missing_or_over", 24),
        ("pitched_outside_leg", 12),
        ("outside_off_shot", 9),
        ("no_ball", 5),
    ]

    records: List[Dict[str, Any]] = []
    idx = 1

    for category, count in specs:
        for sub_i in range(count):
            seed = 10000 + idx * 37 + sub_i
            rng = random.Random(seed)
            batter_hand = "L" if (idx % 3 == 0) else "R"
            bowler_hand = "L" if (idx % 4 == 1) else "R"
            leg_sign = -1.0 if batter_hand == "R" else 1.0
            off_sign = 1.0 if batter_hand == "R" else -1.0

            close_bat_pad = (idx % 2 == 0)
            difficulty = 1 if sub_i % 3 == 0 else (2 if sub_i % 3 == 1 else 3)

            # Default delivery characteristics
            no_ball = False
            full_toss = False
            shot_offered = True
            bat_contact_t: float | None = None
            pad_contact_t: float | None = 0.78

            # Ensure >= 0.5 * BALL_RADIUS (0.018 m) margin from stump/crease boundaries
            if category == "plain_inline":
                delivery_type = rng.choice(["seam", "inswinger", "offspin", "legspin"])
                pitch_z = rng.uniform(-0.07, 0.08)
                impact_z = rng.uniform(-0.075, 0.075)
                impact_y = rng.uniform(0.24, 0.54)
                proj_z = rng.uniform(-0.08, 0.08)
                proj_y = rng.uniform(0.18, 0.58)
                if close_bat_pad:
                    difficulty = max(2, difficulty)
            elif category == "pad_then_bat":
                delivery_type = rng.choice(["seam", "offspin", "inswinger"])
                pitch_z = rng.uniform(-0.06, 0.09)
                impact_z = rng.uniform(-0.06, 0.07)
                impact_y = rng.uniform(0.26, 0.48)
                proj_z = rng.uniform(-0.07, 0.07)
                proj_y = rng.uniform(0.22, 0.54)
                pad_contact_t = 0.72
                bat_contact_t = 0.82
                difficulty = 3
            elif category == "no_shot_off":
                delivery_type = rng.choice(["inswinger", "offspin", "seam"])
                shot_offered = False
                pitch_z = off_sign * rng.uniform(0.15, 0.25)
                impact_z = off_sign * rng.uniform(0.145, 0.21)
                impact_y = rng.uniform(0.32, 0.56)
                proj_z = off_sign * rng.uniform(0.02, 0.085)
                proj_y = rng.uniform(0.24, 0.58)
                difficulty = max(2, difficulty)
            elif category == "full_toss":
                delivery_type = "full_toss"
                full_toss = True
                pitch_z = rng.uniform(-0.06, 0.06)
                impact_z = rng.uniform(-0.07, 0.07)
                impact_y = rng.uniform(0.36, 0.62)
                proj_z = rng.uniform(-0.07, 0.07)
                proj_y = rng.uniform(0.25, 0.58)
            elif category == "yorker_boot":
                delivery_type = "yorker"
                pitch_z = rng.uniform(-0.05, 0.06)
                impact_z = rng.uniform(-0.065, 0.065)
                impact_y = rng.uniform(0.07, 0.17)
                proj_z = rng.uniform(-0.06, 0.06)
                proj_y = rng.uniform(0.05, 0.16)
            elif category == "inside_edge":
                delivery_type = rng.choice(["seam", "inswinger", "legspin"])
                pitch_z = rng.uniform(-0.06, 0.09)
                impact_z = rng.uniform(-0.06, 0.07)
                impact_y = rng.uniform(0.25, 0.50)
                proj_z = rng.uniform(-0.07, 0.07)
                proj_y = rng.uniform(0.20, 0.52)
                bat_contact_t = 0.71
                pad_contact_t = 0.81
                difficulty = max(2, difficulty)
            elif category == "missing_or_over":
                delivery_type = rng.choice(["outswinger", "bouncer_seam", "legspin", "seam"])
                if sub_i % 2 == 0:
                    # Going clearly over the stumps (>= 14 cm above bails)
                    pitch_z = rng.uniform(-0.05, 0.08)
                    impact_y = rng.uniform(0.72, 0.88)
                    proj_z = rng.uniform(-0.05, 0.05)
                    proj_y = STUMP_TOP_Y + rng.uniform(0.14, 0.26)
                else:
                    # Missing off or leg horizontally while pitch & impact are IN-LINE (Law 36.1.6!)
                    impact_y = rng.uniform(0.28, 0.52)
                    miss_side = off_sign if sub_i % 4 == 1 else leg_sign
                    # Pitch on opposite/center side so impact stays in-line (|impact_z| <= 0.08) while proj_z misses cleanly
                    pitch_z = -miss_side * rng.uniform(0.03, 0.08)
                    proj_z = miss_side * (STUMP_HALF_WIDTH + BALL_RADIUS + rng.uniform(0.075, 0.13))
                    proj_y = rng.uniform(0.22, 0.50)
            elif category == "pitched_outside_leg":
                delivery_type = rng.choice(["legspin", "inswinger", "seam"])
                pitch_z = leg_sign * (STUMP_HALF_WIDTH + BALL_RADIUS + rng.uniform(0.032, 0.11))
                impact_z = rng.uniform(-0.04, 0.06)
                impact_y = rng.uniform(0.24, 0.48)
                proj_z = rng.uniform(-0.05, 0.05)
                proj_y = rng.uniform(0.20, 0.50)
            elif category == "outside_off_shot":
                delivery_type = rng.choice(["outswinger", "offspin", "seam"])
                shot_offered = True
                pitch_z = off_sign * rng.uniform(0.16, 0.26)
                impact_z = off_sign * (STUMP_HALF_WIDTH + BALL_RADIUS + rng.uniform(0.032, 0.10))
                impact_y = rng.uniform(0.26, 0.50)
                proj_z = off_sign * rng.uniform(0.02, 0.08)
                proj_y = rng.uniform(0.22, 0.52)
            else:  # no_ball
                delivery_type = "seam"
                no_ball = True
                pitch_z = rng.uniform(-0.05, 0.06)
                impact_z = rng.uniform(-0.06, 0.06)
                impact_y = rng.uniform(0.26, 0.48)
                proj_z = rng.uniform(-0.06, 0.06)
                proj_y = rng.uniform(0.22, 0.52)

            pitch_x = rng.uniform(1.6, 4.2) if category == "yorker_boot" else rng.uniform(4.2, 8.8)
            release_z = (0.35 if bowler_hand == "R" else -0.35) + rng.uniform(-0.08, 0.08)
            impact_x = 1.45 if category == "yorker_boot" else 1.85

            # Enforce single continuous post-bounce path (only turns at pitch bounce, NEVER kinks at pad impact!)
            if full_toss:
                s_imp = (10.5 - impact_x) / 10.5
                impact_z = release_z + (proj_z - release_z) * s_imp
                impact_y = 1.35 + (proj_y - 1.35) * s_imp
            else:
                s_imp = (pitch_x - impact_x) / max(0.2, pitch_x)
                impact_z = pitch_z + (proj_z - pitch_z) * s_imp
                # Smooth post-bounce height interpolation (no kink at pad)
                impact_y = 0.04 + (proj_y - 0.04) * s_imp
                if category == "missing_or_over" and proj_y > STUMP_TOP_Y:
                    impact_y = max(impact_y, 0.56)

            # Re-verify category constraints after collinear projection
            if category == "outside_off_shot":
                # Impact clearly outside off with shot offered, while ball IS hitting the stumps!
                proj_z = off_sign * rng.uniform(0.0, 0.06)
                impact_z = off_sign * (STUMP_HALF_WIDTH + BALL_RADIUS + rng.uniform(0.035, 0.08))
                s_imp = (pitch_x - impact_x) / max(0.2, pitch_x)
                pitch_z = (impact_z - proj_z * s_imp) / max(0.15, 1.0 - s_imp)
            elif category == "no_shot_off":
                impact_z = off_sign * rng.uniform(0.145, 0.19)
                s_imp = (pitch_x - impact_x) / max(0.2, pitch_x)
                pitch_z = (impact_z - proj_z * s_imp) / max(0.1, 1.0 - s_imp)

            # Front foot overstep amount (meters past popping crease: > 0 is no-ball)
            front_foot_overstep = round(
                rng.uniform(0.06, 0.16) if no_ball else rng.uniform(-0.18, -0.04), 3
            )
            pace_kmh = (
                rng.randint(80, 92)
                if "spin" in delivery_type
                else rng.randint(132, 148)
            )

            rec: Dict[str, Any] = {
                "id": f"lbw_{idx:03d}",
                "seed": seed,
                "mode": "lbw",
                "category": category,
                "difficulty": difficulty,
                "bowler_hand": bowler_hand,
                "batter_hand": batter_hand,
                "delivery_type": delivery_type,
                "pace_kmh": pace_kmh,
                "no_ball": no_ball,
                "front_foot_overstep": front_foot_overstep,
                "full_toss": full_toss,
                "shot_offered": shot_offered,
                "close_bat_pad": close_bat_pad,
                "pitch_x": round(pitch_x, 3),
                "pitch_z": round(pitch_z, 4),
                "impact_x": round(impact_x, 3),
                "impact_y": round(impact_y, 4),
                "impact_z": round(impact_z, 4),
                "projected_stump_y": round(proj_y, 4),
                "projected_stump_z": round(proj_z, 4),
                "release_z": round(release_z, 3),
                "bat_contact_t": bat_contact_t,
                "pad_contact_t": pad_contact_t,
                "ultraedge_samples": _make_ultraedge(bat_contact_t, pad_contact_t, rng),
            }

            computed = compute_lbw_verdict(rec)
            rec["verdict"] = computed["verdict"]
            rec["deciding_rule"] = computed["deciding_rule"]
            rec["explanation"] = computed["explanation"]
            records.append(rec)
            idx += 1

    return records


def generate_runout_scenarios() -> List[Dict[str, Any]]:
    """
    Generate exact 100 Run-Out scenarios:
      50 OUT: 20 short_of_crease, 12 on_the_line, 8 bat_past_in_air, 10 body_past_in_air
      50 NOT OUT: 20 grounded_just_behind, 12 grounded_then_bounced, 8 back_foot_grounded_bat_up, 10 stumps_hit_bail_delayed
    """
    specs: List[tuple[str, int]] = [
        ("short_of_crease", 20),
        ("on_the_line", 12),
        ("bat_past_in_air", 8),
        ("body_past_in_air", 10),
        ("grounded_just_behind", 20),
        ("grounded_then_bounced", 12),
        ("back_foot_grounded_bat_up", 8),
        ("stumps_hit_bail_delayed", 10),
    ]

    records: List[Dict[str, Any]] = []
    idx = 1

    for category, count in specs:
        for sub_i in range(count):
            seed = 20000 + idx * 41 + sub_i
            rng = random.Random(seed)
            batter_hand = "L" if (idx % 3 == 0) else "R"
            end = "keeper" if (idx % 2 == 0) else "bowler"
            direct_hit = (idx % 4 == 0)
            action = "dive" if category in ("grounded_then_bounced", "bat_past_in_air", "body_past_in_air") else ("bat_slide" if sub_i % 2 == 0 else "run")
            difficulty = 1 if sub_i % 3 == 0 else (2 if sub_i % 3 == 1 else 3)

            stump_hit_t = 0.72
            bail_removed_t = 0.74
            freeze_t = bail_removed_t
            first_grounded_behind_t: float | None = None

            # Crease X coordinates (m): > 0 behind crease (safe), == 0 on line (OUT), < 0 short (OUT)
            if category == "short_of_crease":
                bat_x = -rng.uniform(0.06, 0.28)
                bat_y = 0.0 if action == "bat_slide" else rng.uniform(0.02, 0.14)
                foot_x = bat_x - rng.uniform(0.15, 0.45)
                foot_y = 0.0
                contact_type = "SHORT OF CREASE"
            elif category == "on_the_line":
                bat_x = 0.0
                bat_y = 0.0
                foot_x = -rng.uniform(0.25, 0.55)
                foot_y = 0.04
                contact_type = "ON THE LINE"
                difficulty = max(2, difficulty)
            elif category == "bat_past_in_air":
                bat_x = rng.uniform(0.08, 0.24)
                bat_y = rng.uniform(0.06, 0.18)  # clearly in the air (>= 6 cm)
                foot_x = -rng.uniform(0.18, 0.40)
                foot_y = rng.uniform(0.05, 0.14)
                contact_type = "IN THE AIR"
                difficulty = 3
            elif category == "body_past_in_air":
                bat_x = rng.uniform(0.05, 0.18)
                bat_y = rng.uniform(0.08, 0.20)
                foot_x = rng.uniform(0.04, 0.15)
                foot_y = rng.uniform(0.05, 0.14)
                contact_type = "IN THE AIR"
                difficulty = 3
            elif category == "grounded_just_behind":
                bat_x = rng.uniform(0.05, 0.22)
                bat_y = 0.0
                foot_x = -rng.uniform(0.12, 0.35)
                foot_y = 0.03
                first_grounded_behind_t = 0.65
                contact_type = "GROUNDED BEHIND"
            elif category == "grounded_then_bounced":
                bat_x = rng.uniform(0.12, 0.30)
                bat_y = rng.uniform(0.05, 0.15)  # bounced up at freeze frame!
                foot_x = rng.uniform(0.04, 0.14)
                foot_y = rng.uniform(0.04, 0.10)
                first_grounded_behind_t = 0.58  # grounded behind earlier before bouncing
                contact_type = "GROUNDED BEHIND"
                difficulty = 3
            elif category == "back_foot_grounded_bat_up":
                bat_x = rng.uniform(0.18, 0.35)
                bat_y = rng.uniform(0.10, 0.24)  # bat in air
                foot_x = rng.uniform(0.05, 0.16)
                foot_y = 0.0  # back foot grounded behind!
                first_grounded_behind_t = 0.66
                contact_type = "GROUNDED BEHIND"
                difficulty = max(2, difficulty)
            else:  # stumps_hit_bail_delayed
                stump_hit_t = 0.68
                bail_removed_t = 0.78  # 3+ frames later after batter grounded
                freeze_t = bail_removed_t
                bat_x = rng.uniform(0.06, 0.20)
                bat_y = 0.0
                foot_x = -rng.uniform(0.10, 0.25)
                foot_y = 0.02
                first_grounded_behind_t = 0.72
                contact_type = "GROUNDED BEHIND"
                difficulty = 3

            throw_angle_deg = rng.choice([-55, -35, 25, 48, 70])
            rec: Dict[str, Any] = {
                "id": f"runout_{idx:03d}",
                "seed": seed,
                "mode": "runout",
                "category": category,
                "difficulty": difficulty,
                "end": end,
                "direct_hit": direct_hit,
                "fielder_has_control": True,
                "batter_hand": batter_hand,
                "action": action,
                "throw_angle_deg": throw_angle_deg,
                "stump_hit_t": stump_hit_t,
                "bail_removed_t": bail_removed_t,
                "freeze_t": freeze_t,
                "first_grounded_behind_t": first_grounded_behind_t,
                "bat_x": round(bat_x, 3),
                "bat_y": round(bat_y, 3),
                "foot_x": round(foot_x, 3),
                "foot_y": round(foot_y, 3),
                "contact_type": contact_type,
            }

            computed = compute_runout_verdict(rec)
            rec["verdict"] = computed["verdict"]
            rec["deciding_rule"] = computed["deciding_rule"]
            rec["explanation"] = computed["explanation"]
            records.append(rec)
            idx += 1

    return records


def main() -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    lbw = generate_lbw_scenarios()
    runout = generate_runout_scenarios()

    with open(os.path.join(OUT_DIR, "lbw_scenarios.json"), "w", encoding="utf-8") as f:
        json.dump(lbw, f, indent=2)

    with open(os.path.join(OUT_DIR, "runout_scenarios.json"), "w", encoding="utf-8") as f:
        json.dump(runout, f, indent=2)

    print(f"Generated {len(lbw)} LBW and {len(runout)} Run-Out scenarios in {OUT_DIR}")


if __name__ == "__main__":
    main()
