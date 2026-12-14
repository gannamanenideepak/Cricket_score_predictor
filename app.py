import streamlit as st
import numpy as np
import pandas as pd
import plotly.graph_objects as go
from model_engine import (
    DATASETS,
    load_or_train_model,
    predict_match_score,
    get_match_phase,
    generate_cricket_commentary,
    build_trajectory_data
)

# Page configuration
st.set_page_config(
    page_title="Cricket Score Predictor | AI Match Forecaster",
    page_icon="🏏",
    layout="wide",
    initial_sidebar_state="expanded"
)

# Custom Styling (Dark Stadium Floodlight Atmosphere, Broadcast LED Scoreboard)
st.markdown("""
<style>
    @import url('https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;600;700&family=Outfit:wght@300;400;500;600;700&display=swap');

    html, body, [class*="css"] {
        font-family: 'Outfit', sans-serif;
    }

    .stApp {
        background: radial-gradient(circle at 50% 0%, #0d261e 0%, #06120e 70%, #030806 100%);
        color: #eaf2ed;
    }

    /* Stadium Banner */
    .stadium-header {
        background: linear-gradient(135deg, rgba(16, 42, 33, 0.9) 0%, rgba(8, 22, 17, 0.95) 100%);
        border: 1px solid rgba(0, 230, 118, 0.3);
        border-radius: 14px;
        padding: 16px 22px;
        margin-bottom: 18px;
        box-shadow: 0 8px 25px rgba(0, 0, 0, 0.45);
    }

    .live-badge {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        background: rgba(255, 77, 109, 0.15);
        border: 1px solid rgba(255, 77, 109, 0.45);
        color: #ff4d6d;
        padding: 3px 10px;
        border-radius: 20px;
        font-size: 0.75rem;
        font-weight: 700;
        letter-spacing: 1.2px;
        text-transform: uppercase;
    }

    .live-dot {
        width: 7px;
        height: 7px;
        background-color: #ff4d6d;
        border-radius: 50%;
        box-shadow: 0 0 8px #ff4d6d;
    }

    .stadium-title {
        font-family: 'Chakra Petch', sans-serif;
        font-size: 1.85rem;
        font-weight: 700;
        margin: 6px 0 2px 0;
        background: linear-gradient(90deg, #ffffff 0%, #00e676 60%, #a7f3d0 100%);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        letter-spacing: 0.5px;
    }

    .stadium-subtitle {
        color: #94a3b8;
        font-size: 0.88rem;
        margin: 0;
    }

    /* Broadcast Scoreboard */
    .scoreboard-box {
        background: linear-gradient(180deg, #0f231b 0%, #071510 100%);
        border: 1.5px solid #1e3d31;
        border-radius: 14px;
        padding: 16px 20px;
        margin-bottom: 14px;
        box-shadow: 0 8px 20px rgba(0,0,0,0.35);
        position: relative;
        overflow: hidden;
    }

    .scoreboard-box::after {
        content: '';
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        height: 3px;
        background: linear-gradient(90deg, #00e676, #00b0ff, #ffb703);
    }

    .score-main {
        font-family: 'Chakra Petch', sans-serif;
        font-size: 2.8rem;
        font-weight: 700;
        color: #ffffff;
        letter-spacing: 1.5px;
        line-height: 1;
        margin: 6px 0;
        text-shadow: 0 0 16px rgba(0, 230, 118, 0.25);
    }

    .score-overs {
        font-size: 1.15rem;
        color: #6ee7b7;
        font-weight: 600;
    }

    /* Prediction Card */
    .prediction-card {
        background: radial-gradient(circle at 100% 0%, rgba(0, 230, 118, 0.15) 0%, rgba(13, 30, 24, 0.95) 100%);
        border: 1.5px solid #00e676;
        border-radius: 14px;
        padding: 18px;
        margin-bottom: 14px;
        box-shadow: 0 8px 25px rgba(0, 230, 118, 0.15);
        text-align: center;
    }

    .pred-num {
        font-family: 'Chakra Petch', sans-serif;
        font-size: 3.5rem;
        font-weight: 700;
        color: #00e676;
        line-height: 1;
        margin: 6px 0;
        text-shadow: 0 0 22px rgba(0, 230, 118, 0.45);
    }

    .pred-range {
        display: inline-block;
        background: rgba(0, 230, 118, 0.15);
        border: 1px solid rgba(0, 230, 118, 0.4);
        padding: 4px 14px;
        border-radius: 20px;
        font-size: 0.85rem;
        font-weight: 600;
        color: #a7f3d0;
    }

    /* Commentary Box */
    .commentary-box {
        background: rgba(14, 28, 23, 0.9);
        border-left: 4px solid #ffb703;
        border-radius: 0 10px 10px 0;
        padding: 12px 16px;
        margin-top: 14px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.25);
    }

    .commentator-name {
        font-weight: 700;
        color: #ffb703;
        font-size: 0.8rem;
        text-transform: uppercase;
        letter-spacing: 1px;
        margin-bottom: 3px;
    }

    .commentary-quote {
        font-style: italic;
        color: #e2e8f0;
        font-size: 0.9rem;
        line-height: 1.45;
        margin: 0;
    }

    /* Metric Grid */
    .cricket-metric-card {
        background: rgba(15, 31, 25, 0.85);
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 10px;
        padding: 10px 12px;
        text-align: center;
    }

    .metric-label {
        font-size: 0.7rem;
        text-transform: uppercase;
        color: #94a3b8;
        letter-spacing: 1px;
        font-weight: 600;
    }

    .metric-value {
        font-family: 'Chakra Petch', sans-serif;
        font-size: 1.35rem;
        font-weight: 700;
        color: #ffffff;
        margin-top: 2px;
    }

    .phase-badge {
        display: inline-block;
        padding: 3px 10px;
        border-radius: 6px;
        font-size: 0.72rem;
        font-weight: 700;
        letter-spacing: 1px;
        text-transform: uppercase;
    }
</style>
""", unsafe_allow_html=True)

# Cache model loading for instant response
@st.cache_resource(show_spinner="Training / Loading Cricket Engine...")
def get_cached_model(format_key):
    return load_or_train_model(format_key)

# Header Section
st.markdown("""
<div class="stadium-header">
    <div style="display: flex; justify-content: space-between; align-items: center;">
        <span class="live-badge">
            <span class="live-dot"></span>
            Live Cricket AI Engine
        </span>
        <span style="font-size: 0.8rem; color: #a7f3d0; font-weight: 600;">
            Random Forest Regressor • Ball-by-Ball Trained
        </span>
    </div>
    <h1 class="stadium-title">CREASE MASTER // SCORE PREDICTOR 🏏</h1>
    <p class="stadium-subtitle">
        Predicting final innings totals from live match states with pitch analysis & situational cricket intelligence.
    </p>
</div>
""", unsafe_allow_html=True)

# Preset definitions per format
FORMAT_PRESETS = {
    'ipl': {
        'Custom Setup': None,
        '💥 Powerplay Carnage (CSK 72/0 in 5.4 ov)': {'runs': 72, 'wickets': 0, 'overs': 5.4, 'striker': 44, 'non_striker': 26},
        '👑 Steady Anchor (RCB 114/2 in 12.3 ov)': {'runs': 114, 'wickets': 2, 'overs': 12.3, 'striker': 58, 'non_striker': 42},
        '🔥 Death Overs Blitz (MI 158/3 in 16.2 ov)': {'runs': 158, 'wickets': 3, 'overs': 16.2, 'striker': 72, 'non_striker': 30},
        '🚨 Top-Order Collapse (DC 38/4 in 6.4 ov)': {'runs': 38, 'wickets': 4, 'overs': 6.4, 'striker': 14, 'non_striker': 8},
        '🌪️ Final 2 Overs Slog (KKR 175/5 in 18.0 ov)': {'runs': 175, 'wickets': 5, 'overs': 18.0, 'striker': 52, 'non_striker': 24}
    },
    't20': {
        'Custom Setup': None,
        '💥 T20 World Cup Blitz (IND 68/1 in 6.0 ov)': {'runs': 68, 'wickets': 1, 'overs': 6.0, 'striker': 40, 'non_striker': 22},
        '👑 Middle Overs Cruise (AUS 105/2 in 12.0 ov)': {'runs': 105, 'wickets': 2, 'overs': 12.0, 'striker': 52, 'non_striker': 38},
        '🔥 Death Overs Rampage (ENG 162/4 in 16.5 ov)': {'runs': 162, 'wickets': 4, 'overs': 16.5, 'striker': 65, 'non_striker': 28},
        '🚨 Early Wickets Tumble (PAK 42/3 in 6.2 ov)': {'runs': 42, 'wickets': 3, 'overs': 6.2, 'striker': 18, 'non_striker': 11}
    },
    'odi': {
        'Custom Setup': None,
        '🏆 World Cup Final Build-up (IND 140/2 in 26.0 ov)': {'runs': 140, 'wickets': 2, 'overs': 26.0, 'striker': 64, 'non_striker': 52},
        '🔥 Final 10 Overs Launchpad (AUS 245/4 in 40.0 ov)': {'runs': 245, 'wickets': 4, 'overs': 40.0, 'striker': 88, 'non_striker': 34},
        '🛡️ Marathon Reconstruction (NZ 98/4 in 22.0 ov)': {'runs': 98, 'wickets': 4, 'overs': 22.0, 'striker': 36, 'non_striker': 24},
        '💥 Aggressive Powerplay Start (ENG 82/1 in 10.0 ov)': {'runs': 82, 'wickets': 1, 'overs': 10.0, 'striker': 46, 'non_striker': 31}
    }
}

# Format & Preset Selectors
col_fmt, col_preset = st.columns([1, 1.8])

with col_fmt:
    format_option = st.selectbox(
        "🏏 Match Format",
        options=['ipl', 't20', 'odi'],
        format_func=lambda x: DATASETS[x]['name'],
        index=0,
        key='format_select'
    )

fmt_info = DATASETS[format_option]
max_overs = fmt_info['max_overs']

available_presets = FORMAT_PRESETS[format_option]

def on_preset_change():
    chosen = st.session_state.get('preset_select')
    if chosen and chosen in available_presets and available_presets[chosen]:
        vals = available_presets[chosen]
        st.session_state['input_runs'] = vals['runs']
        st.session_state['input_wickets'] = vals['wickets']
        st.session_state['input_overs'] = float(vals['overs'])
        st.session_state['input_striker'] = vals['striker']
        st.session_state['input_non_striker'] = vals['non_striker']

with col_preset:
    st.selectbox(
        "⚡ Quick Match Preset (Select to autofill classic match situation)",
        options=list(available_presets.keys()),
        index=0,
        key='preset_select',
        on_change=on_preset_change
    )

# Initialize Session State values if not present
if 'input_runs' not in st.session_state:
    st.session_state['input_runs'] = 112 if format_option in ['ipl', 't20'] else 165
if 'input_wickets' not in st.session_state:
    st.session_state['input_wickets'] = 2
if 'input_overs' not in st.session_state:
    st.session_state['input_overs'] = 12.0 if format_option in ['ipl', 't20'] else 30.0
if 'input_striker' not in st.session_state:
    st.session_state['input_striker'] = 54
if 'input_non_striker' not in st.session_state:
    st.session_state['input_non_striker'] = 38

# Bounds checking against format
if st.session_state['input_overs'] > max_overs:
    st.session_state['input_overs'] = float(max_overs)

# Load cached model
try:
    model, scaler, metrics = get_cached_model(format_option)
except Exception as e:
    st.error(f"Error loading model: {e}")
    st.stop()

# Layout Columns
left_col, right_col = st.columns([1.1, 1.3], gap="large")

with left_col:
    st.markdown("### 🏟️ Match Context")
    m_col1, m_col2 = st.columns(2)
    with m_col1:
        bat_team = st.selectbox("Batting Team 🏏", fmt_info['teams'], index=0)
    with m_col2:
        bowl_teams = [t for t in fmt_info['teams'] if t != bat_team]
        bowl_team = st.selectbox("Bowling Team 🎯", bowl_teams, index=0)

    v_col1, v_col2 = st.columns(2)
    with v_col1:
        venue = st.selectbox("Stadium / Venue 📍", fmt_info['venues'], index=0)
    with v_col2:
        pitch = st.selectbox(
            "Pitch Deck 🌱",
            ["Flat Highway (Batting Paradise)", "Balanced Sporting Track", "Dry Turner (Spin Choke)", "Green Seamer (Early Swing)"]
        )

    st.markdown("---")
    st.markdown("### 📊 Current Match State")

    runs = st.number_input(
        "Current Runs Scored",
        min_value=0,
        max_value=450,
        step=1,
        key='input_runs',
        help="Total runs currently on the scoreboard"
    )

    wickets = st.slider(
        "Wickets Fallen",
        min_value=0,
        max_value=10,
        key='input_wickets',
        help="Number of dismissals (0 to 10)"
    )

    overs = st.slider(
        f"Overs Completed (Max: {max_overs}.0)",
        min_value=0.1,
        max_value=float(max_overs),
        step=0.1,
        key='input_overs',
        help="Overs completed in cricket notation (e.g. 14.3 = 14 overs and 3 balls)"
    )

    bat_col1, bat_col2 = st.columns(2)
    with bat_col1:
        striker = st.number_input(
            "Striker Runs ⭐",
            min_value=0,
            max_value=250,
            step=1,
            key='input_striker',
            help="Runs scored by the batsman on strike"
        )
    with bat_col2:
        non_striker = st.number_input(
            "Non-Striker Runs 🤝",
            min_value=0,
            max_value=250,
            step=1,
            key='input_non_striker',
            help="Runs scored by the non-striker partner"
        )

# Calculate Prediction and Analytics
pred_result = predict_match_score(format_option, model, scaler, runs, wickets, overs, striker, non_striker)
phase_info = get_match_phase(format_option, overs)
comm_info = generate_cricket_commentary(format_option, runs, wickets, overs, striker, non_striker, pred_result['predicted'])

with right_col:
    # Broadcast Scoreboard
    phase_bg = phase_info['color']
    st.markdown(f"""
    <div class="scoreboard-box">
        <div style="display: flex; justify-content: space-between; align-items: center;">
            <span style="font-weight: 700; color: #a7f3d0; letter-spacing: 1px; font-size: 0.95rem;">
                {bat_team.upper()} vs {bowl_team.upper()}
            </span>
            <span class="phase-badge" style="background: {phase_bg}25; color: {phase_bg}; border: 1px solid {phase_bg}66;">
                {phase_info['name']}
            </span>
        </div>
        <div style="display: flex; align-items: baseline; gap: 16px; margin: 4px 0;">
            <div class="score-main">{runs} / {wickets}</div>
            <div class="score-overs">({overs:.1f} / {max_overs}.0 ov)</div>
        </div>
        <div style="display: flex; gap: 18px; font-size: 0.88rem; color: #cbd5e1; flex-wrap: wrap;">
            <div>CRR: <strong style="color: #00e676;">{pred_result['crr']}</strong></div>
            <div>Remaining: <strong>{pred_result['remaining_overs']} ov ({pred_result['balls_left']}b)</strong></div>
            <div>Striker: <strong>{striker}*</strong> | Non-Striker: <strong>{non_striker}*</strong></div>
        </div>
    </div>
    """, unsafe_allow_html=True)

    # Hero Prediction Card
    st.markdown(f"""
    <div class="prediction-card">
        <div style="font-size: 0.8rem; font-weight: 700; letter-spacing: 2px; text-transform: uppercase; color: #94a3b8;">
            AI Projected Final Score
        </div>
        <div class="pred-num">{pred_result['predicted']}</div>
        <div class="pred-range">
            Expected Range: <strong>{pred_result['min_score']} – {pred_result['max_score']} Runs</strong> (±{metrics['mae']} avg error)
        </div>
    </div>
    """, unsafe_allow_html=True)

    # Tactical Metric Cards Row
    m1, m2, m3 = st.columns(3)
    with m1:
        st.markdown(f"""
        <div class="cricket-metric-card">
            <div class="metric-label">Runs to Add</div>
            <div class="metric-value">+{pred_result['remaining_runs']}</div>
            <div style="font-size: 0.72rem; color: #94a3b8; margin-top: 2px;">in {pred_result['balls_left']} balls</div>
        </div>
        """, unsafe_allow_html=True)
    with m2:
        st.markdown(f"""
        <div class="cricket-metric-card">
            <div class="metric-label">Req. Rate (RPO)</div>
            <div class="metric-value">{pred_result['runs_per_remaining_over']}</div>
            <div style="font-size: 0.72rem; color: #94a3b8; margin-top: 2px;">to hit projection</div>
        </div>
        """, unsafe_allow_html=True)
    with m3:
        delta_crr = pred_result['predicted'] - pred_result['crr_projection']
        sign = "+" if delta_crr >= 0 else ""
        delta_color = "#00e676" if delta_crr >= 0 else "#ff4d6d"
        st.markdown(f"""
        <div class="cricket-metric-card">
            <div class="metric-label">vs Pure CRR</div>
            <div class="metric-value" style="color: {delta_color};">{sign}{delta_crr}</div>
            <div style="font-size: 0.72rem; color: #94a3b8; margin-top: 2px;">death overs surge</div>
        </div>
        """, unsafe_allow_html=True)

    # Commentary Broadcast Box
    st.markdown(f"""
    <div class="commentary-box">
        <div class="commentator-name">🎙️ On-Air Commentary // {comm_info['commentator']}</div>
        <p class="commentary-quote">{comm_info['quote']}</p>
    </div>
    """, unsafe_allow_html=True)

# Innings Progression Chart
st.markdown("---")
st.markdown("### 📈 Innings Progression & Projected Run Trajectory")

traj = build_trajectory_data(format_option, runs, overs, pred_result['predicted'])

fig = go.Figure()

# Actual historical trajectory
fig.add_trace(go.Scatter(
    x=traj['overs'],
    y=traj['actual'],
    mode='lines+markers',
    name='Actual Match Pace',
    line=dict(color='#00e676', width=4),
    marker=dict(size=6, color='#00e676')
))

# ML Projected Path
fig.add_trace(go.Scatter(
    x=traj['overs'],
    y=traj['predicted'],
    mode='lines+markers',
    name='AI Projected Finish',
    line=dict(color='#00b0ff', width=3, dash='dash'),
    marker=dict(size=6, color='#00b0ff')
))

# Par Score Benchmark
fig.add_trace(go.Scatter(
    x=traj['overs'],
    y=traj['par_line'],
    mode='lines',
    name=f"Format Par Score ({fmt_info['par_score']})",
    line=dict(color='#ffb703', width=2, dash='dot')
))

# Current Match Point
fig.add_trace(go.Scatter(
    x=[overs],
    y=[runs],
    mode='markers',
    name='Current State',
    marker=dict(size=14, color='#ff4d6d', symbol='diamond', line=dict(width=2, color='#ffffff'))
))

fig.update_layout(
    template='plotly_dark',
    paper_bgcolor='rgba(13, 30, 24, 0.4)',
    plot_bgcolor='rgba(7, 18, 14, 0.85)',
    height=360,
    margin=dict(l=20, r=20, t=25, b=20),
    xaxis=dict(
        title='Overs Bowled',
        showgrid=True,
        gridcolor='rgba(255, 255, 255, 0.08)',
        dtick=2 if max_overs <= 20 else 5
    ),
    yaxis=dict(
        title='Total Runs',
        showgrid=True,
        gridcolor='rgba(255, 255, 255, 0.08)'
    ),
    legend=dict(
        orientation='h',
        yanchor='bottom',
        y=1.02,
        xanchor='right',
        x=1
    ),
    hovermode='x unified'
)

st.plotly_chart(fig, use_container_width=True)

# Tactical Intelligence Section
st.markdown("### 🧠 Tactical Match Intelligence")
c_tact1, c_tact2, c_tact3 = st.columns(3)

with c_tact1:
    st.markdown(f"""
    **Current Phase: {phase_info['tag']}**
    - {phase_info['description']}
    - Remaining overs: **{pred_result['remaining_overs']} ov**
    """)

with c_tact2:
    wickets_in_hand = 10 - wickets
    resource_pct = round((wickets_in_hand / 10.0) * (pred_result['remaining_overs'] / max_overs) * 100, 1)
    st.markdown(f"""
    **Batting Resources in Hand**
    - Wickets in hand: **{wickets_in_hand} / 10**
    - Resource Index: **{resource_pct}%**
    - High wickets in hand empower batters to take calculated risks in slog overs.
    """)

with c_tact3:
    venue_par = fmt_info['par_score']
    diff = pred_result['predicted'] - venue_par
    status = "Above Par Total 🌟" if diff >= 0 else "Below Par Total ⚠️"
    st.markdown(f"""
    **Venue & Par Score Context**
    - Venue: **{venue}**
    - Format Average: **{venue_par} runs**
    - Assessment: **{status} ({'+' if diff >= 0 else ''}{diff} runs)**
    """)

# Sidebar: Model Performance & Deployment Guide
with st.sidebar:
    st.markdown("### 🤖 Model Performance")
    st.markdown(f"""
    - **Active Model:** {fmt_info['name']}
    - **Trained Samples:** {metrics['samples']:,} deliveries
    - **R² Score:** `{metrics['r2']}%`
    - **±10 Runs Accuracy:** `{metrics['acc10']}%`
    - **±20 Runs Accuracy:** `{metrics['acc20']}%`
    - **Mean Absolute Error:** `{metrics['mae']} runs`
    """)

    st.markdown("---")
    st.markdown("### 🚀 Deployment Options")
    st.markdown("""
    **1. Streamlit Community Cloud (Recommended):**
    - Push this repo to GitHub
    - Go to [share.streamlit.io](https://share.streamlit.io)
    - Select repository and set `Main file path` to `app.py`
    - Click **Deploy**!

    **2. Hugging Face Spaces:**
    - Create a new Space with `Streamlit` SDK
    - Push repo code & data files

    **3. Docker / Render / Railway:**
    - Deploy using provided `Dockerfile` or `Procfile`
    """)

    st.markdown("---")
    st.markdown("### 🏏 Cricket Legend Rules")
    st.caption("""
    * **Powerplay:** Overs 1-6 in T20 (1-10 in ODI).
    * **Middle Overs:** Overs 7-15 (11-40 in ODI).
    * **Death Overs:** Overs 16-20 (41-50 in ODI).
    * **Features:** Runs, Wickets, Overs, Striker, Non-Striker.
    """)
