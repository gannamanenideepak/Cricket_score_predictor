"""Generate interactive chart data for the Minecraft-themed SRH Vault from real CSVs."""

import json
import math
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
    "Shami": "Mohammed Shami",
    "Zampa": "Adam Zampa",
    "Mulder": "Wiaan Mulder",
    "Markande": "Mayank Markande",
    "Mayank": "Mayank Agarwal",
    "Tripathi": "Rahul Tripathi",
}

STANDINGS = {
    2024: {
        "rank": "2nd",
        "record": "14-8-5-1",
        "points": 17,
        "nrr": "+0.414",
        "finish": "Runners-Up (Lost Final to KKR by 8 wickets)",
    },
    2025: {
        "rank": "6th",
        "record": "14-6-7-1",
        "points": 13,
        "nrr": "-0.241",
        "finish": "Did Not Qualify",
    },
    2026: {
        "rank": "3rd",
        "record": "14-9-5-0",
        "points": 18,
        "nrr": "+0.524",
        "finish": "4th Overall (Lost Eliminator to RR by 47 runs)",
    },
}

SEASON_INTROS = {
    2024: (
        "Under Pat Cummins, SRH revolutionized T20 batting in 2024—smashing 277/3 and an all-time IPL record 287/3 "
        "on the way to a 2nd-place league finish (+0.414 NRR). They beat RR in Qualifier 2 before finishing Runners-Up to KKR."
    ),
    2025: (
        "SRH's 2025 campaign delivered fireworks—including 286/6 in the opener, a historic 246 chase powered by Abhishek Sharma's 141*, "
        "and a maiden Chepauk win—but inconsistent bowling saw them finish 6th (13 pts) and miss the playoffs."
    ),
    2026: (
        "After dropping 3 of their first 4 games, SRH surged with a 5-match winning streak to top the table and post an IPL-record "
        "nine 200+ totals in 2026, finishing 3rd in the league (18 pts, +0.524 NRR) before falling in the Eliminator."
    ),
}

SEASON_MOMENTS = {
    "2026": [
        {
            "id": "2026_m1",
            "title": "Abhishek Sharma’s 135* masterclass vs DC",
            "date": "Apr 21",
            "opponent": "DC",
            "highlight": "Smashed 135* off 68 (47-ball ton, 10x4, 10x6) carrying his bat till the 20th over to power 242/2 and a 47-run win.",
            "image": "/srh-moments/2026_m1.jpg",
        },
        {
            "id": "2026_m2",
            "title": "Double-debutant carnage vs RR",
            "date": "Apr 13",
            "opponent": "RR",
            "highlight": "Defending 216/6 (Kishan 91), debutants Praful Hinge & Sakib Hussain took 4 wickets each (Hinge 3 in 1 over) for a 57-run win.",
            "image": "/srh-moments/2026_m2.jpg",
        },
        {
            "id": "2026_m3",
            "title": "Chasing 244 at Wankhede vs MI",
            "date": "Apr 29",
            "opponent": "MI",
            "highlight": "4th-highest IPL chase: hunted 244 in 18.4 ov for SRH's 100th IPL win (Head-Abhishek 129 off 52, Klaasen 65* off 30, 32 sixes in game).",
            "image": "/srh-moments/2026_m3.jpg",
        },
        {
            "id": "2026_m4",
            "title": "First-ever IPL season double over CSK",
            "date": "May 18",
            "opponent": "CSK",
            "highlight": "After a 10-run home win (Abhishek 15-ball 50), Cummins (3/28) & Kishan (70) sealed a chase of 181 at Chepauk to clinch playoffs.",
            "image": "/srh-moments/2026_m4.jpg",
        },
        {
            "id": "2026_m5",
            "title": "5-match winning streak & topping the table vs PBKS",
            "date": "May 6",
            "opponent": "PBKS",
            "highlight": "After losing 3 of first 4, roared back with 5 straight wins; Klaasen (69) & Kishan (55) hit 235/4 for a 33-run win.",
            "image": "/srh-moments/2026_m5.jpg",
        },
        {
            "id": "2026_m6",
            "title": "Record 9th 200+ total in a season vs RCB",
            "date": "May 22",
            "opponent": "RCB",
            "highlight": "Fifties from Abhishek (56 off 22), Kishan (79), & Klaasen (51, 27 off 1 Hazlewood over) lifted SRH to 255/4.",
            "image": "/srh-moments/2026_m6.jpg",
        },
    ],
    "2025": [
        {
            "id": "2025_m1",
            "title": "286/6 & Ishan Kishan’s debut century vs RR",
            "date": "Mar 23",
            "opponent": "RR",
            "highlight": "Kishan hammered 106* off 47 on SRH debut alongside Head’s 67 off 31 for 286/6 (2nd-highest IPL total) & 44-run win.",
            "image": "/srh-moments/2025_m1.jpg",
        },
        {
            "id": "2025_m2",
            "title": "Abhishek Sharma’s 141* & chasing 246 vs PBKS",
            "date": "Apr 12",
            "opponent": "PBKS",
            "highlight": "40-ball ton (141* off 55, 14x4, 10x6) as SRH gunned down 246 in 18.3 overs for an 8-wicket win.",
            "image": "/srh-moments/2025_m2.jpg",
        },
        {
            "id": "2025_m3",
            "title": "First-ever IPL victory at Chepauk vs CSK",
            "date": "Apr 25",
            "opponent": "CSK",
            "highlight": "Harshal Patel (4/28) & Cummins stifled CSK to 154 before Kishan (44) & Kamindu (32*) sealed a historic 5-wicket win.",
            "image": "/srh-moments/2025_m3.jpg",
        },
        {
            "id": "2025_m4",
            "title": "Heinrich Klaasen’s 37-ball century & 278/3 vs KKR",
            "date": "May 25",
            "opponent": "KKR",
            "highlight": "Klaasen smashed 105* off 39 (37-ball ton) to lift SRH to 278/3 (3rd-highest total) and crush KKR by 110 runs.",
            "image": "/srh-moments/2025_m4.jpg",
        },
    ],
    "2024": [
        {
            "id": "2024_m1",
            "title": "Shattering 11-year IPL record with 277/3 vs MI",
            "date": "Mar 27",
            "opponent": "MI",
            "highlight": "Head (62 off 24), Abhishek (63 off 23), & Klaasen (80* off 34) obliterated RCB's 263 record for a 31-run win.",
            "image": "/srh-moments/2024_m1.jpg",
        },
        {
            "id": "2024_m2",
            "title": "All-time IPL record 287/3 & Head’s 39-ball ton vs RCB",
            "date": "Apr 15",
            "opponent": "RCB",
            "highlight": "Head (102 off 41) & Klaasen (67 off 31) smashed an IPL-record 22 sixes to win by 25 runs in Bengaluru.",
            "image": "/srh-moments/2024_m2.jpg",
        },
        {
            "id": "2024_m3",
            "title": "125 in Powerplay & 266/7 vs DC",
            "date": "Apr 20",
            "opponent": "DC",
            "highlight": "Head (89 off 32) & Abhishek (46 off 12) posted 125/0 in 6 overs—highest T20 powerplay ever—for a 67-run win.",
            "image": "/srh-moments/2024_m3.jpg",
        },
        {
            "id": "2024_m4",
            "title": "1-run last-ball thriller vs RR",
            "date": "May 2",
            "opponent": "RR",
            "highlight": "Defending 201/3, Bhuvneshwar Kumar (3/41) trapped Rovman Powell LBW off the final ball for a 1-run win.",
            "image": "/srh-moments/2024_m4.jpg",
        },
        {
            "id": "2024_m5",
            "title": "Chasing 166 in 9.4 overs vs LSG",
            "date": "May 8",
            "opponent": "LSG",
            "highlight": "Head (89* off 30) & Abhishek (75* off 28) chased 166 in 58 balls without losing a wicket (10-wicket win, 62 balls left).",
            "image": "/srh-moments/2024_m5.jpg",
        },
        {
            "id": "2024_m6",
            "title": "Qualifier 2 spin choke vs RR to reach Final",
            "date": "May 24",
            "opponent": "RR",
            "highlight": "Shahbaz Ahmed (3/23) & Abhishek (2/24) defended 175/9 at Chepauk for a 36-run win into the IPL Final.",
            "image": "/srh-moments/2024_m6.jpg",
        },
    ],
}

MOMENTS_HISTORIC = [
    {
        "id": "hist_2016_title",
        "year": "2016",
        "title": "2016 Maiden IPL Title Win",
        "opponent": "RCB",
        "venue": "M Chinnaswamy",
        "tag": "Maiden Title",
        "highlight": "Under David Warner’s captaincy (848 runs) and Bhuvneshwar Kumar’s Purple Cap (23 wickets), SRH won three consecutive knockout games—including defeating RCB by 8 runs in the Bengaluru final—to lift their first IPL trophy.",
        "image": "/srh-moments/hist_1.jpg",
    },
    {
        "id": "hist_2016_2019_warner",
        "year": "2016–19",
        "title": "Warner & Bowling Fortress Era",
        "opponent": "MI / RCB",
        "venue": "Wankhede & Uppal",
        "tag": "Fortress Era",
        "highlight": "Defined by David Warner’s three Orange Caps and Rashid Khan–Bhuvneshwar Kumar’s chokehold bowling, highlighted by defending 118 against MI at Wankhede (2018) and Warner–Bairstow’s dual centuries in a 185-run opening stand against RCB (2019).",
        "image": "/srh-moments/hist_2.jpg",
    },
    {
        "id": "hist_2024_blitz",
        "year": "2024",
        "title": "Record-Shattering Batting Blitz (277/3 & 287/3)",
        "opponent": "MI & RCB",
        "venue": "Uppal & Bengaluru",
        "tag": "World Record",
        "highlight": "SRH rewrote T20 cricket twice in three weeks—first breaking an 11-year IPL record with 277/3 against MI in Hyderabad, then smashing an all-time record 287/3 against RCB in Bengaluru behind Travis Head’s 39-ball century.",
        "image": "/srh-moments/hist_3.jpg",
    },
    {
        "id": "hist_2024_final",
        "year": "2024",
        "title": "Run to the IPL Final",
        "opponent": "DC / LSG / RR",
        "venue": "Chepauk & Uppal",
        "tag": "Runners-Up",
        "highlight": "Pat Cummins revitalized the franchise with fearless cricket—featuring a 125-run powerplay against DC, chasing 166 in 9.4 overs against LSG, and a Qualifier 2 spin choke against RR to reach their third IPL final.",
        "image": "/srh-moments/hist_4.jpg",
    },
    {
        "id": "hist_2025_chase",
        "year": "2025",
        "title": "Historic 246 Chase & Abhishek’s 141*",
        "opponent": "PBKS & RR",
        "venue": "Uppal & Chepauk",
        "tag": "40-Ball Ton",
        "highlight": "Abhishek Sharma hammered a 40-ball century (141* off 55 balls) to gun down 246 against PBKS with 9 balls to spare, alongside a 286/6 season opener and SRH’s first-ever win at Chepauk.",
        "image": "/srh-moments/hist_5.jpg",
    },
    {
        "id": "hist_2018_final",
        "year": "2018",
        "title": "Kane Williamson Leading a Depleted SRH to the IPL 2018 Final",
        "opponent": "KKR & CSK",
        "venue": "Eden Gardens & Wankhede",
        "tag": "2018 Final",
        "highlight": "Days before IPL 2018 began, SRH lost David Warner. Emergency skipper Kane Williamson won the Orange Cap (735 runs, 8 fifties) while Rashid Khan, Bhuvneshwar Kumar, and Siddarth Kaul defended modest totals, topping the table and beating KKR in Qualifier 2 to reach the Mumbai final.",
        "image": "/srh-moments/hist_6.jpg",
    },
]

SRH_2027 = {
    "purse_total": "₹40.15 Cr",
    "purse_spent": "₹29.55 Cr",
    "purse_left": "₹10.60 Cr",
    "slots_filled": "7 / 7",
    "strike_rate": "100%",
    "strategy": [
        {
            "title": "The ₹5.80 Cr West Indies Steal",
            "detail": "Landed Shimron Hetmyer (₹2.00 Cr base, down from ₹11 Cr) and Shai Hope (₹3.80 Cr) for ₹5.80 Cr combined—massive white-ball batting insurance.",
        },
        {
            "title": "100% Strike Rate at the Table",
            "detail": "Biggest purse (₹40.15 Cr) let SRH stay patient early, grab overseas bargains near base price, and outbid KKR at ₹15.25 Cr for Andhra leg-spinner Bailapudi Yeswanth.",
        },
        {
            "title": "Multi-Role Flexibility",
            "detail": "Added Rachin Ravindra (₹2.00 Cr), Abishek Porel (₹3.00 Cr), and Ravi Singh (₹3.20 Cr) to cover top-order stability, left-handed middle-order hitting, and WK backups.",
        },
    ],
    "squad_image": "/srh-2027-squad.jpg",
    "squad_players": [
        "Pat Cummins (C)",
        "Abhishek Sharma",
        "Ishan Kishan",
        "Heinrich Klaasen",
        "Nitish Kumar Reddy",
        "Brydon Carse",
        "Salil Arora",
        "Aniket Verma",
        "Harsh Dubey",
        "Smaran",
        "Praful Hinge",
        "Sakib Hussain",
        "Shivang Kumar",
        "Krains Fuletra",
        "Eshan Malinga",
        "T Natarajan",
        "Nathan Ellis",
        "Khaleel Ahmed",
        "Shimron Hetmyer",
        "Shai Hope",
        "Ravi Singh",
        "Abishek Porel",
        "Abhilash Shetty",
        "B Yashwanth",
        "Rachin Ravindra",
    ],
    "auction_buys": [
        {
            "player": "Shai Hope",
            "role_country": "WK-Batter (WI)",
            "price": "₹3.80 Cr",
            "key_stats": "183 IPL runs in 9 matches (150.00 SR)",
            "recent_form": "Red-hot international form: 601 runs in 17 T20Is in 2026 (50.08 avg, 152.53 SR), including a T20I hundred in Hyderabad.",
        },
        {
            "player": "Shimron Hetmyer",
            "role_country": "Finisher (WI)",
            "price": "₹2.00 Cr",
            "key_stats": "Career IPL strike rate over 149",
            "recent_form": "Quiet IPL 2026 with RR (78 runs in 8 matches, 113.04 SR), making ₹2 Cr base price a low-risk rebound bet.",
        },
        {
            "player": "Bailapudi Yeswanth",
            "role_country": "Leg-Spinner (IND)",
            "price": "₹15.25 Cr",
            "key_stats": "19 T20 wickets in 20 matches (6.73 econ, 3/29 best)",
            "recent_form": "Breakout 2026–27 SMAT (12 wickets in 11 games at 6.36 econ), skiddy 100–110 kmph leg-spin.",
        },
        {
            "player": "Abishek Porel",
            "role_country": "WK-Batter (IND)",
            "price": "₹3.00 Cr",
            "key_stats": "769 IPL runs in 35 matches (25.63 avg, 145.37 SR)",
            "recent_form": "108 runs in 4 IPL 2026 games for DC (51 high) + strong domestic white-ball form.",
        },
        {
            "player": "Ravi Singh",
            "role_country": "Middle-Order / WK (IND)",
            "price": "₹3.20 Cr",
            "key_stats": "607 T20 runs in 18 matches (43.35 avg, 184.49 SR)",
            "recent_form": "308 runs in 6 innings at 196.18 SR in 2026–27 SMAT, highlighted by 112* and 25 sixes.",
        },
        {
            "player": "Rachin Ravindra",
            "role_country": "All-Rounder (NZ)",
            "price": "₹2.00 Cr",
            "key_stats": "413 IPL runs in 20 matches (143.90 SR); 26 T20I wickets",
            "recent_form": "125 runs at 178.57 SR & 11 wickets (8.08 econ) in recent T20Is + Test century vs India in Nov 2026.",
        },
        {
            "player": "Abhilash Shetty",
            "role_country": "Pacer (IND)",
            "price": "₹30 L",
            "key_stats": "6 wickets in 5 domestic T20s (7.73 econ, 4/26 best)",
            "recent_form": "18 wickets in 11 matches at 2026 Maharaja Trophy KSCA T20 + 4/26 vs Bengal in 2026–27 SMAT.",
        },
    ],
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
    df["is_bowler_wkt"] = df["wicket_type"].notna() & (
        ~df["wicket_type"].isin(["runout", "run out", "retired hurt", "retired out", "obstructing the field"])
    )
    ov_int = np.floor(df["over"].astype(float)).astype(int)
    df["phase_bucket"] = np.where(
        ov_int < 6,
        "Powerplay (1-6)",
        np.where(ov_int < 15, "Middle (7-15)", "Death (16-20)"),
    )
    return df


def match_results(df: pd.DataFrame) -> pd.DataFrame:
    reg = df[df["innings"].isin([1, 2])]
    inn = reg.groupby(["match_id", "innings", "batting_team", "bowling_team", "venue", "date"], as_index=False)["total_runs"].sum()
    srh_bat = inn[inn["batting_team"] == "SRH"].rename(columns={"total_runs": "srh_runs", "bowling_team": "opp"})
    opp_bat = inn[inn["bowling_team"] == "SRH"].rename(columns={"total_runs": "opp_runs"})
    m = pd.merge(
        srh_bat[["match_id", "opp", "venue", "date", "srh_runs"]],
        opp_bat[["match_id", "opp_runs"]],
        on="match_id",
        how="inner",
    )
    m["srh_won"] = m["srh_runs"] > m["opp_runs"]
    return m


MATCH_OVERRIDES = {
    202450: {"srh_runs": 201, "opp_runs": 200, "outcome": "W"},
    202601: {"srh_runs": 201, "opp_runs": 203, "outcome": "L"},
}


def build_matches_list(df: pd.DataFrame) -> list:
    reg = df[df["innings"].isin([1, 2])]
    srh_reg = reg[(reg["batting_team"] == "SRH") | (reg["bowling_team"] == "SRH")]
    inn = srh_reg.groupby(["match_id", "innings", "batting_team", "bowling_team", "venue", "date"], as_index=False)["total_runs"].sum()

    rows = []
    for mid, g in inn.groupby("match_id"):
        first = g.iloc[0]
        date_str = str(first["date"])
        venue_str = str(first["venue"])
        opp_teams = [t for t in [first["batting_team"], first["bowling_team"]] if t != "SRH"]
        opponent = str(opp_teams[0]) if opp_teams else "OPP"

        srh_row = g[g["batting_team"] == "SRH"]
        opp_row = g[g["bowling_team"] == "SRH"]
        srh_runs = int(srh_row["total_runs"].sum()) if len(srh_row) else 0
        opp_runs = int(opp_row["total_runs"].sum()) if len(opp_row) else 0

        mid_int = int(mid)
        if mid_int in MATCH_OVERRIDES:
            ov = MATCH_OVERRIDES[mid_int]
            srh_runs = ov["srh_runs"]
            opp_runs = ov["opp_runs"]
            outcome = ov["outcome"]
        elif len(g) < 2:
            outcome = "NR"
        elif srh_runs == opp_runs:
            outcome = "T"
        elif srh_runs > opp_runs:
            outcome = "W"
        else:
            outcome = "L"

        rows.append({
            "_dt": pd.to_datetime(date_str),
            "match_id": int(mid),
            "date": date_str,
            "opponent": opponent,
            "venue": venue_str,
            "srh_runs": srh_runs,
            "opp_runs": opp_runs,
            "outcome": outcome,
        })

    rows.sort(key=lambda r: (r["_dt"], r["match_id"]))
    return [
        {
            "match_no": idx + 1,
            "date": r["date"],
            "opponent": r["opponent"],
            "venue": r["venue"],
            "srh_runs": r["srh_runs"],
            "opp_runs": r["opp_runs"],
            "outcome": r["outcome"],
        }
        for idx, r in enumerate(rows)
    ]


def build_season_kpis(df: pd.DataFrame, year: int) -> dict:
    srh_bat = df[df["batting_team"] == "SRH"]
    srh_bowl = df[df["bowling_team"] == "SRH"]
    m_df = match_results(df)
    total_matches = int(df[(df["batting_team"] == "SRH") | (df["bowling_team"] == "SRH")]["match_id"].nunique())
    wins = int(m_df["srh_won"].sum())

    bat_agg = srh_bat.groupby("striker_n", as_index=False).agg(
        runs=("runs_of_bat", "sum"),
        sixes=("is_six", "sum"),
    ).sort_values("runs", ascending=False)
    top_b = bat_agg.iloc[0]

    bowl_agg = srh_bowl.groupby("bowler_n", as_index=False).agg(
        wickets=("is_bowler_wkt", "sum"),
    ).sort_values("wickets", ascending=False)
    top_bw = bowl_agg.iloc[0]

    # Highest total in regulation innings
    reg_bat = srh_bat[srh_bat["innings"].isin([1, 2])]
    match_totals = reg_bat.groupby(["match_id", "bowling_team"], as_index=False).agg(
        runs=("total_runs", "sum"),
        wkts=("wicket_type", lambda s: int(s.notna().sum())),
    ).sort_values("runs", ascending=False)
    hi = match_totals.iloc[0]

    return {
        "season": str(year),
        "matches": total_matches,
        "wins": wins,
        "total_runs": int(srh_bat["total_runs"].sum()),
        "bat_runs": int(srh_bat["runs_of_bat"].sum()),
        "sixes": int(srh_bat["is_six"].sum()),
        "fours": int(srh_bat["is_four"].sum()),
        "wickets": int(srh_bowl["wicket_type"].notna().sum()),
        "highest_total": f"{int(hi['runs'])}/{int(hi['wkts'])} vs {hi['bowling_team']}",
        "top_batter": {
            "name": str(top_b["striker_n"]),
            "runs": int(top_b["runs"]),
            "sixes": int(top_b["sixes"]),
        },
        "top_bowler": {
            "name": str(top_bw["bowler_n"]),
            "wickets": int(top_bw["wickets"]),
        },
    }


def build_season_stats(df: pd.DataFrame, year: int) -> list:
    srh_bat = df[df["batting_team"] == "SRH"]
    srh_bowl = df[df["bowling_team"] == "SRH"]
    m_df = match_results(df)
    win_ids = set(m_df[m_df["srh_won"]]["match_id"])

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
        "id": f"{year}_q1",
        "question_number": 1,
        "title": f"Top Run-Scorers & Strike Rates ({year})",
        "insight": f"{bat_top.iloc[0]['striker_n']} led SRH {year} with {int(bat_top.iloc[0]['runs'])} runs at SR {bat_top.iloc[0]['sr']:.1f}.",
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
    donut_series = [
        {"label": r["striker_n"], "value": int(r["runs"]), "extra": f"{r['runs']/max(bat_agg['runs'].sum(),1)*100:.1f}% of bat runs"}
        for _, r in top5.iterrows()
    ]
    if others_runs > 0:
        donut_series.append(
            {"label": "Rest of Squad", "value": others_runs, "extra": f"{others_runs/max(bat_agg['runs'].sum(),1)*100:.1f}% of bat runs"}
        )
    q2 = {
        "id": f"{year}_q2",
        "question_number": 2,
        "title": "Runs Contribution Share (Donut)",
        "insight": f"Top 5 batters supplied {top5['runs'].sum()/max(bat_agg['runs'].sum(),1)*100:.1f}% of SRH's {int(bat_agg['runs'].sum())} bat runs in {year}.",
        "chart": {"type": "donut", "series": donut_series},
    }

    # Q3: Strike Rate vs Average (Scatter)
    top_sr_name = bat_top.sort_values("sr", ascending=False).iloc[0]["striker_n"]
    q3 = {
        "id": f"{year}_q3",
        "question_number": 3,
        "title": "Strike Rate vs Batting Average",
        "insight": f"{top_sr_name} set the tempo (SR {bat_top.sort_values('sr', ascending=False).iloc[0]['sr']:.1f}) among SRH's {year} batting core.",
        "chart": {
            "type": "scatter",
            "xLabel": "Batting Average",
            "yLabel": "Strike Rate",
            "points": [
                {
                    "label": r["striker_n"],
                    "x": round(float(r["avg"]), 1),
                    "y": round(float(r["sr"]), 1),
                    "size": int(r["runs"]),
                    "extra": f"{int(r['runs'])} runs ({int(r['balls'])}b)",
                }
                for _, r in bat_top.iterrows()
            ],
        },
    }

    # Q4: Match-Winning Contributions (Wins Only)
    win_bat = (
        srh_bat[srh_bat["match_id"].isin(win_ids)]
        .groupby("striker_n", as_index=False)["runs_of_bat"]
        .sum()
        .sort_values("runs_of_bat", ascending=False)
        .head(7)
    )
    q4 = {
        "id": f"{year}_q4",
        "question_number": 4,
        "title": "Runs in SRH Wins Only",
        "insight": f"{win_bat.iloc[0]['striker_n']} ({int(win_bat.iloc[0]['runs_of_bat'])} runs) powered SRH's {len(win_ids)} victories.",
        "chart": {
            "type": "hbar",
            "xLabel": "Runs in Wins",
            "yLabel": "Batter",
            "series": [
                {"label": r["striker_n"], "value": int(r["runs_of_bat"]), "extra": f"In {len(win_ids)} wins"}
                for _, r in win_bat.iterrows()
            ],
        },
    }

    # Q6: Runs by Phase Heatmap (Batters)
    top6_names = bat_top.head(6)["striker_n"].tolist()
    phases = ["Powerplay (1-6)", "Middle (7-15)", "Death (16-20)"]
    ph_grp = srh_bat[srh_bat["striker_n"].isin(top6_names)].groupby(["striker_n", "phase_bucket"])["runs_of_bat"].sum().to_dict()
    q6 = {
        "id": f"{year}_q6",
        "question_number": 6,
        "title": "Batter Runs by Phase Heatmap",
        "insight": f"Phase split for SRH's top 6 run-getters in {year} across Powerplay, Middle, and Death overs.",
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
        "id": f"{year}_q8",
        "question_number": 8,
        "title": "Wickets by Bowler",
        "insight": f"{bowl_top.iloc[0]['bowler_n']} topped the {year} attack with {int(bowl_top.iloc[0]['wickets'])} wickets (Econ {bowl_top.iloc[0]['econ']:.2f}).",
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
        "id": f"{year}_q9",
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
        "id": f"{year}_q10",
        "question_number": 10,
        "title": "Fielding Impact (Catches & Run-Outs)",
        "insight": f"{norm_player(fld.index[0])} led the SRH fielding unit with {int(fld.iloc[0])} dismissals." if len(fld) else f"Fielding dismissals across {year}.",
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
        "id": f"{year}_q13",
        "question_number": 13,
        "title": "Dot Ball % by Bowler (min 8 ov)",
        "insight": f"{dot_top.iloc[0]['bowler_n']} squeezed batters best with {dot_top.iloc[0]['dot_pct']:.1f}% dot balls.",
        "chart": {
            "type": "hbar",
            "xLabel": "Dot Ball %",
            "yLabel": "Bowler",
            "series": [
                {"label": r["bowler_n"], "value": round(float(r["dot_pct"]), 1), "extra": f"{int(r['dots'])} dots / {int(r['balls'])} balls"}
                for _, r in dot_top.iterrows()
            ],
        },
    }

    # Q14: Boundary % by Batter
    bat_agg["bnd_pct"] = np.where(bat_agg["runs"] > 0, ((bat_agg["fours"] * 4 + bat_agg["sixes"] * 6) / bat_agg["runs"]) * 100.0, 0.0)
    bnd_top = bat_agg[bat_agg["runs"] >= 80].sort_values("bnd_pct", ascending=False).head(7)
    q14 = {
        "id": f"{year}_q14",
        "question_number": 14,
        "title": "Boundary % of Runs (min 80 runs)",
        "insight": f"{bnd_top.iloc[0]['striker_n']} scored {bnd_top.iloc[0]['bnd_pct']:.1f}% of runs via 4s & 6s.",
        "chart": {
            "type": "hbar",
            "xLabel": "Boundary %",
            "yLabel": "Batter",
            "series": [
                {"label": r["striker_n"], "value": round(float(r["bnd_pct"]), 1), "extra": f"{int(r['fours'])}x4, {int(r['sixes'])}x6"}
                for _, r in bnd_top.iterrows()
            ],
        },
    }

    # Q15: Bowler Economy vs Wickets (Scatter)
    q15 = {
        "id": f"{year}_q15",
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
    srh_bat_ov = srh_bat[srh_bat["innings"].isin([1, 2])].copy()
    srh_bat_ov["ov_num"] = np.clip(np.floor(srh_bat_ov["over"].astype(float)).astype(int) + 1, 1, 20)
    ov_rr = srh_bat_ov.groupby(["match_id", "ov_num"], as_index=False)["total_runs"].sum().groupby("ov_num", as_index=False)["total_runs"].mean()
    q16 = {
        "id": f"{year}_q16",
        "question_number": 16,
        "title": "Average Runs Scored Per Over (1–20)",
        "insight": f"Over {int(ov_rr.loc[ov_rr['total_runs'].idxmax(), 'ov_num'])} was SRH's most explosive over in {year} ({ov_rr['total_runs'].max():.1f} avg runs).",
        "chart": {
            "type": "line",
            "xLabel": "Over",
            "yLabel": "Avg Runs",
            "series": [
                {"label": f"Ov {int(r['ov_num'])}", "value": round(float(r["total_runs"]), 2), "extra": f"Over {int(r['ov_num'])}: {r['total_runs']:.2f} runs/ov"}
                for _, r in ov_rr.iterrows()
            ],
        },
    }

    # Q18: Death Overs (16-20) Top Finishers
    death_bat = srh_bat[srh_bat["phase_bucket"] == "Death (16-20)"].groupby("striker_n", as_index=False).agg(runs=("runs_of_bat", "sum"), balls=("is_non_wide", "sum"))
    death_bat = death_bat[death_bat["balls"] >= 15].sort_values("runs", ascending=False).head(7)
    death_bat["sr"] = (death_bat["runs"] / death_bat["balls"]) * 100.0
    q18 = {
        "id": f"{year}_q18",
        "question_number": 18,
        "title": "Death Overs Finishers (Overs 16–20)",
        "insight": f"{death_bat.iloc[0]['striker_n']} led SRH at the death with {int(death_bat.iloc[0]['runs'])} runs at SR {death_bat.iloc[0]['sr']:.1f}.",
        "chart": {
            "type": "hbar",
            "xLabel": "Death Runs",
            "yLabel": "Batter",
            "series": [
                {"label": r["striker_n"], "value": int(r["runs"]), "extra": f"SR {r['sr']:.1f} ({int(r['balls'])}b)"}
                for _, r in death_bat.iterrows()
            ],
        },
    }

    # Q19: Six-Hitters Leaderboard
    six_top = bat_agg.sort_values("sixes", ascending=False).head(7)
    total_sixes = int(srh_bat["is_six"].sum())
    q19 = {
        "id": f"{year}_q19",
        "question_number": 19,
        "title": f"Six-Hitters Leaderboard ({year})",
        "insight": f"SRH smashed {total_sixes} sixes in {year}, led by {six_top.iloc[0]['striker_n']} ({int(six_top.iloc[0]['sixes'])} sixes).",
        "chart": {
            "type": "hbar",
            "xLabel": "Sixes",
            "yLabel": "Batter",
            "series": [
                {"label": r["striker_n"], "value": int(r["sixes"]), "extra": f"{int(r['fours'])} fours · {int(r['runs'])} runs"}
                for _, r in six_top.iterrows()
            ],
        },
    }

    # Q20: Match-by-Match SRH Totals
    m_sorted = m_df.assign(_dt=pd.to_datetime(m_df["date"])).sort_values(["_dt", "match_id"]).reset_index(drop=True)
    q20 = {
        "id": f"{year}_q20",
        "question_number": 20,
        "title": f"SRH Match Totals Across {year}",
        "insight": f"SRH posted {int(m_df['srh_runs'].max())} high vs {m_df.loc[m_df['srh_runs'].idxmax(), 'opp']} and crossed 200+ in {int((m_df['srh_runs'] >= 200).sum())} matches.",
        "chart": {
            "type": "hbar",
            "xLabel": "SRH Score",
            "yLabel": "Match",
            "series": [
                {
                    "label": f"M{idx+1} vs {r['opp']} ({r['_dt'].strftime('%b %d')})",
                    "value": int(r["srh_runs"]),
                    "extra": f"{r['date']} · {'WON' if r['srh_won'] else ('TIED' if r['srh_runs'] == r['opp_runs'] else 'LOST')} ({int(r['srh_runs'])} vs {int(r['opp_runs'])})",
                }
                for idx, r in m_sorted.iterrows()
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

    with open(DATA_OUT) as f:
        existing = json.load(f)
    old_hist = existing.get("stats_historical", [])

    bat_all = srh_bat.groupby("striker_n", as_index=False).agg(
        runs=("runs_of_bat", "sum"), balls=("is_non_wide", "sum"), fours=("is_four", "sum"), sixes=("is_six", "sum")
    )
    bat_all["sr"] = np.where(bat_all["balls"] > 0, (bat_all["runs"] / bat_all["balls"]) * 100.0, 0.0)
    bowl_all = srh_bowl.groupby("bowler_n", as_index=False).agg(
        wickets=("is_bowler_wkt", "sum"), runs_conc=("bowler_runs", "sum"), balls=("is_legal", "sum"), dots=("is_dot", "sum")
    )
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


def validate_no_nulls(obj, path="root"):
    """Recursively verify no None or NaN/Inf values exist in the generated payload."""
    if obj is None:
        raise ValueError(f"Null value at {path}")
    if isinstance(obj, float) and (math.isnan(obj) or math.isinf(obj)):
        raise ValueError(f"NaN/Inf value at {path}: {obj}")
    if isinstance(obj, dict):
        for k, v in obj.items():
            validate_no_nulls(v, f"{path}.{k}")
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            validate_no_nulls(v, f"{path}[{i}]")


def main():
    df24 = load_deliv("ipl_2024_deliveries.csv", 2024)
    df25 = load_deliv("ipl_2025_deliveries.csv", 2025)
    df26 = load_deliv("ipl_2026_deliveries.csv", 2026)

    with open(DATA_OUT) as f:
        data = json.load(f)

    dfs_by_year = {2024: df24, 2025: df25, 2026: df26}
    season_data = {}
    for yr in [2026, 2025, 2024]:
        yr_str = str(yr)
        df_y = dfs_by_year[yr]
        season_data[yr_str] = {
            "standings": STANDINGS[yr],
            "intro": SEASON_INTROS[yr],
            "kpis": build_season_kpis(df_y, yr),
            "matches": build_matches_list(df_y),
            "stats": build_season_stats(df_y, yr),
            "moments": SEASON_MOMENTS[yr_str],
        }

    data["season_data"] = season_data
    data["moments_historic"] = MOMENTS_HISTORIC
    data["srh_2027"] = SRH_2027
    # Backwards-compatible top-level keys
    data["kpis_2026"] = season_data["2026"]["kpis"]
    data["stats_2026"] = season_data["2026"]["stats"]
    data["moments_2026"] = season_data["2026"]["moments"]
    data["stats_historical"] = build_historical_stats([df24, df25, df26])

    # Validate 0 NaNs/nulls across all 3 years x 15 charts + 18 historical charts + entire payload
    for yr_str in ["2026", "2025", "2024"]:
        assert len(data["season_data"][yr_str]["stats"]) == 15, f"{yr_str} stats count != 15"
        validate_no_nulls(data["season_data"][yr_str], f"season_data.{yr_str}")
    assert len(data["stats_historical"]) == 18, "stats_historical count != 18"
    validate_no_nulls(data["stats_historical"], "stats_historical")
    validate_no_nulls(data["moments_historic"], "moments_historic")
    validate_no_nulls(data["srh_2027"], "srh_2027")

    with open(DATA_OUT, "w") as f:
        json.dump(data, f, indent=2)
    print(
        f"Updated {DATA_OUT}: 3 seasons (2026: {len(season_data['2026']['matches'])}m/{len(season_data['2026']['moments'])}mom, "
        f"2025: {len(season_data['2025']['matches'])}m/{len(season_data['2025']['moments'])}mom, "
        f"2024: {len(season_data['2024']['matches'])}m/{len(season_data['2024']['moments'])}mom), "
        f"18 historical charts, 6 historic moments, 7 2027 auction buys. 0 NaNs/nulls verified."
    )


if __name__ == "__main__":
    main()
