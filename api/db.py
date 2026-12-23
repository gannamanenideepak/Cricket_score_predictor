"""SQLite persistence for multi-game player leaderboards."""

import contextlib
import os
import re
import sqlite3
import threading
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB_PATH = os.getenv("SCORES_DB_PATH") or os.path.join(BASE_DIR, "scores.db")
_db_dir = os.path.dirname(os.path.abspath(DB_PATH))
if _db_dir:
    os.makedirs(_db_dir, exist_ok=True)
_VALID_NAME_RE = re.compile(r"[^A-Za-z0-9_@.\- ]+")
_DB_INIT_LOCK = threading.Lock()
_INITIALIZED_DB_PATH: Optional[str] = None


def sanitize_player_name(raw: str) -> str:
    """Strip HTML/control/garbage characters and ensure at least 1 alphanumeric char."""
    cleaned = _VALID_NAME_RE.sub("", raw or "")
    cleaned = " ".join(cleaned.strip().split())[:24]
    if not any(ch.isalnum() for ch in cleaned):
        raise ValueError("Player name must contain at least one letter or digit.")
    return cleaned


def _get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, timeout=10.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA synchronous=NORMAL;")
    conn.execute("PRAGMA busy_timeout=10000;")
    return conn


def init_db() -> None:
    """Ensure all database tables exist (runs once per DB_PATH)."""
    global _INITIALIZED_DB_PATH
    if _INITIALIZED_DB_PATH == DB_PATH:
        return
    with _DB_INIT_LOCK:
        if _INITIALIZED_DB_PATH == DB_PATH:
            return
        conn = _get_conn()
        try:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS leaderboard (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    game_id TEXT NOT NULL,
                    player_name TEXT NOT NULL,
                    best_score INTEGER NOT NULL,
                    updated_at TEXT NOT NULL,
                    UNIQUE(game_id, player_name)
                );
                CREATE INDEX IF NOT EXISTS idx_leaderboard_rank
                    ON leaderboard (game_id, best_score DESC, updated_at ASC);
                CREATE TABLE IF NOT EXISTS moment_votes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    category TEXT NOT NULL,
                    moment_id TEXT NOT NULL,
                    voter_id TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    UNIQUE(category, voter_id)
                );
                CREATE INDEX IF NOT EXISTS idx_moment_votes_cat
                    ON moment_votes (category, moment_id);
                CREATE TABLE IF NOT EXISTS umpire_seen (
                    player_key TEXT NOT NULL,
                    mode TEXT NOT NULL,
                    scenario_id TEXT NOT NULL,
                    PRIMARY KEY (player_key, mode, scenario_id)
                );
                CREATE TABLE IF NOT EXISTS umpire_player_stats (
                    player_key TEXT NOT NULL,
                    mode TEXT NOT NULL,
                    rounds_played INTEGER NOT NULL DEFAULT 0,
                    PRIMARY KEY (player_key, mode)
                );
                CREATE TABLE IF NOT EXISTS umpire_leaderboard (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    mode TEXT NOT NULL,
                    player_key TEXT NOT NULL,
                    player_name TEXT NOT NULL,
                    best_points INTEGER NOT NULL,
                    best_time_ms INTEGER NOT NULL,
                    updated_at TEXT NOT NULL,
                    UNIQUE(mode, player_key)
                );
                CREATE INDEX IF NOT EXISTS idx_umpire_lb_rank
                    ON umpire_leaderboard (mode, best_points DESC, best_time_ms ASC, updated_at ASC);
                CREATE TABLE IF NOT EXISTS site_visits (
                    visitor_id TEXT PRIMARY KEY,
                    first_seen TEXT NOT NULL,
                    last_seen TEXT NOT NULL,
                    visit_count INTEGER NOT NULL DEFAULT 1
                );
                """
            )
            conn.commit()
        finally:
            conn.close()
        _INITIALIZED_DB_PATH = DB_PATH


def get_leaderboard(game_id: str = "guess_score", limit: int = 10) -> List[Dict[str, Any]]:
    """Return top players for a game ordered by best_score DESC."""
    init_db()
    with contextlib.closing(_get_conn()) as conn:
        rows = conn.execute(
            """
            SELECT player_name, best_score, updated_at
            FROM leaderboard
            WHERE game_id = ?
            ORDER BY best_score DESC, updated_at ASC, id ASC
            LIMIT ?
            """,
            (game_id, limit),
        ).fetchall()
    return [
        {
            "rank": idx + 1,
            "player_name": r["player_name"],
            "best_score": int(r["best_score"]),
            "updated_at": r["updated_at"],
        }
        for idx, r in enumerate(rows)
    ]


def submit_score(game_id: str, player_name: str, score: int) -> Dict[str, Any]:
    """Upsert player's score if it beats their previous best_score."""
    init_db()
    clean_name = sanitize_player_name(player_name)
    now_iso = datetime.now(timezone.utc).isoformat(timespec="seconds")

    with contextlib.closing(_get_conn()) as conn:
        conn.execute("BEGIN IMMEDIATE")
        existing = conn.execute(
            "SELECT id, best_score, updated_at FROM leaderboard WHERE game_id = ? AND LOWER(player_name) = LOWER(?)",
            (game_id, clean_name),
        ).fetchone()

        if existing is None:
            cur = conn.execute(
                "INSERT INTO leaderboard (game_id, player_name, best_score, updated_at) VALUES (?, ?, ?, ?)",
                (game_id, clean_name, int(score), now_iso),
            )
            row_id = int(cur.lastrowid or 0)
            best_score = int(score)
            best_updated_at = now_iso
            is_new_best = True
        else:
            row_id = int(existing["id"])
            prev_best = int(existing["best_score"])
            if score > prev_best:
                conn.execute(
                    "UPDATE leaderboard SET best_score = ?, player_name = ?, updated_at = ? WHERE id = ?",
                    (int(score), clean_name, now_iso, row_id),
                )
                best_score = int(score)
                best_updated_at = now_iso
                is_new_best = True
            else:
                best_score = prev_best
                best_updated_at = str(existing["updated_at"])
                is_new_best = False
        conn.commit()

        rank_row = conn.execute(
            """
            SELECT COUNT(*) + 1 AS rk
            FROM leaderboard
            WHERE game_id = ?
              AND (
                best_score > ?
                OR (best_score = ? AND (updated_at < ? OR (updated_at = ? AND id < ?)))
              )
            """,
            (game_id, best_score, best_score, best_updated_at, best_updated_at, row_id),
        ).fetchone()
        rank = int(rank_row["rk"]) if rank_row else 1

    return {
        "player_name": clean_name,
        "score": int(score),
        "best_score": best_score,
        "is_new_best": is_new_best,
        "rank": rank,
        "is_top10": rank <= 10,
        "leaderboard": get_leaderboard(game_id, limit=10),
    }


def get_moment_votes(category: str, voter_id: Optional[str] = None) -> Dict[str, Any]:
    """Return aggregated vote counts for a category and the given voter's active pick."""
    init_db()
    clean_voter = voter_id.strip() if voter_id else None

    with _get_conn() as conn:
        rows = conn.execute(
            """
            SELECT moment_id, COUNT(*) AS vote_count
            FROM moment_votes
            WHERE category = ?
            GROUP BY moment_id
            """,
            (category,),
        ).fetchall()

        counts = {r["moment_id"]: int(r["vote_count"]) for r in rows}
        total_votes = sum(counts.values())

        user_vote: Optional[str] = None
        if clean_voter:
            user_row = conn.execute(
                """
                SELECT moment_id
                FROM moment_votes
                WHERE category = ? AND voter_id = ?
                """,
                (category, clean_voter),
            ).fetchone()
            if user_row is not None:
                user_vote = user_row["moment_id"]

    return {
        "category": category,
        "total_votes": total_votes,
        "user_vote": user_vote,
        "counts": counts,
    }


def cast_moment_vote(category: str, moment_id: str, voter_id: str) -> Dict[str, Any]:
    """Upsert a voter's single active vote in a category and return updated totals."""
    init_db()
    clean_moment = moment_id.strip()
    clean_voter = voter_id.strip()
    if not clean_moment or not clean_voter:
        raise ValueError("moment_id and voter_id must be non-empty.")

    now_iso = datetime.now(timezone.utc).isoformat(timespec="seconds")
    with _get_conn() as conn:
        conn.execute(
            """
            INSERT INTO moment_votes (category, moment_id, voter_id, created_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(category, voter_id) DO UPDATE SET
                moment_id = excluded.moment_id,
                created_at = excluded.created_at
            """,
            (category, clean_moment, clean_voter, now_iso),
        )
        conn.commit()

    return get_moment_votes(category, voter_id=clean_voter)


def pick_umpire_round_ids(
    player_name: str,
    mode: str,
    pool: List[Dict[str, Any]],
    count: int = 3,
) -> List[str]:
    """
    Pick `count` random unseen scenario IDs for (player_name, mode).
    Reshuffles only after the entire pool is used up.
    For a player's first two rounds, guarantees at least one OUT and one NOT OUT in random order.
    """
    import random

    init_db()
    clean_name = sanitize_player_name(player_name) if player_name.strip() else "Player"
    pkey = clean_name.lower()

    with contextlib.closing(_get_conn()) as conn:
        conn.execute("BEGIN IMMEDIATE")
        seen_rows = conn.execute(
            "SELECT scenario_id FROM umpire_seen WHERE player_key = ? AND mode = ?",
            (pkey, mode),
        ).fetchall()
        seen_ids = {r["scenario_id"] for r in seen_rows}

        stat_row = conn.execute(
            "SELECT rounds_played FROM umpire_player_stats WHERE player_key = ? AND mode = ?",
            (pkey, mode),
        ).fetchone()
        rounds_played = int(stat_row["rounds_played"]) if stat_row else 0

        unseen = [s for s in pool if s["id"] not in seen_ids]
        if len(unseen) < count:
            # Pool used up: reshuffle!
            conn.execute(
                "DELETE FROM umpire_seen WHERE player_key = ? AND mode = ?",
                (pkey, mode),
            )
            unseen = list(pool)

        # Always guarantee at least 1 OUT and at least 1 NOT OUT in every 3-scenario round (shuffled),
        # and balance the 3rd pick from the larger remaining class so neither pool exhausts early!
        outs = [s for s in unseen if s["verdict"] == "OUT"]
        not_outs = [s for s in unseen if s["verdict"] == "NOT OUT"]
        if not outs or not not_outs:
            conn.execute(
                "DELETE FROM umpire_seen WHERE player_key = ? AND mode = ?",
                (pkey, mode),
            )
            unseen = list(pool)
            outs = [s for s in unseen if s["verdict"] == "OUT"]
            not_outs = [s for s in unseen if s["verdict"] == "NOT OUT"]

        if outs and not_outs:
            p_out = random.choice(outs)
            p_not = random.choice(not_outs)
            rem_outs = [s for s in outs if s["id"] != p_out["id"]]
            rem_not_outs = [s for s in not_outs if s["id"] != p_not["id"]]
            larger_pool = rem_outs if len(rem_outs) >= len(rem_not_outs) else rem_not_outs
            if not larger_pool:
                larger_pool = [s for s in unseen if s["id"] not in (p_out["id"], p_not["id"])]
            rest = random.sample(larger_pool, count - 2)
            chosen = [p_out, p_not, *rest]
            random.shuffle(chosen)
        else:
            chosen = random.sample(unseen, count)

        chosen_ids = [c["id"] for c in chosen]
        for sid in chosen_ids:
            conn.execute(
                "INSERT OR IGNORE INTO umpire_seen (player_key, mode, scenario_id) VALUES (?, ?, ?)",
                (pkey, mode, sid),
            )
        conn.execute(
            """
            INSERT INTO umpire_player_stats (player_key, mode, rounds_played)
            VALUES (?, ?, 1)
            ON CONFLICT(player_key, mode) DO UPDATE SET rounds_played = rounds_played + 1
            """,
            (pkey, mode),
        )
        conn.commit()

    return chosen_ids


def get_umpire_leaderboard(mode: str, limit: int = 10) -> List[Dict[str, Any]]:
    """Return Global Top 10 for LBW or Run Out, ranked by best_points DESC, best_time_ms ASC."""
    init_db()
    with contextlib.closing(_get_conn()) as conn:
        rows = conn.execute(
            """
            SELECT player_name, best_points, best_time_ms, updated_at
            FROM umpire_leaderboard
            WHERE mode = ?
            ORDER BY best_points DESC, best_time_ms ASC, updated_at ASC, id ASC
            LIMIT ?
            """,
            (mode, limit),
        ).fetchall()
    return [
        {
            "rank": idx + 1,
            "player_name": r["player_name"],
            "best_points": int(r["best_points"]),
            "best_time_ms": int(r["best_time_ms"]),
            "updated_at": r["updated_at"],
        }
        for idx, r in enumerate(rows)
    ]


def submit_umpire_score(
    mode: str,
    player_name: str,
    points: int,
    total_time_ms: int,
) -> Dict[str, Any]:
    """Keep each player's best round (higher points, or equal points with faster time)."""
    init_db()
    clean_name = sanitize_player_name(player_name)
    pkey = clean_name.lower()
    now_iso = datetime.now(timezone.utc).isoformat(timespec="seconds")

    with contextlib.closing(_get_conn()) as conn:
        conn.execute("BEGIN IMMEDIATE")
        existing = conn.execute(
            "SELECT id, best_points, best_time_ms, updated_at FROM umpire_leaderboard WHERE mode = ? AND player_key = ?",
            (mode, pkey),
        ).fetchone()

        if existing is None:
            cur = conn.execute(
                """
                INSERT INTO umpire_leaderboard (mode, player_key, player_name, best_points, best_time_ms, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (mode, pkey, clean_name, int(points), int(total_time_ms), now_iso),
            )
            row_id = int(cur.lastrowid or 0)
            best_points = int(points)
            best_time_ms = int(total_time_ms)
            best_updated_at = now_iso
            is_new_best = True
        else:
            row_id = int(existing["id"])
            prev_pts = int(existing["best_points"])
            prev_ms = int(existing["best_time_ms"])
            beats = (points > prev_pts) or (points == prev_pts and total_time_ms < prev_ms)
            if beats:
                conn.execute(
                    """
                    UPDATE umpire_leaderboard
                    SET player_name = ?, best_points = ?, best_time_ms = ?, updated_at = ?
                    WHERE id = ?
                    """,
                    (clean_name, int(points), int(total_time_ms), now_iso, row_id),
                )
                best_points = int(points)
                best_time_ms = int(total_time_ms)
                best_updated_at = now_iso
                is_new_best = True
            else:
                best_points = prev_pts
                best_time_ms = prev_ms
                best_updated_at = str(existing["updated_at"])
                is_new_best = False
        conn.commit()

        rank_row = conn.execute(
            """
            SELECT COUNT(*) + 1 AS rk
            FROM umpire_leaderboard
            WHERE mode = ?
              AND (
                best_points > ?
                OR (best_points = ? AND best_time_ms < ?)
                OR (best_points = ? AND best_time_ms = ? AND (updated_at < ? OR (updated_at = ? AND id < ?)))
              )
            """,
            (
                mode,
                best_points,
                best_points,
                best_time_ms,
                best_points,
                best_time_ms,
                best_updated_at,
                best_updated_at,
                row_id,
            ),
        ).fetchone()
        rank = int(rank_row["rk"]) if rank_row else 1

    lb = get_umpire_leaderboard(mode, limit=10)
    return {
        "player_name": clean_name,
        "best_points": best_points,
        "best_time_ms": best_time_ms,
        "is_new_best": is_new_best,
        "rank": rank,
        "is_top10": rank <= 10,
        "leaderboard": lb,
    }


def record_site_visit(visitor_id: str) -> Dict[str, int]:
    """Track unique visitors and total site visits."""
    init_db()
    vid = (visitor_id or "").strip()[:64] or "anon"
    now_iso = datetime.now(timezone.utc).isoformat(timespec="seconds")
    with _get_conn() as conn:
        conn.execute(
            """
            INSERT INTO site_visits (visitor_id, first_seen, last_seen, visit_count)
            VALUES (?, ?, ?, 1)
            ON CONFLICT(visitor_id) DO UPDATE SET
              last_seen = excluded.last_seen,
              visit_count = visit_count + 1
            """,
            (vid, now_iso, now_iso),
        )
        conn.commit()
        row = conn.execute(
            "SELECT COUNT(*) AS unique_visitors, COALESCE(SUM(visit_count), 0) AS total_visits FROM site_visits"
        ).fetchone()
    return {
        "unique_visitors": int(row["unique_visitors"]) if row else 0,
        "total_visits": int(row["total_visits"]) if row else 0,
    }


SRH_MOMENTS_CATALOG: Dict[str, List[Dict[str, str]]] = {
    "2026": [
        {"id": "2026_m1", "title": "Abhishek Sharma's 135* masterclass vs DC"},
        {"id": "2026_m2", "title": "Double-debutant carnage vs RR"},
        {"id": "2026_m3", "title": "Chasing 244 at Wankhede vs MI"},
        {"id": "2026_m4", "title": "First-ever IPL season double over CSK"},
        {"id": "2026_m5", "title": "5-match winning streak & topping the table vs PBKS"},
        {"id": "2026_m6", "title": "Record 9th 200+ total in a season vs RCB"},
    ],
    "2025": [
        {"id": "2025_m1", "title": "286/6 & Ishan Kishan's debut century vs RR"},
        {"id": "2025_m2", "title": "Abhishek Sharma's 141* & chasing 246 vs PBKS"},
        {"id": "2025_m3", "title": "First-ever IPL victory at Chepauk vs CSK"},
        {"id": "2025_m4", "title": "Heinrich Klaasen's 37-ball century & 278/3 vs KKR"},
    ],
    "2024": [
        {"id": "2024_m1", "title": "Shattering 11-year IPL record with 277/3 vs MI"},
        {"id": "2024_m2", "title": "All-time IPL record 287/3 & Head's 39-ball century vs RCB"},
        {"id": "2024_m3", "title": "125 in Powerplay & 266/7 vs DC"},
        {"id": "2024_m4", "title": "1-run last-ball thriller vs RR"},
        {"id": "2024_m5", "title": "Chasing 166 in 9.4 overs vs LSG"},
        {"id": "2024_m6", "title": "Qualifier 2 spin choke vs RR to reach Final"},
    ],
    "historic": [
        {"id": "hist_2016_title", "title": "2016 Maiden IPL Title Win"},
        {"id": "hist_2016_2019_warner", "title": "2016-2019 Warner & Bowling Fortress Era"},
        {"id": "hist_2024_blitz", "title": "2024 Record-Shattering Batting Blitz (277/3 & 287/3)"},
        {"id": "hist_2024_final", "title": "2024 Run to the IPL Final"},
        {"id": "hist_2025_chase", "title": "2025 Historic 246 Chase & Abhishek's 141*"},
        {"id": "hist_2018_final", "title": "2018 Kane Williamson Leading Depleted SRH to Final"},
    ],
}


def get_admin_overview() -> Dict[str, Any]:
    """Return full database snapshot for admin inspection (all players, scores, votes, and visits)."""
    init_db()
    with contextlib.closing(_get_conn()) as conn:
        v_row = conn.execute(
            "SELECT COUNT(*) AS unique_visitors, COALESCE(SUM(visit_count), 0) AS total_visits FROM site_visits"
        ).fetchone()
        guess_rows = conn.execute(
            "SELECT player_name, best_score, updated_at FROM leaderboard WHERE game_id = 'guess_score' ORDER BY best_score DESC, updated_at ASC"
        ).fetchall()
        super_rows = conn.execute(
            "SELECT player_name, best_score, updated_at FROM leaderboard WHERE game_id = 'super_over' ORDER BY best_score DESC, updated_at ASC"
        ).fetchall()
        umpire_rows = conn.execute(
            "SELECT mode, player_name, best_points, best_time_ms, updated_at FROM umpire_leaderboard ORDER BY mode ASC, best_points DESC, best_time_ms ASC"
        ).fetchall()
        vote_rows = conn.execute(
            "SELECT category, moment_id, COUNT(*) AS votes FROM moment_votes GROUP BY category, moment_id ORDER BY category, votes DESC"
        ).fetchall()

    vote_lookup: Dict[tuple[str, str], int] = {
        (str(r["category"]), str(r["moment_id"])): int(r["votes"]) for r in vote_rows
    }
    moments_by_category: Dict[str, List[Dict[str, Any]]] = {}
    for cat, items in SRH_MOMENTS_CATALOG.items():
        cat_total = sum(vote_lookup.get((cat, it["id"]), 0) for it in items)
        max_votes = max((vote_lookup.get((cat, it["id"]), 0) for it in items), default=0)
        rows_list = []
        for it in items:
            v_count = vote_lookup.get((cat, it["id"]), 0)
            pct = round((v_count / cat_total) * 100) if cat_total > 0 else 0
            rows_list.append(
                {
                    "moment_id": it["id"],
                    "title": it["title"],
                    "votes": v_count,
                    "percentage": f"{pct}%",
                    "status": "TOP VOTED" if (max_votes > 0 and v_count == max_votes) else "",
                }
            )
        rows_list.sort(key=lambda r: (-int(r["votes"]), r["moment_id"]))
        moments_by_category[cat] = rows_list

    return {
        "db_path": DB_PATH,
        "visitors": {
            "unique_visitors": int(v_row["unique_visitors"]) if v_row else 0,
            "total_visits": int(v_row["total_visits"]) if v_row else 0,
        },
        "guess_score": [dict(r) for r in guess_rows],
        "super_over": [dict(r) for r in super_rows],
        "umpire": [dict(r) for r in umpire_rows],
        "moment_votes": [dict(r) for r in vote_rows],
        "moments_by_category": moments_by_category,
    }
