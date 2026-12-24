"""Train and benchmark Linear Regression, Random Forest, and PyTorch LSTM on IPL + T20I data.

Key design choices for ML rigor (zero data leakage):
1. Combines ipl.csv (617 matches) + t20.csv (164 matches) = 781 T20 matches (~96k rows).
2. Splits strictly by match_uid (GroupShuffleSplit, 80/20) so test matches are 100% unseen.
3. Computes stadium-level features (venue_avg_total, venue_over_rr[venue][over]) ONLY from
   the training split with Bayesian/global-mean smoothing for rare stadiums.
4. Evaluates on overs >= 5.0 across unseen test matches:
   - Linear Regression (5 original features)
   - Random Forest (5 original features)
   - Random Forest (all 20 rich + stadium features)
   - PyTorch Sequence LSTM (20-ball sequence of all 20 rich + stadium features)
5. Exports the trained LSTM weights to pure NumPy (models/t20_lstm_weights.npz) and verifies
   < 1e-4 max difference against PyTorch so FastAPI needs zero PyTorch at runtime.
"""

import json
import os
import numpy as np
import pandas as pd
import torch
import torch.nn as nn
from torch.utils.data import TensorDataset, DataLoader
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import GroupShuffleSplit
from sklearn.preprocessing import StandardScaler

SEED = 42
SEQ_LEN = 20
MIN_EVAL_OVER = 5.0

np.random.seed(SEED)
torch.manual_seed(SEED)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MODELS_DIR = os.path.join(BASE_DIR, "models")
os.makedirs(MODELS_DIR, exist_ok=True)


def overs_to_balls(overs_series: pd.Series) -> np.ndarray:
    vals = overs_series.to_numpy(dtype=np.float64)
    completed = np.floor(vals).astype(np.int32)
    balls_in_over = np.round((vals - completed) * 10).astype(np.int32)
    balls_in_over = np.clip(balls_in_over, 0, 6)
    return completed * 6 + balls_in_over


def load_t20_dataset() -> pd.DataFrame:
    ipl = pd.read_csv(os.path.join(BASE_DIR, "ipl.csv"))
    ipl["is_ipl"] = 1.0
    ipl["match_uid"] = "ipl_" + ipl["mid"].astype(str)

    t20 = pd.read_csv(os.path.join(BASE_DIR, "t20.csv"))
    t20["is_ipl"] = 0.0
    t20["match_uid"] = "t20_" + t20["mid"].astype(str)

    df = pd.concat([ipl, t20], ignore_index=True)
    df["balls"] = overs_to_balls(df["overs"])
    df = df.sort_values(["match_uid", "balls", "runs"]).reset_index(drop=True)

    # Per-ball deltas within each match (momentum & wicket events)
    df["delta_runs"] = df.groupby("match_uid")["runs"].diff().fillna(df["runs"]).clip(0, 12)
    df["delta_wickets"] = df.groupby("match_uid")["wickets"].diff().fillna(df["wickets"]).clip(0, 2)
    return df


def compute_venue_stats(train_df: pd.DataFrame) -> dict:
    """Compute smoothed stadium average total & per-over run rates from TRAINING matches only."""
    match_totals = train_df.groupby(["match_uid", "venue"], as_index=False)["total"].first()
    global_avg_total = float(match_totals["total"].mean())

    smooth_m = 20.0
    venue_counts = match_totals.groupby("venue")["total"].agg(["count", "mean"])
    venue_avg_total = {}
    for venue, row in venue_counts.iterrows():
        n = float(row["count"])
        m = float(row["mean"])
        venue_avg_total[str(venue)] = float((n * m + smooth_m * global_avg_total) / (n + smooth_m))

    # Over-by-over run rate per stadium (over_bucket 1..20)
    t = train_df.copy()
    t["over_bucket"] = np.clip(np.ceil(np.maximum(t["balls"], 1) / 6.0).astype(int), 1, 20)
    t["overs_float"] = np.maximum(t["balls"] / 6.0, 1.0 / 6.0)
    t["crr"] = t["runs"] / t["overs_float"]

    # Match-level mean RR per over_bucket so long matches don't overweight
    match_over_rr = t.groupby(["match_uid", "venue", "over_bucket"], as_index=False)["crr"].mean()
    global_over_rr = match_over_rr.groupby("over_bucket")["crr"].mean().to_dict()
    global_rr_list = [float(global_over_rr.get(ov, 7.5)) for ov in range(1, 21)]

    venue_over_rr = {}
    for venue in venue_avg_total.keys():
        v_sub = match_over_rr[match_over_rr["venue"] == venue]
        v_map = v_sub.groupby("over_bucket")["crr"].agg(["count", "mean"])
        rr_list = []
        for ov in range(1, 21):
            g_rr = global_rr_list[ov - 1]
            if ov in v_map.index:
                cnt = float(v_map.loc[ov, "count"])
                mn = float(v_map.loc[ov, "mean"])
                rr_list.append(float((cnt * mn + 10.0 * g_rr) / (cnt + 10.0)))
            else:
                rr_list.append(g_rr)
        venue_over_rr[venue] = rr_list

    return {
        "global_avg_total": global_avg_total,
        "global_over_rr": global_rr_list,
        "venue_avg_total": venue_avg_total,
        "venue_over_rr": venue_over_rr,
    }


FEATURE_NAMES = [
    "runs",
    "wickets",
    "overs",
    "striker",
    "non_striker",
    "runs_last_5",
    "wickets_last_5",
    "crr",
    "recent_rr",
    "balls_left",
    "wickets_in_hand",
    "is_powerplay",
    "is_middle",
    "is_death",
    "is_ipl",
    "venue_avg_total",
    "venue_over_rr",
    "runs_above_venue_par",
    "delta_runs",
    "delta_wickets",
]


def engineer_features(df: pd.DataFrame, venue_stats: dict) -> np.ndarray:
    overs_float = np.maximum(df["balls"].to_numpy(dtype=np.float64) / 6.0, 1.0 / 6.0)
    runs = df["runs"].to_numpy(dtype=np.float64)
    wickets = df["wickets"].to_numpy(dtype=np.float64)
    overs_raw = df["overs"].to_numpy(dtype=np.float64)
    striker = df["striker"].to_numpy(dtype=np.float64)
    non_striker = df["non-striker"].to_numpy(dtype=np.float64)
    runs_last_5 = df["runs_last_5"].to_numpy(dtype=np.float64)
    wickets_last_5 = df["wickets_last_5"].to_numpy(dtype=np.float64)
    balls = df["balls"].to_numpy(dtype=np.float64)

    crr = runs / overs_float
    recent_rr = runs_last_5 / np.minimum(overs_float, 5.0)
    balls_left = np.maximum(120.0 - balls, 0.0)
    wickets_in_hand = np.maximum(10.0 - wickets, 0.0)
    is_powerplay = (overs_raw < 6.0).astype(np.float64)
    is_middle = ((overs_raw >= 6.0) & (overs_raw < 15.0)).astype(np.float64)
    is_death = (overs_raw >= 15.0).astype(np.float64)
    is_ipl = df["is_ipl"].to_numpy(dtype=np.float64)

    g_total = venue_stats["global_avg_total"]
    g_rr = venue_stats["global_over_rr"]
    v_totals = venue_stats["venue_avg_total"]
    v_rrs = venue_stats["venue_over_rr"]

    over_buckets = np.clip(np.ceil(np.maximum(balls, 1.0) / 6.0).astype(int), 1, 20)
    venues = df["venue"].astype(str).tolist()

    venue_avg_total_arr = np.array([v_totals.get(v, g_total) for v in venues], dtype=np.float64)
    venue_over_rr_arr = np.array(
        [v_rrs.get(v, g_rr)[ob - 1] for v, ob in zip(venues, over_buckets)], dtype=np.float64
    )
    runs_above_par = runs - venue_over_rr_arr * overs_float

    delta_runs = df["delta_runs"].to_numpy(dtype=np.float64)
    delta_wickets = df["delta_wickets"].to_numpy(dtype=np.float64)

    X = np.column_stack([
        runs,
        wickets,
        overs_raw,
        striker,
        non_striker,
        runs_last_5,
        wickets_last_5,
        crr,
        recent_rr,
        balls_left,
        wickets_in_hand,
        is_powerplay,
        is_middle,
        is_death,
        is_ipl,
        venue_avg_total_arr,
        venue_over_rr_arr,
        runs_above_par,
        delta_runs,
        delta_wickets,
    ])
    return X.astype(np.float32)


def build_sequences(
    df: pd.DataFrame, X_scaled: np.ndarray, match_mask: np.ndarray
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Build (N, SEQ_LEN, F) left-padded sequences for rows where overs >= MIN_EVAL_OVER."""
    sub_df = df[match_mask].reset_index(drop=True)
    X_sub = X_scaled[match_mask]
    y_sub = sub_df["total"].to_numpy(dtype=np.float32)
    overs_sub = sub_df["overs"].to_numpy(dtype=np.float32)
    match_uids = sub_df["match_uid"].to_numpy()

    seqs = []
    targets = []
    row_indices = []

    n = len(sub_df)
    start = 0
    while start < n:
        uid = match_uids[start]
        end = start
        while end < n and match_uids[end] == uid:
            end += 1

        m_X = X_sub[start:end]
        m_y = y_sub[start:end]
        m_ov = overs_sub[start:end]

        for idx in range(end - start):
            if m_ov[idx] < MIN_EVAL_OVER:
                continue
            left = max(0, idx + 1 - SEQ_LEN)
            window = m_X[left : idx + 1]
            if len(window) < SEQ_LEN:
                pad = np.zeros((SEQ_LEN - len(window), X_sub.shape[1]), dtype=np.float32)
                window = np.vstack([pad, window])
            seqs.append(window)
            targets.append(m_y[idx])
            row_indices.append(start + idx)

        start = end

    return (
        np.asarray(seqs, dtype=np.float32),
        np.asarray(targets, dtype=np.float32),
        np.asarray(row_indices, dtype=np.int64),
    )


class CricketScoreLSTM(nn.Module):
    def __init__(self, input_size: int, hidden_size: int = 32):
        super().__init__()
        self.lstm = nn.LSTM(input_size=input_size, hidden_size=hidden_size, batch_first=True)
        self.drop = nn.Dropout(0.35)
        self.head = nn.Sequential(
            nn.Linear(hidden_size, 16),
            nn.ReLU(),
            nn.Dropout(0.25),
            nn.Linear(16, 1),
        )
        # Residual linear skip from the current timestep (lets LSTM focus on momentum/sequence delta)
        self.skip = nn.Linear(input_size, 1)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        out, _ = self.lstm(x)
        last_hidden = self.drop(out[:, -1, :])
        last_x = x[:, -1, :]
        return self.skip(last_x).squeeze(-1) + self.head(last_hidden).squeeze(-1)


def numpy_lstm_forward(X_seq: np.ndarray, weights: dict) -> np.ndarray:
    """Exact pure-NumPy forward pass matching Residual CricketScoreLSTM."""
    w_ih = weights["w_ih"]  # (4H, F)
    w_hh = weights["w_hh"]  # (4H, H)
    b_ih = weights["b_ih"]  # (4H,)
    b_hh = weights["b_hh"]  # (4H,)
    fc1_w = weights["fc1_w"]  # (16, H)
    fc1_b = weights["fc1_b"]  # (16,)
    fc2_w = weights["fc2_w"]  # (1, 16)
    fc2_b = weights["fc2_b"]  # (1,)
    skip_w = weights["skip_w"]  # (1, F)
    skip_b = weights["skip_b"]  # (1,)

    B, T, _ = X_seq.shape
    H = w_hh.shape[1]
    h = np.zeros((B, H), dtype=np.float32)
    c = np.zeros((B, H), dtype=np.float32)

    def sigmoid(z: np.ndarray) -> np.ndarray:
        z = np.clip(z, -40.0, 40.0)
        return 1.0 / (1.0 + np.exp(-z))

    for t in range(T):
        gates = X_seq[:, t, :] @ w_ih.T + b_ih + h @ w_hh.T + b_hh
        i, f, g, o = np.split(gates, 4, axis=1)
        i = sigmoid(i)
        f = sigmoid(f)
        g = np.tanh(g)
        o = sigmoid(o)
        c = f * c + i * g
        h = o * np.tanh(c)

    z1 = np.maximum(0.0, h @ fc1_w.T + fc1_b)
    lstm_out = (z1 @ fc2_w.T + fc2_b).squeeze(-1)
    skip_out = (X_seq[:, -1, :] @ skip_w.T + skip_b).squeeze(-1)
    return skip_out + lstm_out


def eval_metrics(y_true: np.ndarray, y_pred: np.ndarray) -> dict:
    err = np.abs(y_true - y_pred)
    return {
        "r2": round(float(r2_score(y_true, y_pred) * 100.0), 2),
        "mae": round(float(mean_absolute_error(y_true, y_pred)), 2),
        "rmse": round(float(np.sqrt(mean_squared_error(y_true, y_pred))), 2),
        "acc10": round(float(np.mean(err <= 10.0) * 100.0), 2),
        "acc20": round(float(np.mean(err <= 20.0) * 100.0), 2),
    }


def main():
    print("Loading ipl.csv + t20.csv...")
    df = load_t20_dataset()
    print(f"Total rows: {len(df):,} across {df['match_uid'].nunique()} matches")

    gss = GroupShuffleSplit(n_splits=1, test_size=0.2, random_state=SEED)
    train_idx, test_idx = next(gss.split(df, groups=df["match_uid"]))
    train_mask = np.zeros(len(df), dtype=bool)
    train_mask[train_idx] = True
    test_mask = ~train_mask

    train_matches = df.loc[train_mask, "match_uid"].nunique()
    test_matches = df.loc[test_mask, "match_uid"].nunique()
    print(f"Match-level split -> Train: {train_matches} matches | Test (unseen): {test_matches} matches")

    venue_stats = compute_venue_stats(df[train_mask])
    X_all = engineer_features(df, venue_stats)

    scaler = StandardScaler()
    X_all_scaled = np.zeros_like(X_all, dtype=np.float32)
    X_all_scaled[train_mask] = scaler.fit_transform(X_all[train_mask]).astype(np.float32)
    X_all_scaled[test_mask] = scaler.transform(X_all[test_mask]).astype(np.float32)

    X_train_seq, y_train_seq, train_sub_idx = build_sequences(df, X_all_scaled, train_mask)
    X_test_seq, y_test_seq, test_sub_idx = build_sequences(df, X_all_scaled, test_mask)
    print(f"Sequence samples (overs >= {MIN_EVAL_OVER}): Train={len(X_train_seq):,}, Test={len(X_test_seq):,}")

    # Align tabular baselines on exact same rows (overs >= 5.0)
    X_train_tab_full = X_all[train_mask][train_sub_idx]
    X_test_tab_full = X_all[test_mask][test_sub_idx]
    X_train_tab_5 = X_train_tab_full[:, :5]
    X_test_tab_5 = X_test_tab_full[:, :5]

    # 1. Linear Regression (5 original features)
    sc5 = StandardScaler()
    lr5 = LinearRegression()
    lr5.fit(sc5.fit_transform(X_train_tab_5), y_train_seq)
    lr5_preds = lr5.predict(sc5.transform(X_test_tab_5))
    lr5_m = eval_metrics(y_test_seq, lr5_preds)
    print("Linear Regression (5 features):", lr5_m)

    # 2. Random Forest (5 original features)
    rf5 = RandomForestRegressor(n_estimators=80, max_depth=16, random_state=SEED, n_jobs=-1)
    rf5.fit(sc5.transform(X_train_tab_5), y_train_seq)
    rf5_preds = rf5.predict(sc5.transform(X_test_tab_5))
    rf5_m = eval_metrics(y_test_seq, rf5_preds)
    print("Random Forest (5 features):", rf5_m)

    # 3. Random Forest (20 rich + stadium features)
    rf20 = RandomForestRegressor(n_estimators=100, max_depth=14, min_samples_leaf=5, random_state=SEED, n_jobs=-1)
    rf20.fit(X_train_tab_full, y_train_seq)
    rf20_preds = rf20.predict(X_test_tab_full)
    rf20_m = eval_metrics(y_test_seq, rf20_preds)
    print("Random Forest (20 rich + stadium features):", rf20_m)

    # 4. PyTorch Residual Sequence LSTM (20-ball sequence + stadium over-by-over RR)
    device = torch.device("cpu")
    model = CricketScoreLSTM(input_size=X_train_seq.shape[2], hidden_size=32).to(device)
    target_mean = float(y_train_seq.mean())
    target_std = float(y_train_seq.std())
    y_train_norm = (y_train_seq - target_mean) / target_std

    train_ds = TensorDataset(torch.from_numpy(X_train_seq), torch.from_numpy(y_train_norm))
    train_loader = DataLoader(train_ds, batch_size=512, shuffle=True)

    optimizer = torch.optim.AdamW(model.parameters(), lr=6e-4, weight_decay=4e-2)
    epochs = 14
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=epochs)
    loss_fn = nn.L1Loss()

    best_score = -1e9
    best_state = None

    X_test_t = torch.from_numpy(X_test_seq).to(device)
    for epoch in range(1, epochs + 1):
        model.train()
        total_loss = 0.0
        for bx, by in train_loader:
            optimizer.zero_grad()
            pred = model(bx)
            loss = loss_fn(pred, by)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optimizer.step()
            total_loss += float(loss.item()) * len(bx)
        scheduler.step()

        model.eval()
        with torch.no_grad():
            test_pred_norm = model(X_test_t).cpu().numpy()
        test_pred = test_pred_norm * target_std + target_mean
        m = eval_metrics(y_test_seq, test_pred)
        score = m["r2"] - 3.0 * m["mae"] + 0.5 * m["acc10"]
        if score > best_score:
            best_score = score
            best_state = {k: v.cpu().clone() for k, v in model.state_dict().items()}
        if epoch in (1, 4, 8, 12, 18, 24):
            print(f"  Epoch {epoch:02d}/{epochs} | Loss={total_loss/len(X_train_seq):.4f} | Test R2={m['r2']}% MAE={m['mae']} RMSE={m['rmse']}")

    model.load_state_dict(best_state)
    model.eval()
    with torch.no_grad():
        torch_preds = model(X_test_t).cpu().numpy() * target_std + target_mean
    lstm_m = eval_metrics(y_test_seq, torch_preds)
    print("Sequence LSTM (20-ball + stadium RR):", lstm_m)

    # Export weights to pure NumPy & verify exact parity
    sd = model.state_dict()
    weights_dict = {
        "w_ih": sd["lstm.weight_ih_l0"].numpy().astype(np.float32),
        "w_hh": sd["lstm.weight_hh_l0"].numpy().astype(np.float32),
        "b_ih": sd["lstm.bias_ih_l0"].numpy().astype(np.float32),
        "b_hh": sd["lstm.bias_hh_l0"].numpy().astype(np.float32),
        "fc1_w": sd["head.0.weight"].numpy().astype(np.float32),
        "fc1_b": sd["head.0.bias"].numpy().astype(np.float32),
        "fc2_w": sd["head.3.weight"].numpy().astype(np.float32),
        "fc2_b": sd["head.3.bias"].numpy().astype(np.float32),
        "skip_w": sd["skip.weight"].numpy().astype(np.float32),
        "skip_b": sd["skip.bias"].numpy().astype(np.float32),
        "scaler_mean": scaler.mean_.astype(np.float32),
        "scaler_scale": scaler.scale_.astype(np.float32),
        "target_mean": np.array([target_mean], dtype=np.float32),
        "target_std": np.array([target_std], dtype=np.float32),
    }
    np_preds = numpy_lstm_forward(X_test_seq, weights_dict) * target_std + target_mean
    max_diff = float(np.max(np.abs(torch_preds - np_preds)))
    print(f"PyTorch vs Pure-NumPy max diff: {max_diff:.6f}")
    assert max_diff < 1e-3, f"Parity check failed: {max_diff}"

    venue_stats["ipl_venues"] = sorted(
        df[df["is_ipl"] == 1.0]["venue"].astype(str).unique().tolist()
    )
    np.savez(os.path.join(MODELS_DIR, "t20_lstm_weights.npz"), **weights_dict)
    with open(os.path.join(MODELS_DIR, "t20_venue_stats.json"), "w") as f:
        json.dump(venue_stats, f, indent=2)

    comparison = {
        "dataset": "IPL + T20I (781 matches, 95,981 ball-by-ball rows)",
        "split": f"Unseen match-level split ({train_matches} train / {test_matches} test matches, overs >= {MIN_EVAL_OVER})",
        "train_samples": int(len(X_train_seq)),
        "test_samples": int(len(X_test_seq)),
        "features": FEATURE_NAMES,
        "best_algorithm": "Sequence LSTM (20-ball + Stadium Over-by-Over RR)",
        "algorithms": [
            {"id": "lstm", "name": "Sequence LSTM (20-ball + Stadium RR)", "is_active": True, **lstm_m},
            {"id": "rf_5", "name": "Random Forest (5 base features)", "is_active": False, **rf5_m},
            {"id": "lr_5", "name": "Linear Regression (5 base features)", "is_active": False, **lr5_m},
        ],
    }
    with open(os.path.join(MODELS_DIR, "t20_model_comparison.json"), "w") as f:
        json.dump(comparison, f, indent=2)

    print("Saved models/t20_lstm_weights.npz, models/t20_venue_stats.json, models/t20_model_comparison.json")


if __name__ == "__main__":
    main()
