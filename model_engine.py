"""
Cricket Prediction Engine & Analytics Module
Handles model loading, training, score predictions, trajectory estimations,
and domain-specific cricket match state analysis.
"""

import os
import joblib
import pandas as pd
import numpy as np
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from sklearn.ensemble import RandomForestRegressor

DATASETS = {
    'ipl': {
        'name': 'IPL (Indian Premier League)',
        'file': 'ipl.csv',
        'max_overs': 20,
        'par_score': 161,
        'teams': [
            'Chennai Super Kings', 'Mumbai Indians', 'Royal Challengers Bangalore',
            'Kolkata Knight Riders', 'Delhi Daredevils', 'Kings XI Punjab',
            'Rajasthan Royals', 'Sunrisers Hyderabad', 'Deccan Chargers', 'Gujarat Lions'
        ],
        'venues': [
            'M Chinnaswamy Stadium', 'Eden Gardens', 'Wankhede Stadium',
            'Feroz Shah Kotla', 'MA Chidambaram Stadium, Chepauk',
            'Rajiv Gandhi International Stadium, Uppal', 'Punjab Cricket Association Stadium, Mohali'
        ]
    },
    't20': {
        'name': 'T20 International (T20I)',
        'file': 't20.csv',
        'max_overs': 20,
        'par_score': 159,
        'teams': [
            'India', 'Australia', 'England', 'South Africa',
            'Pakistan', 'New Zealand', 'West Indies', 'Sri Lanka',
            'Bangladesh', 'Ireland', 'Scotland', 'Kenya'
        ],
        'venues': [
            'New Wanderers Stadium', 'Newlands', 'Kingsmead',
            "Lord's", 'Trent Bridge', 'Kennington Oval',
            'Melbourne Cricket Ground', 'Eden Park'
        ]
    },
    'odi': {
        'name': 'ODI (One Day International)',
        'file': 'odi.csv',
        'max_overs': 50,
        'par_score': 256,
        'teams': [
            'India', 'Australia', 'England', 'South Africa',
            'Pakistan', 'New Zealand', 'West Indies', 'Sri Lanka',
            'Bangladesh', 'Zimbabwe', 'Ireland', 'Scotland'
        ],
        'venues': [
            "Lord's", 'Melbourne Cricket Ground', 'Sydney Cricket Ground',
            'Adelaide Oval', 'Eden Gardens', 'Wankhede Stadium',
            "Queen's Park Oval, Port of Spain", 'The Oval'
        ]
    }
}

MODEL_DIR = os.path.join(os.path.dirname(__file__), 'models')

def custom_accuracy(y_test, y_pred, threshold):
    """Calculate percentage of predictions within threshold runs."""
    right = np.sum(np.abs(y_pred - y_test) <= threshold)
    return float((right / len(y_pred)) * 100)

def load_or_train_model(format_key='ipl'):
    """
    Loads saved model from disk if available, otherwise trains on CSV and saves.
    Returns (model, scaler, metrics_dict).
    """
    os.makedirs(MODEL_DIR, exist_ok=True)
    model_path = os.path.join(MODEL_DIR, f'{format_key}_model.joblib')
    scaler_path = os.path.join(MODEL_DIR, f'{format_key}_scaler.joblib')
    metrics_path = os.path.join(MODEL_DIR, f'{format_key}_metrics.joblib')

    if os.path.exists(model_path) and os.path.exists(scaler_path) and os.path.exists(metrics_path):
        try:
            model = joblib.load(model_path)
            scaler = joblib.load(scaler_path)
            metrics = joblib.load(metrics_path)
            return model, scaler, metrics
        except Exception:
            pass

    # Train fresh
    csv_file = DATASETS[format_key]['file']
    file_path = os.path.join(os.path.dirname(__file__), csv_file)
    if not os.path.exists(file_path):
        raise FileNotFoundError(f"Dataset file '{csv_file}' not found.")

    df = pd.read_csv(file_path)
    X = df.iloc[:, [7, 8, 9, 12, 13]].values
    y = df.iloc[:, 14].values

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.25, random_state=42
    )

    scaler = StandardScaler()
    X_train_scaled = scaler.fit_transform(X_train)
    X_test_scaled = scaler.transform(X_test)

    model = RandomForestRegressor(
        n_estimators=80,
        max_depth=16,
        min_samples_split=4,
        random_state=42,
        n_jobs=-1
    )
    model.fit(X_train_scaled, y_train)

    y_pred = model.predict(X_test_scaled)
    r2 = float(model.score(X_test_scaled, y_test) * 100)
    acc10 = custom_accuracy(y_test, y_pred, 10)
    acc20 = custom_accuracy(y_test, y_pred, 20)
    mae = float(np.mean(np.abs(y_pred - y_test)))

    metrics = {
        'r2': round(r2, 2),
        'acc10': round(acc10, 2),
        'acc20': round(acc20, 2),
        'mae': round(mae, 2),
        'samples': len(df)
    }

    try:
        joblib.dump(model, model_path, compress=3)
        joblib.dump(scaler, scaler_path, compress=3)
        joblib.dump(metrics, metrics_path, compress=3)
    except Exception:
        pass

    return model, scaler, metrics

def predict_match_score(format_key, model, scaler, runs, wickets, overs, striker, non_striker):
    """
    Predict final match score with domain-aware cricket constraints and confidence bands.
    """
    max_overs = DATASETS[format_key]['max_overs']

    # Terminal cricket rules: All out or overs finished
    if wickets >= 10 or overs >= max_overs:
        return {
            'predicted': int(runs),
            'min_score': int(runs),
            'max_score': int(runs),
            'crr': round(runs / max(overs, 0.1), 2),
            'crr_projection': int(runs),
            'remaining_overs': 0.0,
            'remaining_runs': 0,
            'balls_left': 0
        }

    # Convert overs like 14.3 to real cricket overs fraction (14 + 3/6)
    completed_overs = int(overs)
    balls = int(round((overs - completed_overs) * 10))
    balls = min(balls, 5)
    effective_overs_fraction = completed_overs + (balls / 6.0)
    effective_overs_fraction = max(effective_overs_fraction, 0.1)

    # Calculate Current Run Rate
    crr = runs / effective_overs_fraction
    overs_left = max_overs - effective_overs_fraction
    balls_left = int(round(overs_left * 6))
    crr_projection = int(round(runs + (crr * overs_left)))

    # Model input
    input_data = np.array([[runs, wickets, overs, striker, non_striker]])
    input_scaled = scaler.transform(input_data)
    raw_pred = model.predict(input_scaled)[0]

    # Domain constraint: total score can never be less than current runs
    predicted = max(runs, round(raw_pred, 1))

    # Calculate confidence bounds (typically +- 10-12 runs for T20, +- 15-20 for ODI)
    margin = 12 if format_key in ['ipl', 't20'] else 20
    # Margin shrinks as overs progress towards death overs
    remaining_ratio = overs_left / max_overs
    scaled_margin = max(4, round(margin * remaining_ratio))

    min_score = max(runs, int(round(predicted - scaled_margin)))
    max_score = int(round(predicted + scaled_margin))

    remaining_runs = max(0, int(round(predicted - runs)))

    return {
        'predicted': int(round(predicted)),
        'min_score': min_score,
        'max_score': max_score,
        'crr': round(crr, 2),
        'crr_projection': crr_projection,
        'remaining_overs': round(overs_left, 1),
        'remaining_runs': remaining_runs,
        'balls_left': balls_left,
        'runs_per_remaining_over': round(remaining_runs / max(overs_left, 0.1), 2)
    }

def get_match_phase(format_key, overs):
    """Identify the current cricket match phase and strategic context."""
    if format_key in ['ipl', 't20']:
        if overs <= 6.0:
            return {
                'name': 'Powerplay ⚡',
                'description': 'Mandatory field restrictions (only 2 fielders outside 30-yard ring). Aggressive boundary hitting window!',
                'tag': 'POWERPLAY',
                'color': '#ffb703'
            }
        elif overs <= 15.0:
            return {
                'name': 'Middle Overs 🛡️',
                'description': 'Spinners in operation, deep fielders deployed. Strike rotation and partnership building are paramount.',
                'tag': 'MIDDLE OVERS',
                'color': '#2196f3'
            }
        else:
            return {
                'name': 'Death / Slog Overs 🔥',
                'description': 'Final assault! Bowlers hunting for yorkers, batsmen looking for maximums. Maximum risk, maximum reward.',
                'tag': 'DEATH OVERS',
                'color': '#f72585'
            }
    else:  # ODI
        if overs <= 10.0:
            return {
                'name': 'First Powerplay ⚡',
                'description': 'Mandatory Powerplay. 2 fielders outside. Openers look to capitalize on the hard new ball.',
                'tag': 'POWERPLAY 1',
                'color': '#ffb703'
            }
        elif overs <= 40.0:
            return {
                'name': 'Consolidation Phase 🛡️',
                'description': 'The marathon phase. 4 fielders outside ring. Strike rotation and keeping wickets in hand for the late blitz.',
                'tag': 'MIDDLE OVERS',
                'color': '#2196f3'
            }
        else:
            return {
                'name': 'Death Overs Slog 🔥',
                'description': 'Final 10 overs! Teams with wickets in hand aim for 90-110+ runs in this phase.',
                'tag': 'DEATH OVERS',
                'color': '#f72585'
            }

def generate_cricket_commentary(format_key, runs, wickets, overs, striker, non_striker, predicted):
    """
    Generate authentic, situational commentary quotes reacting to the match state
    in the voices of cricket's most iconic commentators.
    """
    max_overs = DATASETS[format_key]['max_overs']
    crr = runs / max(overs, 0.1)

    if wickets >= 8:
        return {
            'commentator': 'Danny Morrison',
            'quote': f'"Tailenders exposed now at {runs}/{wickets}! The bowling side smelling blood in the water. Can they scramble to reach {predicted}?"'
        }
    elif overs >= (max_overs - 4) and wickets <= 4:
        return {
            'commentator': 'Ravi Shastri',
            'quote': f'"They have 6 or 7 wickets in the shed and only a handful of overs left! Expect the ball to fly like a tracer bullet! {predicted} is well within sight!"'
        }
    elif striker >= 50 or (striker >= 35 and format_key in ['ipl', 't20']):
        return {
            'commentator': 'Harsha Bhogle',
            'quote': f'"The set batter is seeing it like a football today. If this partnership lasts until the final overs, {predicted} looks like a very defendable total."'
        }
    elif crr >= 9.5:
        return {
            'commentator': 'Ian Bishop',
            'quote': f'"Pure carnage! Total authority shown by the batters here at {crr:.2f} runs per over. The projected total of {predicted} could even be breached if this assault continues!"'
        }
    elif wickets >= 4 and overs <= (max_overs * 0.4):
        return {
            'commentator': 'Sunil Gavaskar',
            'quote': f'"Early wobble! You cannot win the match in the first half, but you can certainly lose it. They need a calm head and 5-6 overs of pure rebuilding to touch {predicted}."'
        }
    else:
        return {
            'commentator': 'Tony Greig',
            'quote': f'"What an absorbing contest! Pitch playing true, batsmen rotating the strike nicely. An anticipated target around {predicted} will set up a grandstand finish!"'
        }

def build_trajectory_data(format_key, current_runs, current_overs, predicted_final):
    """
    Build data points for over-by-over progression curve comparing current trajectory,
    predicted path, and hypothetical rates.
    """
    max_overs = DATASETS[format_key]['max_overs']
    
    # Range of overs
    over_steps = list(range(0, max_overs + 1))
    
    # Historical / Actual curve (interpolate from 0 to current)
    actual_curve = []
    for ov in over_steps:
        if ov <= current_overs:
            actual_curve.append(round((current_runs / max(current_overs, 0.1)) * ov, 1))
        else:
            actual_curve.append(None)
            
    # Predicted curve (smooth transition from current point to predicted total)
    predicted_curve = []
    for ov in over_steps:
        if ov < current_overs:
            predicted_curve.append(None)
        elif ov == current_overs:
            predicted_curve.append(current_runs)
        else:
            fraction = (ov - current_overs) / max(max_overs - current_overs, 0.1)
            # Add subtle death overs convex curve (steeper in final overs)
            convex_fraction = fraction ** 1.3
            predicted_runs = current_runs + (predicted_final - current_runs) * convex_fraction
            predicted_curve.append(round(predicted_runs, 1))

    # CRR linear projection
    crr = current_runs / max(current_overs, 0.1)
    crr_curve = [round(min(predicted_final * 1.5, crr * ov), 1) for ov in over_steps]

    return {
        'overs': over_steps,
        'actual': actual_curve,
        'predicted': predicted_curve,
        'crr_linear': crr_curve,
        'par_line': [DATASETS[format_key]['par_score']] * len(over_steps)
    }
