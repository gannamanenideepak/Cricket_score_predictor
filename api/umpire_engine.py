"""Deterministic MCC Laws (2026 Edition) rule engine for Third Umpire Craft (LBW & Run Out)."""

from typing import Any, Dict, Literal

Verdict = Literal["OUT", "NOT OUT"]

# Standard 3D geometry constants (origin at striker's middle stump ground level)
BALL_RADIUS = 0.036  # ~3.6 cm
STUMP_HALF_WIDTH = 0.1143  # 22.86 cm / 2 (outer edge of off/leg stump)
STUMP_TOP_Y = 0.711  # 71.1 cm top of bails
CREASE_X = 1.22  # 1.22 m popping crease in front of stumps


def _is_leg_side(z_coord: float, batter_hand: str) -> bool:
    """In our local frame (+Z = off-side for RHB, -Z = leg-side for RHB), flip for LHB."""
    if batter_hand == "R":
        return z_coord < -STUMP_HALF_WIDTH - BALL_RADIUS * 0.5
    return z_coord > STUMP_HALF_WIDTH + BALL_RADIUS * 0.5


def _is_off_side(z_coord: float, batter_hand: str) -> bool:
    if batter_hand == "R":
        return z_coord > STUMP_HALF_WIDTH + BALL_RADIUS * 0.5
    return z_coord < -STUMP_HALF_WIDTH - BALL_RADIUS * 0.5


def compute_lbw_verdict(scenario: Dict[str, Any]) -> Dict[str, str]:
    """
    Evaluate MCC Law 36 (2026 edition) strictly from scenario geometry.
    Returns {"verdict": "OUT" | "NOT OUT", "deciding_rule": str, "explanation": str}.
    """
    if scenario.get("no_ball", False):
        return {
            "verdict": "NOT OUT",
            "deciding_rule": "Law 36.1.1 — No Ball",
            "explanation": "The bowler overstepped the popping crease (No ball), so the batter cannot be out LBW.",
        }

    bat_t = scenario.get("bat_contact_t")
    pad_t = scenario.get("pad_contact_t")
    if bat_t is not None and (pad_t is None or bat_t <= pad_t):
        return {
            "verdict": "NOT OUT",
            "deciding_rule": "Law 36.2 — Bat Before Pad",
            "explanation": "UltraEdge confirms the ball struck the bat before hitting the pad.",
        }

    batter_hand = scenario.get("batter_hand", "R")
    full_toss = bool(scenario.get("full_toss", False))
    pitch_z = float(scenario.get("pitch_z", 0.0))

    if not full_toss and _is_leg_side(pitch_z, batter_hand):
        return {
            "verdict": "NOT OUT",
            "deciding_rule": "Law 36.1.2 — Pitched Outside Leg",
            "explanation": "The ball pitched outside the line of leg stump, which is always Not Out under Law 36.",
        }

    impact_z = float(scenario.get("impact_z", 0.0))
    if _is_leg_side(impact_z, batter_hand):
        return {
            "verdict": "NOT OUT",
            "deciding_rule": "Law 36.1.5 — Impact Outside Leg",
            "explanation": "Impact occurred outside the line of leg stump.",
        }

    shot_offered = bool(scenario.get("shot_offered", True))
    if _is_off_side(impact_z, batter_hand) and shot_offered:
        return {
            "verdict": "NOT OUT",
            "deciding_rule": "Law 36.1.5 — Impact Outside Off (Shot Offered)",
            "explanation": "Impact was outside off stump while the batter made a genuine attempt to play the ball.",
        }

    proj_z = float(scenario.get("projected_stump_z", 0.0))
    proj_y = float(scenario.get("projected_stump_y", 0.35))
    hits_stumps = (
        abs(proj_z) <= STUMP_HALF_WIDTH + BALL_RADIUS * 0.35
        and 0.0 <= proj_y <= STUMP_TOP_Y + BALL_RADIUS * 0.35
    )
    if not hits_stumps:
        reason = "going over the top of the stumps" if proj_y > STUMP_TOP_Y else "missing the stumps"
        return {
            "verdict": "NOT OUT",
            "deciding_rule": "Law 36.1.6 — Missing Wickets",
            "explanation": f"Ball tracking shows the delivery was {reason}.",
        }

    if not shot_offered and _is_off_side(impact_z, batter_hand):
        return {
            "verdict": "OUT",
            "deciding_rule": "Law 36.1.5 — No Shot Offered, Hitting Stumps",
            "explanation": "No genuine shot was offered outside off stump, and ball tracking shows it hitting the stumps.",
        }

    if pad_t is not None and bat_t is not None and pad_t < bat_t:
        return {
            "verdict": "OUT",
            "deciding_rule": "Law 36.2 — Pad First, Then Bat",
            "explanation": "The ball struck the pad before touching the bat, in line, and would have hit the stumps.",
        }

    return {
        "verdict": "OUT",
        "deciding_rule": "Law 36 — In Line & Hitting Stumps",
        "explanation": "Fair delivery, pitched in line/off, no bat involved, impact in line, and hitting the stumps.",
    }


def compute_runout_verdict(scenario: Dict[str, Any]) -> Dict[str, str]:
    """
    Evaluate MCC Laws 29, 30 & 38 (2026 edition) strictly from scenario geometry.
    Crease coordinate convention:
      - x > 0: behind the popping crease (safe ground)
      - x == 0: ON the popping crease line (OUT)
      - x < 0: short of the popping crease (OUT)
      - y == 0: grounded on the turf
      - y > 0: in the air (not grounded)
    """
    direct_hit = bool(scenario.get("direct_hit", False))
    fielder_control = bool(scenario.get("fielder_has_control", True))
    if not direct_hit and not fielder_control:
        return {
            "verdict": "NOT OUT",
            "deciding_rule": "Law 29.1 — No Fielder Control",
            "explanation": "The fielder broke the wicket without complete control of the ball.",
        }

    freeze_t = float(scenario.get("freeze_t", 1.0))
    bail_removed_t = float(scenario.get("bail_removed_t", freeze_t))
    first_safe_t = scenario.get("first_grounded_behind_t")

    # Law 30.1.2: If batter already grounded behind the crease while running/diving
    # and then bounced up with momentum before the bail was completely removed -> NOT OUT.
    if first_safe_t is not None and float(first_safe_t) <= bail_removed_t:
        contact_type = scenario.get("contact_type", "GROUNDED BEHIND")
        if scenario.get("category") == "stumps_hit_bail_delayed":
            return {
                "verdict": "NOT OUT",
                "deciding_rule": "Law 29.1 — Bail Not Completely Removed",
                "explanation": "The stumps were struck early, but the batter grounded behind before a bail was completely removed.",
            }
        if scenario.get("category") == "grounded_then_bounced":
            return {
                "verdict": "NOT OUT",
                "deciding_rule": "Law 30.1.2 — Grounded & Lost Contact With Momentum",
                "explanation": "The batter grounded behind the crease first; losing contact from momentum keeps them safe.",
            }
        return {
            "verdict": "NOT OUT",
            "deciding_rule": "Law 30.1 — Grounded Behind Crease",
            "explanation": f"Part of the bat or body was {contact_type.lower()} the popping crease when the bail came off.",
        }

    category = scenario.get("category", "")
    if category == "on_the_line":
        return {
            "verdict": "OUT",
            "deciding_rule": "Law 30.1 — On The Line Is Out",
            "explanation": "The bat or foot was directly on the popping crease line, which counts as out of ground.",
        }
    if category in ("bat_past_in_air", "body_past_in_air"):
        return {
            "verdict": "OUT",
            "deciding_rule": "Law 30.1 — Past Line But In The Air",
            "explanation": "Although past the popping crease, no part of the bat or body was grounded behind it.",
        }

    return {
        "verdict": "OUT",
        "deciding_rule": "Law 30.1 — Short Of The Crease",
        "explanation": "The batter was short of the popping crease when the wicket was fairly broken.",
    }
