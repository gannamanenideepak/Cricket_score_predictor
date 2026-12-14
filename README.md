

# Crease Master // Cricket Score Predictor 🏏

[![Streamlit App](https://static.streamlit.io/badges/streamlit_badge_black_white.svg)](https://share.streamlit.io/)
[![Python 3.9+](https://img.shields.io/badge/Python-3.9+-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![Scikit-Learn](https://img.shields.io/badge/scikit--learn-F7931E?logo=scikit-learn&logoColor=white)](https://scikit-learn.org/)
[![Plotly](https://img.shields.io/badge/Plotly-3F4F75?logo=plotly&logoColor=white)](https://plotly.com/)

An AI-powered cricket match forecaster and live scoreboard web application built with **Streamlit** and **Scikit-Learn Random Forest Regressor**. Trained on over **115,000+ real delivery points** across IPL, T20 International, and ODI matches.

---

## 🎥 Live 3D Voxel Stadium Demo

![3D Uppal Stadium Demo](assets/stadium-demo.gif)

---

## 🌟 Key Features & Cricket References

- 🏟️ **Broadcast LED Scoreboard**: Live match tracker displaying Current Run Rate (CRR), wickets remaining, overs bowled, and striker vs non-striker scores.
- ⚡ **Cricket Match Phases**: Dynamic situational analysis for:
  - **Powerplay** (Mandatory field restrictions & boundary maximization)
  - **Middle Overs** (Spin choke, strike rotation & partnership building)
  - **Death / Slog Overs** (Yorkers vs maximums in the final assault)
- 🎙️ **Iconic On-Air Commentary**: Dynamic match commentary in the legendary voices of **Ravi Shastri**, **Harsha Bhogle**, **Danny Morrison**, **Ian Bishop**, and **Tony Greig**.
- 📈 **Interactive Innings Trajectory**: Interactive Plotly graph comparing the actual match pace, ML projected finish curve with death-overs surge, and format par score benchmark.
- ⚡ **Quick Match Presets**: One-click instant setups for classic match scenarios:
  - *Powerplay Carnage (CSK 72/0 in 5.4 ov)*
  - *Steady Anchor (RCB 114/2 in 12.3 ov)*
  - *Death Overs Blitz (MI 158/3 in 16.2 ov)*
  - *Top-Order Collapse (DC 38/4 in 6.4 ov)*
  - *World Cup Final Build-up (IND 140/2 in 26.0 ov)*
- 🏏 **Multi-Format Support**:
  - **IPL (Indian Premier League)** (20 Overs)
  - **T20 International (T20I)** (20 Overs)
  - **ODI (One Day International)** (50 Overs)

---

## 📊 Model Performance

| Format | Dataset Size | R² Score | ±10 Runs Accuracy | ±20 Runs Accuracy | Mean Absolute Error |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **IPL** | 76,014 deliveries | **66.29%** | **60.38%** | **82.50%** | ~11.4 runs |
| **T20I** | 19,967 deliveries | **76.69%** | **67.59%** | **84.88%** | ~10.3 runs |
| **ODI** | 22,656 deliveries | **88.87%** | **73.99%** | **85.79%** | ~9.8 runs |

### Features Used in Prediction:
1. `runs` — Current runs scored
2. `wickets` — Current wickets fallen (0 to 10)
3. `overs` — Overs completed (e.g. 14.3)
4. `striker` — Individual runs by batsman on strike
5. `non-striker` — Individual runs by partner

---

## 🚀 How to Run Locally

```bash
# 1. Clone repository
git clone https://github.com/gannamaneni/Cricket_score_predictor.git
cd Cricket_score_predictor

# 2. Install dependencies
pip install -r requirements.txt

# 3. Launch Streamlit Web UI
streamlit run app.py
```
Open `http://localhost:8501` in your browser!

---

## 🌐 Deployment Instructions

Detailed step-by-step instructions for all cloud platforms are available in [**`DEPLOYMENT.md`**](DEPLOYMENT.md).

### 1. Streamlit Community Cloud (1-Click & Free):
1. Push your repository to GitHub.
2. Sign in to [share.streamlit.io](https://share.streamlit.io).
3. Select your repository `gannamanenideepak/Cricket_score_predictor`.
4. Set Main file path to `app.py`.
5. Click **Deploy**!

### 2. Docker:
```bash
docker build -t cricket-score-predictor .
docker run -p 8501:8501 cricket-score-predictor
```
Or simply run:
```bash
docker compose up -d
```

### 3. Render / Railway:
Pre-configured with `Procfile`:
```
web: streamlit run app.py --server.port=$PORT --server.address=0.0.0.0
```

---

## 📁 Repository Structure

```
├── app.py                      # Streamlit UI & Interactive Visuals
├── model_engine.py             # Prediction Engine, Phase Classifier & Analytics
├── cricket_predictor.py        # CLI Execution Script
├── requirements.txt            # Python Dependencies
├── DEPLOYMENT.md               # Cloud Deployment Guide
├── Dockerfile                  # Container build instructions
├── docker-compose.yml          # Container orchestration
├── Procfile                    # Cloud process definition
├── .streamlit/
│   └── config.toml             # Custom Cricket Stadium Dark Theme
├── models/                     # Serialized pre-trained models
│   ├── ipl_model.joblib
│   ├── t20_model.joblib
│   └── odi_model.joblib
├── ipl.csv                     # IPL Dataset (76,014 records)
├── t20.csv                     # T20I Dataset (19,967 records)
└── odi.csv                     # ODI Dataset (22,656 records)
```

---

## 🏏 Developed with Passion
Built for cricket fans, fantasy analysts, and data science enthusiasts!
