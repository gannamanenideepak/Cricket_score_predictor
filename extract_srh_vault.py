#!/usr/bin/env python3
"""Extract SRH 2026 and Historical (2013-2026) charts, insights, KPIs, and moments."""

import base64
import json
import re
from pathlib import Path
import pandas as pd

ROOT = Path(__file__).resolve().parent
CHARTS_DIR = ROOT / "web" / "public" / "srh-charts"
OUT_JSON = ROOT / "web" / "src" / "data" / "srhVaultData.json"

PLAYER_ALIASES = {
    "Klaasen": "Heinrich Klaasen",
    "Heinrich Klaasen": "Heinrich Klaasen",
    "Head": "Travis Head",
    "Travis Head": "Travis Head",
    "Abhishek": "Abhishek Sharma",
    "Abhishek Sharma": "Abhishek Sharma",
    "Cummins": "Pat Cummins",
    "Pat Cummins": "Pat Cummins",
    "Bhuvneshwar": "Bhuvneshwar Kumar",
    "Bhuvneshwar Kumar": "Bhuvneshwar Kumar",
    "Nitish Reddy": "Nitish Kumar Reddy",
    "Nitish Kumar Reddy": "Nitish Kumar Reddy",
    "NKR": "Nitish Kumar Reddy",
}

NON_BOWLER_WICKETS = {"runout", "run out", "retired hurt", "retired out", "obstructing the field"}


def clean_insight_text(raw: str) -> str:
    """Clean markdown formatting and condense insight to 1-2 crisp lines."""
    text = raw.strip()
    text = re.sub(r"\*\*(.+?)\*\*", r"\1", text)
    text = re.sub(r"\*(.+?)\*", r"\1", text)
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    joined = " ".join(lines)
    # Keep up to 2 sentences max for crisp UI display
    sentences = re.split(r"(?<=[.!?])\s+", joined)
    concise = " ".join(sentences[:2]).strip()
    return concise if concise else joined


def extract_notebook_questions(nb_path: Path, prefix: str) -> list[dict]:
    """Extract Question sections, PNG charts, and insights from a Jupyter notebook."""
    nb = json.loads(nb_path.read_text(encoding="utf-8"))
    cells = nb.get("cells", [])

    q_indices: list[tuple[int, int, str]] = []
    q_pattern = re.compile(r"^#{1,6}\s*Question\s+(\d+)\s*:\s*(.+)$", re.IGNORECASE)

    for idx, cell in enumerate(cells):
        if cell.get("cell_type") != "markdown":
            continue
        src = "".join(cell.get("source", []))
        for line in src.splitlines():
            m = q_pattern.match(line.strip())
            if m:
                q_num = int(m.group(1))
                q_title = m.group(2).strip()
                q_indices.append((idx, q_num, q_title))
                break

    results: list[dict] = []
    for pos, (start_idx, q_num, q_title) in enumerate(q_indices):
        end_idx = q_indices[pos + 1][0] if pos + 1 < len(q_indices) else len(cells)
        section_cells = cells[start_idx:end_idx]

        # 1. Extract embedded PNG chart
        png_b64 = None
        for c in section_cells:
            if c.get("cell_type") != "code":
                continue
            for out in c.get("outputs", []):
                data = out.get("data", {})
                if "image/png" in data:
                    img_data = data["image/png"]
                    png_b64 = "".join(img_data) if isinstance(img_data, list) else img_data
                    break
            if png_b64:
                break

        img_filename = f"{prefix}_q{q_num}.png"
        img_disk_path = CHARTS_DIR / img_filename
        if png_b64:
            img_disk_path.write_bytes(base64.b64decode(png_b64))

        # 2. Extract insight from Step 3: Insights -> next code cell stdout, or Answer markdown, or last code stdout
        insight = ""
        for i, c in enumerate(section_cells):
            src = "".join(c.get("source", []))
            if c.get("cell_type") == "markdown" and "Step 3: Insights" in src:
                if i + 1 < len(section_cells) and section_cells[i + 1].get("cell_type") == "code":
                    outs = section_cells[i + 1].get("outputs", [])
                    stdout = "".join(
                        "".join(o.get("text", []))
                        for o in outs
                        if o.get("output_type") == "stream"
                    )
                    if stdout.strip():
                        insight = clean_insight_text(stdout)
                        break

        if not insight:
            # Fallback: check **Answer:** markdown if it has real text (not placeholder)
            for c in section_cells:
                src = "".join(c.get("source", []))
                if c.get("cell_type") == "markdown" and "**Answer:**" in src:
                    cleaned = src.replace("**Answer:**", "").strip()
                    if cleaned and "appears below the chart" not in cleaned:
                        insight = clean_insight_text(cleaned)
                        break

        if not insight:
            # Fallback: last code cell stdout in section
            for c in reversed(section_cells):
                if c.get("cell_type") == "code":
                    outs = c.get("outputs", [])
                    stdout = "".join(
                        "".join(o.get("text", []))
                        for o in outs
                        if o.get("output_type") == "stream"
                    )
                    if stdout.strip():
                        insight = clean_insight_text(stdout)
                        break

        results.append(
            {
                "id": f"{prefix}_q{q_num}",
                "question_number": q_num,
                "title": q_title,
                "image": f"/srh-charts/{img_filename}",
                "insight": insight,
            }
        )

    return results


def compute_srh_stats(dfs: list[pd.DataFrame]) -> dict:
    """Compute SRH batting, bowling, and match KPIs across one or more delivery DataFrames."""
    df = pd.concat(dfs, ignore_index=True).copy()
    df["striker_norm"] = df["striker"].map(lambda x: PLAYER_ALIASES.get(x, x))
    df["bowler_norm"] = df["bowler"].map(lambda x: PLAYER_ALIASES.get(x, x))

    srh_bat = df[df["batting_team"] == "SRH"]
    srh_bowl = df[df["bowling_team"] == "SRH"]
    match_ids = sorted(set(srh_bat["match_id"]).union(set(srh_bowl["match_id"])))

    wins = 0
    highest_total = 0
    highest_label = ""
    for mid in match_ids:
        m = df[df["match_id"] == mid]
        teams = list(set(m["batting_team"].dropna()) | set(m["bowling_team"].dropna()))
        opp = next((t for t in teams if t != "SRH"), "OPP")
        srh_r = int((m[m["batting_team"] == "SRH"]["runs_of_bat"] + m[m["batting_team"] == "SRH"]["extras"]).sum())
        opp_r = int((m[m["batting_team"] == opp]["runs_of_bat"] + m[m["batting_team"] == opp]["extras"]).sum())
        srh_w = int(m[m["batting_team"] == "SRH"]["wicket_type"].notna().sum())
        if srh_r > opp_r:
            wins += 1
        if srh_r > highest_total:
            highest_total = srh_r
            highest_label = f"{srh_r}/{srh_w} vs {opp}"

    total_runs = int((srh_bat["runs_of_bat"] + srh_bat["extras"]).sum())
    bat_runs = int(srh_bat["runs_of_bat"].sum())
    sixes = int((srh_bat["runs_of_bat"] == 6).sum())
    fours = int((srh_bat["runs_of_bat"] == 4).sum())

    bowl_wickets_df = srh_bowl[
        srh_bowl["wicket_type"].notna() & ~srh_bowl["wicket_type"].isin(NON_BOWLER_WICKETS)
    ]
    total_wickets = int(srh_bowl["wicket_type"].notna().sum())

    bat_agg = srh_bat.groupby("striker_norm")["runs_of_bat"].sum().sort_values(ascending=False)
    top_batter_name = str(bat_agg.index[0])
    top_batter_runs = int(bat_agg.iloc[0])
    top_batter_sixes = int((srh_bat[srh_bat["striker_norm"] == top_batter_name]["runs_of_bat"] == 6).sum())

    bowl_agg = bowl_wickets_df.groupby("bowler_norm")["wicket_type"].count().sort_values(ascending=False)
    top_bowler_name = str(bowl_agg.index[0])
    top_bowler_wickets = int(bowl_agg.iloc[0])

    return {
        "matches": len(match_ids),
        "wins": wins,
        "total_runs": total_runs,
        "bat_runs": bat_runs,
        "sixes": sixes,
        "fours": fours,
        "wickets": total_wickets,
        "highest_total": highest_label,
        "top_batter": {
            "name": top_batter_name,
            "runs": top_batter_runs,
            "sixes": top_batter_sixes,
        },
        "top_bowler": {
            "name": top_bowler_name,
            "wickets": top_bowler_wickets,
        },
    }


def build_moments_2026(df26: pd.DataFrame) -> list[dict]:
    """Derive 5 rich 2026 SRH match highlights from ipl_2026_deliveries.csv."""
    srh_mids = sorted(
        set(df26[df26["batting_team"] == "SRH"]["match_id"]).union(
            set(df26[df26["bowling_team"] == "SRH"]["match_id"])
        )
    )
    match_summaries = []
    for mid in srh_mids:
        m = df26[df26["match_id"] == mid]
        teams = list(set(m["batting_team"].dropna()) | set(m["bowling_team"].dropna()))
        opp = next((t for t in teams if t != "SRH"), "OPP")
        srh_r = int((m[m["batting_team"] == "SRH"]["runs_of_bat"] + m[m["batting_team"] == "SRH"]["extras"]).sum())
        opp_r = int((m[m["batting_team"] == opp]["runs_of_bat"] + m[m["batting_team"] == opp]["extras"]).sum())
        srh_w = int(m[m["batting_team"] == "SRH"]["wicket_type"].notna().sum())
        opp_w = int(m[m["batting_team"] == opp]["wicket_type"].notna().sum())
        sixes = int((m[m["batting_team"] == "SRH"]["runs_of_bat"] == 6).sum())
        top_b = m[m["batting_team"] == "SRH"].groupby("striker")["runs_of_bat"].sum().sort_values(ascending=False)
        top_b_name = str(top_b.index[0]) if len(top_b) else ""
        top_b_runs = int(top_b.iloc[0]) if len(top_b) else 0
        margin = srh_r - opp_r
        match_summaries.append(
            {
                "match_id": int(mid),
                "date": str(m["date"].iloc[0]),
                "venue": str(m["venue"].iloc[0]),
                "opponent": opp,
                "srh_r": srh_r,
                "srh_w": srh_w,
                "opp_r": opp_r,
                "opp_w": opp_w,
                "sixes": sixes,
                "top_b_name": top_b_name,
                "top_b_runs": top_b_runs,
                "margin": margin,
            }
        )

    # Pick top 5 wins by SRH score (covers 253/4 vs RCB, 245/4 vs MI, 242/2 vs DC, 235/4 vs PBKS, 229/5 vs RR)
    top5 = sorted([m for m in match_summaries if m["margin"] > 0], key=lambda x: x["srh_r"], reverse=True)[:5]

    titles = [
        "Uppal Fireworks: 253/4 Demolition of RCB",
        "Wankhede 488-Run Classic: 2-Run Thriller vs MI",
        "Abhishek Sharma 135* Blitzkrieg vs DC",
        "17-Six Onslaught: 235/4 Statement vs PBKS",
        "Jaipur Nail-Biter: 229/5 Edge Over RR",
    ]

    moments = []
    for i, m in enumerate(top5):
        moments.append(
            {
                "id": f"m2026_{i + 1}",
                "match_id": m["match_id"],
                "title": titles[i] if i < len(titles) else f"SRH {m['srh_r']}/{m['srh_w']} vs {m['opponent']}",
                "date": m["date"],
                "opponent": m["opponent"],
                "venue": m["venue"],
                "score": f"SRH {m['srh_r']}/{m['srh_w']} vs {m['opponent']} {m['opp_r']}/{m['opp_w']}",
                "result": f"SRH won by {m['margin']} runs",
                "highlight": f"{m['top_b_name']} hammered {m['top_b_runs']} runs as SRH cleared the ropes {m['sixes']} times.",
                "image": None,
            }
        )
    return moments


def build_moments_historic() -> list[dict]:
    """Return 6 iconic 2013-2026 SRH franchise moments."""
    return [
        {
            "id": "mhist_1",
            "year": 2016,
            "title": "Maiden IPL Crown at Chinnaswamy",
            "opponent": "RCB",
            "venue": "M. Chinnaswamy Stadium, Bengaluru",
            "highlight": "David Warner's 69 and Ben Cutting's all-round cameo sealed an 8-run win for SRH's first IPL title.",
            "tag": "Champions",
            "image": None,
        },
        {
            "id": "mhist_2",
            "year": 2018,
            "title": "Defending 118 at Wankhede",
            "opponent": "MI",
            "venue": "Wankhede Stadium, Mumbai",
            "highlight": "Rashid Khan, Siddarth Kaul, and Bhuvneshwar Kumar bowled MI out for 87 to defend 118.",
            "tag": "Bowling Fortress",
            "image": None,
        },
        {
            "id": "mhist_3",
            "year": 2019,
            "title": "Warner & Bairstow 185-Run Opening Stand",
            "opponent": "RCB",
            "venue": "Rajiv Gandhi International Stadium, Hyderabad",
            "highlight": "SRH's highest-ever partnership (185) powered a 118-run victory — the franchise's largest win margin.",
            "tag": "Record Stand",
            "image": None,
        },
        {
            "id": "mhist_4",
            "year": 2024,
            "title": "287/3 — Shattering the IPL Record Books",
            "opponent": "RCB",
            "venue": "M. Chinnaswamy Stadium, Bengaluru",
            "highlight": "Travis Head's 39-ball century and 22 team sixes set a new all-time IPL team total benchmark.",
            "tag": "287/3 Record",
            "image": None,
        },
        {
            "id": "mhist_5",
            "year": 2024,
            "title": "167/0 in 9.4 Overs vs LSG",
            "opponent": "LSG",
            "venue": "Rajiv Gandhi International Stadium, Hyderabad",
            "highlight": "Travis Head (89*) and Abhishek Sharma (75*) chased 166 inside 10 overs in a batting blitz.",
            "tag": "Powerplay Assault",
            "image": None,
        },
        {
            "id": "mhist_6",
            "year": 2026,
            "title": "Abhishek 135 & Klaasen's 624-Run Season",
            "opponent": "DC & 2026 Campaign",
            "venue": "Rajiv Gandhi International Stadium, Hyderabad",
            "highlight": "SRH smashed 171 sixes and 3,041 runs in 2026, led by Klaasen (624) and Abhishek's 135.",
            "tag": "2026 Surge",
            "image": None,
        },
    ]


def main() -> None:
    CHARTS_DIR.mkdir(parents=True, exist_ok=True)
    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)

    stats_2026 = extract_notebook_questions(ROOT / "SRH_2026_Season_Deep_Dive.ipynb", "2026")
    stats_historical = extract_notebook_questions(ROOT / "SRH_Historical_Analysis_2013_2026.ipynb", "hist")

    df24 = pd.read_csv(ROOT / "ipl_2024_deliveries.csv")
    df25 = pd.read_csv(ROOT / "ipl_2025_deliveries.csv")
    df26 = pd.read_csv(ROOT / "ipl_2026_deliveries.csv")

    kpis_2026 = {"season": "2026", **compute_srh_stats([df26])}
    kpis_historical = {
        "window": "2024–2026",
        "notebook_span": "2013–2026",
        **compute_srh_stats([df24, df25, df26]),
        "season_breakdown": [
            {"season": 2024, **compute_srh_stats([df24])},
            {"season": 2025, **compute_srh_stats([df25])},
            {"season": 2026, **compute_srh_stats([df26])},
        ],
    }

    payload = {
        "kpis_2026": kpis_2026,
        "kpis_historical": kpis_historical,
        "stats_2026": stats_2026,
        "stats_historical": stats_historical,
        "moments_2026": build_moments_2026(df26),
        "moments_historic": build_moments_historic(),
    }

    OUT_JSON.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"Wrote {OUT_JSON}")
    print(f"stats_2026: {len(stats_2026)}, stats_historical: {len(stats_historical)}")
    print(f"moments_2026: {len(payload['moments_2026'])}, moments_historic: {len(payload['moments_historic'])}")


if __name__ == "__main__":
    main()
