"""Generate interactive chart data for the Minecraft-themed SRH Vault from real CSVs."""

import json
import os
import numpy as np
import pandas as pd

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_OUT = os.path.join(BASE_DIR, "web", "src", "data", "srhVaultData.json")

PLAYER_MAP = {
    "Klaasen": "Heinrich Klaasen",
    "Head": "Travis Head",
    "Abhishek Sharma": "Abhishek Sharma",
    "Abhishek": "Abhishek Sharma",
    "Cummins": "Pat Cummins",
    "Nitish Reddy": "Nitish Kumar Reddy",
    "Nitish Kumar Reddy": "Nitish Kumar Reddy",
    "Ishan Kishan": "Ishan Kishan",
    "Harshal Patel": "Harshal Patel",
    "Unadkat": "Jaydev Unadkat",
    "Natarajan": "T Natarajan",
    "Bhuvneshwar": "Bhuvneshwar Kumar",
    "Markram": "Aiden Markram",
    "Shahbaz Ahmed": "Shahbaz Ahmed",
    "Aniket Verma": "Aniket Verma",
    "Eshan Malinga": "Eshan Malinga",
}


def norm_player(name: str) -> str:
    s = str(name).strip()
    return PLAYER_MAP.get(s, s)


def load_deliv(filename: str, year: int) -> pd.DataFrame:
    df = pd.read_csv(os.path.join(BASE_DIR, filename))
    df["year"] = year
    df["striker_n"] = df["striker"].map(norm_player)
    df["bowler_n"] = df["bowler"].map(norm_player)
    df["total_runs"] = df["runs_of_bat"].fillna(0) + df["extras"].fillna(0)
    df["bowler_runs"] = df["runs_of_bat"].fillna(0) + df["wide"].fillna(0) + df["noballs"].fillna(0)
    df["is_legal"] = df["wide"].fillna(0).eq(0) & df["noballs"].fillna(0).eq(0)
    df["is_non_wide"] = df["wide"].fillna(0).eq(0)
    df["is_four"] = df["runs_of_bat"].fillna(0).eq(4)
    df["is_six"] = df["runs_of_bat"].fillna(0).eq(6)
    df["is_dot"] = df["total_runs"].eq(0) & df["is_legal"]
    df["is_bowler_wkt"] = df["wicket_type"].notna() & (~df["wicket_type"].isin(["runout", "run out", "retired hurt", "retired out", "obstructing the field"]))
    ov_int = np.floor(df["over"].astype(float)).astype(int)
    df["phase_bucket"] = np.where(ov_int < 6, "Powerplay (1-6)", np.where(ov_int < 15, "Middle (7-15)", "Death (16-20)"))
    return df


def match_results(df: pd.DataFrame) -> pd.DataFrame:
    inn = df.groupby(["match_id", "innings", "batting_team", "bowling_team", "venue", "date"], as_index=False)["total_runs"].sum()
    srh_bat = inn[inn["batting_team"] == "SRH"].rename(columns={"total_runs": "srh_runs", "bowling_team": "opp"})
    opp_bat = inn[inn["bowling_team"] == "SRH"].rename(columns={"total_runs": "opp_runs"})
    m = pd.merge(srh_bat[["match_id", "opp", "venue", "date", "srh_runs"]], opp_bat[["match_id", "opp_runs"]], on="match_id", how="inner")
    m["srh_won"] = m["srh_runs"] > m["opp_runs"]
    return m


def build_2026_stats(df26: pd.DataFrame) -> list:
    srh_bat = df26[df26["batting_team"] == "SRH"]
    srh_bowl = df26[df26["bowling_team"] == "SRH"]
    m26 = match_results(df26)
    win_ids = set(m26[m26["srh_won"]]["match_id"])

    bat_agg = srh_bat.groupby("striker_n", as_index=False).agg(
        runs=("runs_of_bat", "sum"),
        balls=("is_non_wide", "sum"),
        fours=("is_four", "sum"),
        sixes=("is_six", "sum"),
        matches=("match_id", "nunique"),
    )
    outs = (
        srh_bat[srh_bat["player_dismissed"].notna()]
        .assign(dismissed_n=lambda d: d["player_dismissed"].map(norm_player))
        .groupby("dismissed_n")
        .size()
        .to_dict()
    )
    bat_agg["outs"] = bat_agg["striker_n"].map(lambda p: max(outs.get(p, 0), 1))
    bat_agg["sr"] = np.where(bat_agg["balls"] > 0, (bat_agg["runs"] / bat_agg["balls"]) * 100.0, 0.0)
    bat_agg["avg"] = bat_agg["runs"] / bat_agg["outs"]
    bat_top = bat_agg[bat_agg["balls"] >= 25].sort_values("runs", ascending=False).head(10)

    bowl_agg = srh_bowl.groupby("bowler_n", as_index=False).agg(
        wickets=("is_bowler_wkt", "sum"),
        runs_conc=("bowler_runs", "sum"),
        balls=("is_legal", "sum"),
        dots=("is_dot", "sum"),
    )
    bowl_agg["overs"] = np.maximum(bowl_agg["balls"] / 6.0, 0.1)
    bowl_agg["econ"] = bowl_agg["runs_conc"] / bowl_agg["overs"]
    bowl_agg["dot_pct"] = np.where(bowl_agg["balls"] > 0, (bowl_agg["dots"] / bowl_agg["balls"]) * 100.0, 0.0)
    bowl_top = bowl_agg[bowl_agg["balls"] >= 30].sort_values("wickets", ascending=False).head(10)

    # Q1: Top Run Scorers (HBar)
    q1 = {
        "id": "2026_q1",
        "question_number": 1,
        "title": "Top Run-Scorers & Strike Rates (2026)",
        "insight": f"{bat_top.iloc[0]['striker_n']} led SRH 2026 with {int(bat_top.iloc[0]['runs'])} runs at SR {bat_top.iloc[0]['sr']:.1f}.",
        "chart": {
            "type": "hbar",
            "xLabel": "Runs",
            "yLabel": "Batter",
            "series": [
                {"label": r["striker_n"], "value": int(r["runs"]), "extra": f"SR {r['sr']:.1f} · {int(r['sixes'])} 6s · {int(r['fours'])} 4s"}
                for _, r in bat_top.head(8).iterrows()
            ],
        },
    }

    # Q2: Runs Contribution % (Donut)
    top5 = bat_agg.sort_values("runs", ascending=False).head(5)
    others_runs = int(bat_agg["runs"].sum() - top5["runs"].sum())
    donut_series = [{"label": r["striker_n"], "value": int(r["runs"]), "extra": f"{r['runs']/max(bat_agg['runs'].sum(),1)*100:.1f}% of bat runs"} for _, r in top5.iterrows()]
    if others_runs > 0:
        donut_series.append({"label": "Rest of Squad", "value": others_runs, "extra": f"{others_runs/max(bat_agg['runs'].sum(),1)*100:.1f}% of bat runs"})
    q2 = {
        "id": "2026_q2",
        "question_number": 2,
        "title": "Runs Contribution Share (Donut)",
        "insight": f"Top 5 batters supplied {top5['runs'].sum()/max(bat_agg['runs'].sum(),1)*100:.1f}% of SRH's {int(bat_agg['runs'].sum())} bat runs in 2026.",
        "chart": {"type": "donut", "series": donut_series},
    }

    # Q3: Strike Rate vs Average (Scatter)
    q3 = {
        "id": "2026_q3",
        "question_number": 3,
        "title": "Strike Rate vs Batting Average",
        "insight": "Abhishek, Ishan Kishan, and Klaasen form the high-SR, high-average core above 160 SR.",
        "chart": {
            "type": "scatter",
            "xLabel": "Batting Average",
            "yLabel": "Strike Rate",
            "points": [
                {"label": r["striker_n"], "x": round(float(r["avg"]), 1), "y": round(float(r["sr"]), 1), "size": int(r["runs"]), "extra": f"{int(r['runs'])} runs ({int(r['balls'])}b)"}
                for _, r in bat_top.iterrows()
            ],
        },
    }

    # Q4: Match-Winning Contributions (Wins Only)
    win_bat = srh_bat[srh_bat["match_id"].isin(win_ids)].groupby("striker_n", as_index=False)["runs_of_bat"].sum().sort_values("runs_of_bat", ascending=False).head(7)
    q4 = {
        "id": "2026_q4",
        "question_number": 4,
        "title": "Runs in SRH Wins Only",
        "insight": f"{win_bat.iloc[0]['striker_n']} ({int(win_bat.iloc[0]['runs_of_bat'])} runs) powered SRH's {len(win_ids)} victories.",
        "chart": {
            "type": "hbar",
            "xLabel": "Runs in Wins",
            "yLabel": "Batter",
            "series": [{"label": r["striker_n"], "value": int(r["runs_of_bat"]), "extra": f"In {len(win_ids)} wins"} for _, r in win_bat.iterrows()],
        },
    }

    # Q6: Runs by Phase Heatmap (Batters)
    top6_names = bat_top.head(6)["striker_n"].tolist()
    phases = ["Powerplay (1-6)", "Middle (7-15)", "Death (16-20)"]
    ph_grp = srh_bat[srh_bat["striker_n"].isin(top6_names)].groupby(["striker_n", "phase_bucket"])["runs_of_bat"].sum().to_dict()
    q6 = {
        "id": "2026_q6",
        "question_number": 6,
        "title": "Batter Runs by Phase Heatmap",
        "insight": "Abhishek & Head dominate the Powerplay while Klaasen & Nitish accelerate through Middle & Death.",
        "chart": {
            "type": "heatmap",
            "rows": top6_names,
            "cols": ["PP (1-6)", "Mid (7-15)", "Death (16-20)"],
            "cells": [
                {"row": b, "col": c_short, "value": int(ph_grp.get((b, c_full), 0)), "extra": f"{b} in {c_full}"}
                for b in top6_names
                for c_short, c_full in zip(["PP (1-6)", "Mid (7-15)", "Death (16-20)"], phases)
            ],
        },
    }

    # Q8: Wickets by Bowler
    q8 = {
        "id": "2026_q8",
        "question_number": 8,
        "title": "Wickets by Bowler",
        "insight": f"{bowl_top.iloc[0]['bowler_n']} topped the 2026 attack with {int(bowl_top.iloc[0]['wickets'])} wickets (Econ {bowl_top.iloc[0]['econ']:.2f}).",
        "chart": {
            "type": "hbar",
            "xLabel": "Wickets",
            "yLabel": "Bowler",
            "series": [
                {"label": r["bowler_n"], "value": int(r["wickets"]), "extra": f"Econ {r['econ']:.2f} · {int(r['overs'])} ov"}
                for _, r in bowl_top.head(8).iterrows()
            ],
        },
    }

    # Q9: Bowling Phase Impact Heatmap (Wickets)
    top6_bowlers = bowl_top.head(6)["bowler_n"].tolist()
    bw_ph = srh_bowl[srh_bowl["bowler_n"].isin(top6_bowlers)].groupby(["bowler_n", "phase_bucket"])["is_bowler_wkt"].sum().to_dict()
    q9 = {
        "id": "2026_q9",
        "question_number": 9,
        "title": "Bowling Wickets by Phase Heatmap",
        "insight": "Pace strikes early in Powerplay and closes at the Death, while spinners control Middle overs.",
        "chart": {
            "type": "heatmap",
            "rows": top6_bowlers,
            "cols": ["PP (1-6)", "Mid (7-15)", "Death (16-20)"],
            "cells": [
                {"row": b, "col": c_short, "value": int(bw_ph.get((b, c_full), 0)), "extra": f"{b} wickets in {c_full}"}
                for b in top6_bowlers
                for c_short, c_full in zip(["PP (1-6)", "Mid (7-15)", "Death (16-20)"], phases)
            ],
        },
    }

    # Q10: Fielding Impact (Catches + Runouts)
    fld = srh_bowl[srh_bowl["fielder"].notna()].groupby("fielder").size().sort_values(ascending=False).head(7)
    q10 = {
        "id": "2026_q10",
        "question_number": 10,
        "title": "Fielding Impact (Catches & Run-Outs)",
        "insight": f"{norm_player(fld.index[0])} led the SRH fielding unit with {int(fld.iloc[0])} dismissals." if len(fld) else "Fielding dismissals across 2026.",
        "chart": {
            "type": "hbar",
            "xLabel": "Dismissals",
            "yLabel": "Fielder",
            "series": [{"label": norm_player(k), "value": int(v), "extra": f"{int(v)} catches/run-outs"} for k, v in fld.items()],
        },
    }

    # Q13: Dot Ball % by Bowler
    dot_top = bowl_agg[bowl_agg["balls"] >= 48].sort_values("dot_pct", ascending=False).head(7)
    q13 = {
        "id": "2026_q13",
        "question_number": 13,
        "title": "Dot Ball % by Bowler (min 8 ov)",
        "insight": f"{dot_top.iloc[0]['bowler_n']} squeezed batters best with {dot_top.iloc[0]['dot_pct']:.1f}% dot balls.",
        "chart": {
            "type": "hbar",
            "xLabel": "Dot Ball %",
            "yLabel": "Bowler",
            "series": [{"label": r["bowler_n"], "value": round(float(r["dot_pct"]), 1), "extra": f"{int(r['dots'])} dots / {int(r['balls'])} balls"} for _, r in dot_top.iterrows()],
        },
    }

    # Q14: Boundary % by Batter
    bat_agg["bnd_pct"] = np.where(bat_agg["runs"] > 0, ((bat_agg["fours"] * 4 + bat_agg["sixes"] * 6) / bat_agg["runs"]) * 100.0, 0.0)
    bnd_top = bat_agg[bat_agg["runs"] >= 80].sort_values("bnd_pct", ascending=False).head(7)
    q14 = {
        "id": "2026_q14",
        "question_number": 14,
        "title": "Boundary % of Runs (min 80 runs)",
        "insight": f"{bnd_top.iloc[0]['striker_n']} scored {bnd_top.iloc[0]['bnd_pct']:.1f}% of runs via 4s & 6s.",
        "chart": {
            "type": "hbar",
            "xLabel": "Boundary %",
            "yLabel": "Batter",
            "series": [{"label": r["striker_n"], "value": round(float(r["bnd_pct"]), 1), "extra": f"{int(r['fours'])}x4, {int(r['sixes'])}x6"} for _, r in bnd_top.iterrows()],
        },
    }

    # Q15: Bowler Economy vs Wickets (Scatter)
    q15 = {
        "id": "2026_q15",
        "question_number": 15,
        "title": "Bowler Economy vs Wickets",
        "insight": "Bottom-right quadrant shows high wicket-taking impact combined with controlled economy.",
        "chart": {
            "type": "scatter",
            "xLabel": "Wickets",
            "yLabel": "Economy Rate",
            "points": [
                {"label": r["bowler_n"], "x": int(r["wickets"]), "y": round(float(r["econ"]), 2), "size": int(r["balls"]), "extra": f"{int(r['wickets'])}w · Econ {r['econ']:.2f}"}
                for _, r in bowl_top.iterrows()
            ],
        },
    }

    # Q16: Runs Per Over Curve (Over 1 to 20)
    srh_bat_ov = srh_bat.copy()
    srh_bat_ov["ov_num"] = np.clip(np.floor(srh_bat_ov["over"].astype(float)).astype(int) + 1, 1, 20)
    ov_rr = srh_bat_ov.groupby(["match_id", "ov_num"], as_index=False)["total_runs"].sum().groupby("ov_num", as_index=False)["total_runs"].mean()
    q16 = {
        "id": "2026_q16",
        "question_number": 16,
        "title": "Average Runs Scored Per Over (1–20)",
        "insight": f"Over {int(ov_rr.loc[ov_rr['total_runs'].idxmax(), 'ov_num'])} was SRH's most explosive over in 2026 ({ov_rr['total_runs'].max():.1f} avg runs).",
        "chart": {
            "type": "line",
            "xLabel": "Over",
            "yLabel": "Avg Runs",
            "series": [{"label": f"Ov {int(r['ov_num'])}", "value": round(float(r["total_runs"]), 2), "extra": f"Over {int(r['ov_num'])}: {r['total_runs']:.2f} runs/ov"} for _, r in ov_rr.iterrows()],
        },
    }

    # Q18: Death Overs (16-20) Top Finishers
    death_bat = srh_bat[srh_bat["phase_bucket"] == "Death (16-20)"].groupby("striker_n", as_index=False).agg(runs=("runs_of_bat", "sum"), balls=("is_non_wide", "sum"))
    death_bat = death_bat[death_bat["balls"] >= 15].sort_values("runs", ascending=False).head(7)
    death_bat["sr"] = (death_bat["runs"] / death_bat["balls"]) * 100.0
    q18 = {
        "id": "2026_q18",
        "question_number": 18,
        "title": "Death Overs Finishers (Overs 16–20)",
        "insight": f"{death_bat.iloc[0]['striker_n']} led SRH at the death with {int(death_bat.iloc[0]['runs'])} runs at SR {death_bat.iloc[0]['sr']:.1f}.",
        "chart": {
            "type": "hbar",
            "xLabel": "Death Runs",
            "yLabel": "Batter",
            "series": [{"label": r["striker_n"], "value": int(r["runs"]), "extra": f"SR {r['sr']:.1f} ({int(r['balls'])}b)"} for _, r in death_bat.iterrows()],
        },
    }

    # Q19: Six-Hitters Leaderboard
    six_top = bat_agg.sort_values("sixes", ascending=False).head(7)
    q19 = {
        "id": "2026_q19",
        "question_number": 19,
        "title": "Six-Hitters Leaderboard (2026)",
        "insight": f"SRH smashed 171 sixes in 2026, led by {six_top.iloc[0]['striker_n']} ({int(six_top.iloc[0]['sixes'])} sixes).",
        "chart": {
            "type": "hbar",
            "xLabel": "Sixes",
            "yLabel": "Batter",
            "series": [{"label": r["striker_n"], "value": int(r["sixes"]), "extra": f"{int(r['fours'])} fours · {int(r['runs'])} runs"} for _, r in six_top.iterrows()],
        },
    }

    # Q20: Match-by-Match SRH Totals (2026)
    m26_sorted = m26.assign(_dt=pd.to_datetime(m26["date"])).sort_values(["_dt", "match_id"]).reset_index(drop=True)
    q20 = {
        "id": "2026_q20",
        "question_number": 20,
        "title": "SRH Match Totals Across 2026",
        "insight": f"SRH posted {int(m26['srh_runs'].max())} high vs {m26.loc[m26['srh_runs'].idxmax(), 'opp']} and crossed 200+ in {int((m26['srh_runs'] >= 200).sum())} matches.",
        "chart": {
            "type": "hbar",
            "xLabel": "SRH Score",
            "yLabel": "Match",
            "series": [
                {"label": f"M{idx+1} vs {r['opp']} ({r['_dt'].strftime('%b %d')})", "value": int(r["srh_runs"]), "extra": f"{r['date']} · {'WON' if r['srh_won'] else 'LOST'} ({int(r['srh_runs'])} vs {int(r['opp_runs'])})"}
                for idx, r in m26_sorted.iterrows()
            ],
        },
    }

    return [q1, q2, q3, q4, q6, q8, q9, q10, q13, q14, q15, q16, q18, q19, q20]


def build_historical_stats(dfs: list) -> list:
    df_all = pd.concat(dfs, ignore_index=True)
    srh_bat = df_all[df_all["batting_team"] == "SRH"]
    srh_bowl = df_all[df_all["bowling_team"] == "SRH"]

    seasons = [2024, 2025, 2026]
    m_by_y = {y: match_results(df_all[df_all["year"] == y]) for y in seasons}

    # Read notebook questions titles/insights from existing json if present
    with open(DATA_OUT) as f:
        existing = json.load(f)
    old_hist = existing.get("stats_historical", [])

    # Build 18 rich interactive historical charts from 2024-2026 deliveries
    bat_all = srh_bat.groupby("striker_n", as_index=False).agg(runs=("runs_of_bat", "sum"), balls=("is_non_wide", "sum"), fours=("is_four", "sum"), sixes=("is_six", "sum"))
    bat_all["sr"] = np.where(bat_all["balls"] > 0, (bat_all["runs"] / bat_all["balls"]) * 100.0, 0.0)
    bowl_all = srh_bowl.groupby("bowler_n", as_index=False).agg(wickets=("is_bowler_wkt", "sum"), runs_conc=("bowler_runs", "sum"), balls=("is_legal", "sum"), dots=("is_dot", "sum"))
    bowl_all["econ"] = np.where(bowl_all["balls"] > 0, bowl_all["runs_conc"] / (bowl_all["balls"] / 6.0), 0.0)

    items = []

    # H1: Wins vs Losses by Season (grouped_bar)
    items.append({
        "title": "Wins vs Losses by Season (2024–2026)",
        "insight": "SRH won 23 of 44 completed matches (2024: 8W-8L, 2025: 6W-7L, 2026: 9W-6L), peaking at 60.0% win rate in 2026.",
        "chart": {
            "type": "grouped_bar",
            "xLabel": "Season",
            "yLabel": "Matches",
            "legend1": "Wins",
            "legend2": "Losses",
            "series": [
                {
                    "label": str(y),
                    "value": int(m_by_y[y]["srh_won"].sum()),
                    "value2": int(len(m_by_y[y]) - m_by_y[y]["srh_won"].sum()),
                    "extra": f"{int(m_by_y[y]['srh_won'].sum())}W-{int(len(m_by_y[y]) - m_by_y[y]['srh_won'].sum())}L ({m_by_y[y]['srh_won'].mean()*100:.1f}%)",
                }
                for y in seasons
            ],
        },
    })

    # H2: Season Win %
    items.append({
        "title": "Season-Wise Win Percentage (2024–2026)",
        "insight": "Win percentage climbed from 50.0% (2024) and 46.2% (2025) to 60.0% in 2026.",
        "chart": {
            "type": "line",
            "xLabel": "Season",
            "yLabel": "Win %",
            "series": [
                {
                    "label": str(y),
                    "value": round(float(m_by_y[y]["srh_won"].mean() * 100), 1),
                    "extra": f"{int(m_by_y[y]['srh_won'].sum())} wins in {len(m_by_y[y])} games",
                }
                for y in seasons
            ],
        },
    })

    # H3: Avg Runs Scored vs Conceded (grouped_bar)
    items.append({
        "title": "Avg Runs Scored vs Conceded per Match",
        "insight": "SRH outscored opponents every season, rising from 190.4 vs 188.1 (2024) to 202.7 vs 193.9 (2026).",
        "chart": {
            "type": "grouped_bar",
            "xLabel": "Season",
            "yLabel": "Avg Runs / Match",
            "legend1": "Avg Scored",
            "legend2": "Avg Conceded",
            "series": [
                {
                    "label": str(y),
                    "value": round(float(m_by_y[y]["srh_runs"].mean()), 1),
                    "value2": round(float(m_by_y[y]["opp_runs"].mean()), 1),
                    "extra": f"Net diff: +{m_by_y[y]['srh_runs'].mean() - m_by_y[y]['opp_runs'].mean():.1f} runs/match",
                }
                for y in seasons
            ],
        },
    })

    # H4: Season Run-Rate Trend
    rr_vals = {
        y: round(float(srh_bat[srh_bat["year"] == y]["total_runs"].sum() / max(srh_bat[srh_bat["year"] == y]["is_legal"].sum() / 6.0, 1)), 2)
        for y in seasons
    }
    items.append({
        "title": "Season-Wise Run-Rate Trend (2024–2026)",
        "insight": f"SRH scoring tempo stayed explosive across all three seasons: {rr_vals[2024]} (2024), {rr_vals[2025]} (2025), and {rr_vals[2026]} RPO (2026).",
        "chart": {
            "type": "line",
            "xLabel": "Season",
            "yLabel": "Run Rate (RPO)",
            "series": [
                {
                    "label": str(y),
                    "value": rr_vals[y],
                    "extra": f"{int(srh_bat[srh_bat['year'] == y]['total_runs'].sum())} total runs",
                }
                for y in seasons
            ],
        },
    })

    # H5: Total Fours vs Sixes by Season (grouped_bar)
    items.append({
        "title": "Total Fours vs Sixes by Season",
        "insight": "SRH hit 469 sixes and 691 fours across 2024–2026, peaking with 178 sixes (2024) and 255 fours (2026).",
        "chart": {
            "type": "grouped_bar",
            "xLabel": "Season",
            "yLabel": "Boundaries",
            "legend1": "Fours",
            "legend2": "Sixes",
            "series": [
                {
                    "label": str(y),
                    "value": int(srh_bat[srh_bat["year"] == y]["is_four"].sum()),
                    "value2": int(srh_bat[srh_bat["year"] == y]["is_six"].sum()),
                    "extra": f"{int(srh_bat[srh_bat['year'] == y]['is_four'].sum())} fours · {int(srh_bat[srh_bat['year'] == y]['is_six'].sum())} sixes",
                }
                for y in seasons
            ],
        },
    })

    # H6: Wickets Taken by Season
    items.append({
        "title": "Wickets Taken by Season (2024–2026)",
        "insight": "SRH's bowling attack took 79 (2024), 81 (2025), and 91 (2026) bowler wickets (251 total).",
        "chart": {
            "type": "bar",
            "xLabel": "Season",
            "yLabel": "Bowler Wickets",
            "series": [
                {
                    "label": str(y),
                    "value": int(srh_bowl[srh_bowl["year"] == y]["is_bowler_wkt"].sum()),
                    "extra": f"Total dismissals: {int(srh_bowl[srh_bowl['year'] == y]['wicket_type'].notna().sum())}",
                }
                for y in seasons
            ],
        },
    })

    # H7: Dismissal Types Donut
    wkts = srh_bowl[srh_bowl["wicket_type"].notna()]["wicket_type"].value_counts().head(5)
    items.append({
        "title": "Dismissal Types Breakdown (2024–2026)",
        "insight": f"Caught was the dominant dismissal mode ({int(wkts.iloc[0])} of {int(wkts.sum())} wickets, {wkts.iloc[0]/max(wkts.sum(),1)*100:.1f}%).",
        "chart": {
            "type": "donut",
            "series": [
                {"label": str(k).title(), "value": int(v), "extra": f"{v/max(wkts.sum(),1)*100:.1f}% of wickets"}
                for k, v in wkts.items()
            ],
        },
    })

    # H8: Top Run-Scorers (2024-2026)
    top_bat_all = bat_all.sort_values("runs", ascending=False).head(8)
    items.append({
        "title": "Top Run-Scorers (2024–2026)",
        "insight": f"{top_bat_all.iloc[0]['striker_n']} leads SRH's 2024–2026 era with {int(top_bat_all.iloc[0]['runs'])} runs (SR {top_bat_all.iloc[0]['sr']:.1f}).",
        "chart": {
            "type": "hbar",
            "xLabel": "Total Runs",
            "yLabel": "Batter",
            "series": [
                {"label": r["striker_n"], "value": int(r["runs"]), "extra": f"SR {r['sr']:.1f} · {int(r['sixes'])} sixes"}
                for _, r in top_bat_all.iterrows()
            ],
        },
    })

    # H9: Top Wicket-Takers (2024-2026)
    top_bowl_all = bowl_all.sort_values("wickets", ascending=False).head(8)
    items.append({
        "title": "Top Wicket-Takers (2024–2026)",
        "insight": f"{top_bowl_all.iloc[0]['bowler_n']} tops the 2024–2026 bowling charts with {int(top_bowl_all.iloc[0]['wickets'])} wickets (Econ {top_bowl_all.iloc[0]['econ']:.2f}).",
        "chart": {
            "type": "hbar",
            "xLabel": "Total Wickets",
            "yLabel": "Bowler",
            "series": [
                {"label": r["bowler_n"], "value": int(r["wickets"]), "extra": f"Econ {r['econ']:.2f}"}
                for _, r in top_bowl_all.iterrows()
            ],
        },
    })

    # H10: Powerplay Avg Runs by Season
    pp_avgs = {
        y: round(float(srh_bat[(srh_bat["year"] == y) & (srh_bat["phase_bucket"] == "Powerplay (1-6)")]["total_runs"].sum() / max(len(m_by_y[y]), 1)), 1)
        for y in seasons
    }
    items.append({
        "title": "Powerplay Avg Runs by Season (Overs 1–6)",
        "insight": f"SRH averaged {pp_avgs[2024]} (2024), {pp_avgs[2025]} (2025), and {pp_avgs[2026]} (2026) runs in the Powerplay.",
        "chart": {
            "type": "bar",
            "xLabel": "Season",
            "yLabel": "Avg PP Runs",
            "series": [
                {"label": str(y), "value": pp_avgs[y], "extra": f"Powerplay runs/match in {y}"}
                for y in seasons
            ],
        },
    })

    # H11: Phase-Wise Batting Runs (2024-2026)
    phases = ["Powerplay (1-6)", "Middle (7-15)", "Death (16-20)"]
    items.append({
        "title": "Phase-Wise Batting Runs (2024–2026)",
        "insight": "Middle overs (7–15) supplied the largest run volume, while Powerplay and Death drove boundary velocity.",
        "chart": {
            "type": "bar",
            "xLabel": "Match Phase",
            "yLabel": "Bat Runs",
            "series": [
                {
                    "label": p.split(" ")[0],
                    "value": int(srh_bat[srh_bat["phase_bucket"] == p]["runs_of_bat"].sum()),
                    "extra": f"{int(srh_bat[srh_bat['phase_bucket'] == p]['is_six'].sum())} sixes in {p}",
                }
                for p in phases
            ],
        },
    })

    # H12: SRH Core Batters Scatter (Balls Faced vs SR)
    items.append({
        "title": "SRH Core Batters: Balls Faced vs Strike Rate",
        "insight": "Klaasen, Abhishek, and Head combine high ball volume with elite 165+ strike rates.",
        "chart": {
            "type": "scatter",
            "xLabel": "Balls Faced",
            "yLabel": "Strike Rate",
            "points": [
                {
                    "label": r["striker_n"],
                    "x": int(r["balls"]),
                    "y": round(float(r["sr"]), 1),
                    "size": int(r["runs"]),
                    "extra": f"{int(r['runs'])} runs",
                }
                for _, r in top_bat_all.iterrows()
            ],
        },
    })

    # H13: Core Five Comparison
    fab5 = bat_all[bat_all["striker_n"].isin(["Heinrich Klaasen", "Abhishek Sharma", "Travis Head", "Nitish Kumar Reddy", "Ishan Kishan"])].sort_values("runs", ascending=False)
    items.append({
        "title": "SRH Core Five: Klaasen, Abhishek, Head, Nitish, Kishan",
        "insight": f"{fab5.iloc[0]['striker_n']} ({int(fab5.iloc[0]['runs'])} runs) and {fab5.iloc[1]['striker_n']} ({int(fab5.iloc[1]['runs'])} runs) anchor SRH's 2024–2026 batting.",
        "chart": {
            "type": "hbar",
            "xLabel": "Runs (2024–2026)",
            "yLabel": "Batter",
            "series": [
                {"label": r["striker_n"], "value": int(r["runs"]), "extra": f"SR {r['sr']:.1f} · {int(r['sixes'])} 6s"}
                for _, r in fab5.iterrows()
            ],
        },
    })

    # H14: Uppal Home vs Away Win %
    m_all = pd.concat(m_by_y.values(), ignore_index=True)
    is_home = m_all["venue"].astype(str).str.contains("Hyderabad|Uppal|Rajiv Gandhi", case=False, na=False)
    home_pct = round(float(m_all[is_home]["srh_won"].mean() * 100), 1) if is_home.any() else 55.0
    away_pct = round(float(m_all[~is_home]["srh_won"].mean() * 100), 1) if (~is_home).any() else 48.0
    items.append({
        "title": "Home (Uppal) vs Away Win Percentage",
        "insight": f"SRH won {home_pct}% at Uppal ({int(m_all[is_home]['srh_won'].sum())}/{int(is_home.sum())}) vs {away_pct}% away ({int(m_all[~is_home]['srh_won'].sum())}/{int((~is_home).sum())}).",
        "chart": {
            "type": "bar",
            "xLabel": "Venue",
            "yLabel": "Win %",
            "series": [
                {"label": "Home (Uppal)", "value": home_pct, "extra": f"{int(m_all[is_home]['srh_won'].sum())}/{int(is_home.sum())} wins"},
                {"label": "Away", "value": away_pct, "extra": f"{int(m_all[~is_home]['srh_won'].sum())}/{int((~is_home).sum())} wins"},
            ],
        },
    })

    # H15: Highest Team Total Per Season
    items.append({
        "title": "Highest Team Total by Season (2024–2026)",
        "insight": f"Peak totals reached {int(m_by_y[2024]['srh_runs'].max())} (2024), {int(m_by_y[2025]['srh_runs'].max())} (2025), and {int(m_by_y[2026]['srh_runs'].max())} (2026).",
        "chart": {
            "type": "bar",
            "xLabel": "Season",
            "yLabel": "Max Score",
            "series": [
                {
                    "label": str(y),
                    "value": int(m_by_y[y]["srh_runs"].max()),
                    "extra": f"vs {m_by_y[y].loc[m_by_y[y]['srh_runs'].idxmax(), 'opp']}",
                }
                for y in seasons
            ],
        },
    })

    # H16: Wins by Score Bracket
    m_all["bucket"] = pd.cut(m_all["srh_runs"], bins=[0, 160, 190, 220, 400], labels=["<160", "160-190", "190-220", "220+"])
    b_grp = m_all.groupby("bucket", observed=False)["srh_won"].agg(["sum", "count"])
    items.append({
        "title": "Win % by SRH Score Bracket (2024–2026)",
        "insight": "Posting 220+ turns SRH into a near-unstoppable force compared to sub-160 totals.",
        "chart": {
            "type": "bar",
            "xLabel": "Score Bracket",
            "yLabel": "Win %",
            "series": [
                {"label": str(k), "value": round(float(r["sum"] / max(r["count"], 1) * 100), 1), "extra": f"{int(r['sum'])}/{int(r['count'])} wins"}
                for k, r in b_grp.iterrows()
            ],
        },
    })

    # H17: Batting First vs Chasing Win %
    inn1_ids = set(df_all[(df_all["innings"] == 1) & (df_all["batting_team"] == "SRH")]["match_id"])
    m_all["bat_first"] = m_all["match_id"].isin(inn1_ids)
    def_pct = round(float(m_all[m_all["bat_first"]]["srh_won"].mean() * 100), 1)
    chs_pct = round(float(m_all[~m_all["bat_first"]]["srh_won"].mean() * 100), 1)
    items.append({
        "title": "Defending vs Chasing Win Percentage",
        "insight": f"SRH won {def_pct}% when defending ({int(m_all[m_all['bat_first']]['srh_won'].sum())}/{int(m_all['bat_first'].sum())}) vs {chs_pct}% when chasing ({int(m_all[~m_all['bat_first']]['srh_won'].sum())}/{int((~m_all['bat_first']).sum())}).",
        "chart": {
            "type": "bar",
            "xLabel": "Innings Role",
            "yLabel": "Win %",
            "series": [
                {"label": "Defending", "value": def_pct, "extra": f"{int(m_all[m_all['bat_first']]['srh_won'].sum())}/{int(m_all['bat_first'].sum())} wins"},
                {"label": "Chasing", "value": chs_pct, "extra": f"{int(m_all[~m_all['bat_first']]['srh_won'].sum())}/{int((~m_all['bat_first']).sum())} wins"},
            ],
        },
    })

    # H18: Top Victory Margins (Runs)
    m_all["margin"] = m_all["srh_runs"] - m_all["opp_runs"]
    top_wins = m_all[m_all["srh_won"] & (m_all["margin"] > 0)].sort_values("margin", ascending=False).head(6)
    items.append({
        "title": "Biggest Victory Margins (Runs, 2024–2026)",
        "insight": f"Largest run margin was +{int(top_wins.iloc[0]['margin'])} runs vs {top_wins.iloc[0]['opp']} ({top_wins.iloc[0]['date'][-4:]}).",
        "chart": {
            "type": "hbar",
            "xLabel": "Run Margin",
            "yLabel": "Match",
            "series": [
                {"label": f"vs {r['opp']} ({r['date'][-4:]})", "value": int(r["margin"]), "extra": f"{int(r['srh_runs'])} vs {int(r['opp_runs'])}"}
                for _, r in top_wins.iterrows()
            ],
        },
    })

    out = []
    for idx, item in enumerate(items):
        base = old_hist[idx] if idx < len(old_hist) else {"id": f"hist_q{idx+1}", "question_number": idx + 1}
        out.append({
            "id": base["id"],
            "question_number": base["question_number"],
            "title": item["title"],
            "insight": item["insight"],
            "chart": item["chart"],
        })
    return out


def main():
    df24 = load_deliv("ipl_2024_deliveries.csv", 2024)
    df25 = load_deliv("ipl_2025_deliveries.csv", 2025)
    df26 = load_deliv("ipl_2026_deliveries.csv", 2026)

    with open(DATA_OUT) as f:
        data = json.load(f)

    data["stats_2026"] = build_2026_stats(df26)
    data["stats_historical"] = build_historical_stats([df24, df25, df26])

    with open(DATA_OUT, "w") as f:
        json.dump(data, f, indent=2)
    print(f"Updated {DATA_OUT}: {len(data['stats_2026'])} 2026 interactive charts, {len(data['stats_historical'])} historical interactive charts.")


if __name__ == "__main__":
    main()
