# Crease Master 3D — Uppal Stadium & T20 Score Predictor

An interactive 3D voxel cricket stadium (**Rajiv Gandhi International Stadium, Uppal**) paired with a **Sequence LSTM** first-innings score prediction engine and cricket mini-games.

**Live App:** [srh-uppal.vercel.app](https://srh-uppal.vercel.app/) *(Best experienced on desktop Chrome, Safari, or Edge)*

![Uppal 3D Stadium Demo](assets/stadium-demo.gif)

---

## Visual Tour

### 1. 3D Match Simulator & Live Scoreboard
Play batting shots and bowling deliveries in real time, or project the final 1st-innings total onto the 3D stadium scoreboard using **Sequence LSTM**, **Random Forest**, or **Linear Regression**.

| 3D Match Simulator | Score Projection on 3D Scoreboard |
| :---: | :---: |
| ![3D Match Simulator](assets/screenshots/01-simulator.jpg) | ![Predict Final Score](assets/screenshots/02-predictor.jpg) |

---

### 2. Mini-Games & Global Top 10 Leaderboards
- **Guess the Score · Beat the LSTM:** Predict the final 1st-innings total from real unseen IPL match snapshots and compete against the Sequence LSTM & global players.
- **Act Like Umpire (LBW & Run-Out):** Judge 6 real-speed deliveries (3 LBW + 3 Run-Out) with MCC Law 36 / 30 replays, ball-tracking paths, and bail-removal freeze frames.
- **Super Over:** 6-ball chase challenge with live 3D fielding, crowd audio, and player archetypes.

| Guess the Score vs LSTM | Umpire: LBW Ball Tracking | Umpire: Run-Out Freeze |
| :---: | :---: | :---: |
| ![Guess the Score](assets/screenshots/03-guess-game.jpg) | ![LBW Replay](assets/screenshots/04-umpire-lbw.jpg) | ![Run-Out Replay](assets/screenshots/05-umpire-runout.jpg) |

---

### 3. SRH Dugout Vault & Orange Army Fan Stand
Explore the 2027 squad, 2024–2026 season analytics in an interactive chart carousel, and vote for iconic Orange Army moments across eras.

| SRH Dugout Vault (2024–2027) | Orange Army Fan Stand Voting |
| :---: | :---: |
| ![SRH Dugout Vault](assets/screenshots/06-srh-vault.jpg) | ![Orange Army Fan Stand](assets/screenshots/07-fan-stand.jpg) |

---

## ML Model Comparison (Unseen Match Split — 14,445 Test Rows)

Trained on **781 IPL + T20I matches** (`95,981` ball-by-ball deliveries) with strict **match-level `GroupShuffleSplit`** (624 train / 157 unseen test matches, `overs >= 5.0`) and **zero-leakage** stadium over-by-over run rates.

![3-Model Comparison](assets/screenshots/08-model-comparison.png)

| Model | R² (%) | RMSE (Runs) | MAE (Runs) | ±10 Runs | ±20 Runs |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Sequence LSTM (20-ball + Stadium RR)** | **66.78%** | **15.48** | **11.76** | 53.13% | **82.31%** |
| Random Forest (5 base features) | 66.12% | 15.63 | **11.64** | **53.90%** | 82.08% |
| Linear Regression (5 base features) | 65.70% | 15.73 | 12.07 | 51.77% | 81.50% |

---

## Tech Stack & Project Structure

- **Frontend:** React, TypeScript, Three.js, Vite (`web/`) — deployed on **Vercel**
- **Backend & ML Inference:** FastAPI, pure-NumPy Sequence LSTM, scikit-learn, SQLite (`api/`) — deployed on **Railway**
- **Training Pipeline:** PyTorch + scikit-learn (`train_lstm.py`, `models/`)

```text
├── api/                 # FastAPI backend, pure-NumPy LSTM inference, SQLite DB
├── web/                 # React + TypeScript + Three.js 3D Uppal Stadium UI
├── models/              # Exported LSTM weights (.npz), RF/LR (.joblib), venue stats
├── scripts/             # Umpire LBW & Run-Out scenario generators
├── tests/               # Rule engine & API verification tests
├── assets/              # Demo GIF & feature screenshots
├── train_lstm.py        # Match-split feature engineering & Residual LSTM training
├── Dockerfile.api       # Backend container for Railway
└── railway.toml         # Railway deployment config
```

---

## Local Development

```bash
# 1. Backend (FastAPI)
pip install -r requirements.txt
uvicorn api.main:app --reload --port 8000

# 2. Frontend (Three.js + React)
cd web
npm install
npm run dev
```

To retrain the Sequence LSTM and baseline models:
```bash
python train_lstm.py
```
