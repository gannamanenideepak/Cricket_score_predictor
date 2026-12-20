"""SQLite persistence for multi-game player leaderboards."""

import os
import sqlite3
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB_PATH = os.path.join(BASE_DIR, "scores.db")


def _get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, timeout=10.0)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    """Ensure the leaderboard table exists."""
    with _get_conn() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS leaderboard (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                game_id TEXT NOT NULL,
                player_name TEXT NOT NULL,
                best_score INTEGER NOT NULL,
                updated_at TEXT NOT NULL,
                UNIQUE(game_id, player_name)
            )
            """
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_leaderboard_rank ON leaderboard (game_id, best_score DESC, updated_at ASC)"
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS moment_votes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                category TEXT NOT NULL,
                moment_id TEXT NOT NULL,
                voter_id TEXT NOT NULL,
                created_at TEXT NOT NULL,
                UNIQUE(category, voter_id)
            )
            """
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_moment_votes_cat ON moment_votes (category, moment_id)"
        )
        conn.commit()


def get_leaderboard(game_id: str = "guess_score", limit: int = 10) -> List[Dict[str, Any]]:
    """Return top players for a game ordered by best_score DESC."""
    init_db()
    with _get_conn() as conn:
        rows = conn.execute(
            """
            SELECT player_name, best_score, updated_at
            FROM leaderboard
            WHERE game_id = ?
            ORDER BY best_score DESC, updated_at ASC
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
    clean_name = " ".join(player_name.strip().split())[:24] or "Player"
    now_iso = datetime.now(timezone.utc).isoformat(timespec="seconds")

    with _get_conn() as conn:
        existing = conn.execute(
            "SELECT best_score FROM leaderboard WHERE game_id = ? AND LOWER(player_name) = LOWER(?)",
            (game_id, clean_name),
        ).fetchone()

        if existing is None:
            conn.execute(
                "INSERT INTO leaderboard (game_id, player_name, best_score, updated_at) VALUES (?, ?, ?, ?)",
                (game_id, clean_name, int(score), now_iso),
            )
            best_score = int(score)
            is_new_best = True
        else:
            prev_best = int(existing["best_score"])
            if score > prev_best:
                conn.execute(
                    "UPDATE leaderboard SET best_score = ?, player_name = ?, updated_at = ? WHERE game_id = ? AND LOWER(player_name) = LOWER(?)",
                    (int(score), clean_name, now_iso, game_id, clean_name),
                )
                best_score = int(score)
                is_new_best = True
            else:
                best_score = prev_best
                is_new_best = False
        conn.commit()

        rank_row = conn.execute(
            """
            SELECT COUNT(*) + 1 AS rk
            FROM leaderboard
            WHERE game_id = ? AND best_score > ?
            """,
            (game_id, best_score),
        ).fetchone()
        rank = int(rank_row["rk"]) if rank_row else 1

    return {
        "player_name": clean_name,
        "score": int(score),
        "best_score": best_score,
        "is_new_best": is_new_best,
        "rank": rank,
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
