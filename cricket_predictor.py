#!/usr/bin/env python3
"""
Cricket Score Predictor
Uses Machine Learning to predict cricket match scores based on current match state.
"""

import pandas as pd
import numpy as np
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from sklearn.ensemble import RandomForestRegressor
import sys

def custom_accuracy(y_test, y_pred, threshold):
    right = 0
    l = len(y_pred)
    for i in range(0, l):
        if abs(y_pred[i] - y_test[i]) <= threshold:
            right += 1
    return (right/l) * 100

def train_model(csv_file='ipl.csv', test_size=0.25, random_state=0):
    print('=' * 70)
    print('Cricket Score Predictor - Machine Learning Model')
    print('=' * 70)
    
    # Load dataset
    print(f'\n📊 Loading dataset from {csv_file}...')
    dataset = pd.read_csv(csv_file)
    print(f'   Dataset loaded: {len(dataset):,} rows')
    print(f'   Dataset shape: {dataset.shape}')
    
    # Extract features and labels
    print('\n🔍 Extracting features and labels...')
    X = dataset.iloc[:,[7,8,9,12,13]].values  # runs, wickets, overs, striker, non-striker
    y = dataset.iloc[:, 14].values  # total score
    
    print(f'   Features used: runs, wickets, overs, striker, non-striker')
    print(f'   Feature shape: {X.shape}')
    print(f'   Label shape: {y.shape}')
    
    # Split data
    print(f'\n✂️  Splitting data into train/test sets ({int((1-test_size)*100)}/{int(test_size*100)})...')
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=test_size, random_state=random_state)
    print(f'   Training set: {X_train.shape[0]:,} samples')
    print(f'   Testing set: {X_test.shape[0]:,} samples')
    
    # Feature scaling
    print('\n📏 Applying feature scaling...')
    sc = StandardScaler()
    X_train_scaled = sc.fit_transform(X_train)
    X_test_scaled = sc.transform(X_test)
    print('   Feature scaling completed')
    
    # Train Random Forest model
    print('\n🤖 Training Random Forest Regression Model...')
    print('   (This may take a few moments...)')
    model = RandomForestRegressor(n_estimators=100, max_features=None, random_state=random_state)
    model.fit(X_train_scaled, y_train)
    print('   ✓ Model training completed!')
    
    # Evaluate model
    print('\n📈 Evaluating model performance...')
    score = model.score(X_test_scaled, y_test) * 100
    print(f'   R-squared value: {score:.2f}%')
    
    # Custom accuracy
    y_pred = model.predict(X_test_scaled)
    accuracy_10 = custom_accuracy(y_test, y_pred, 10)
    accuracy_20 = custom_accuracy(y_test, y_pred, 20)
    
    print(f'   Custom accuracy (±10 runs): {accuracy_10:.2f}%')
    print(f'   Custom accuracy (±20 runs): {accuracy_20:.2f}%')
    
    print('\n' + '=' * 70)
    print('Model Training Complete!')
    print('=' * 70)
    
    return model, sc, (X_test, y_test, y_pred)

def predict_score(model, scaler, runs, wickets, overs, striker, non_striker):
    input_data = np.array([[runs, wickets, overs, striker, non_striker]])
    input_scaled = scaler.transform(input_data)
    prediction = model.predict(input_scaled)
    return prediction[0]

def get_numeric_input(prompt, min_val=0, max_val=1000):
    """Helper function to get numeric input with validation."""
    while True:
        try:
            value = float(input(prompt))
            if value < min_val or value > max_val:
                print(f"Please enter a value between {min_val} and {max_val}")
                continue
            return value
        except ValueError:
            print("Please enter a valid number")

def get_match_metrics():
    """Get match metrics from user input."""
    print('\n' + '=' * 70)
    print('📊 Enter Current Match State')
    print('=' * 70)
    
    runs = int(get_numeric_input("Enter the current runs scored: ", 0, 500))
    wickets = int(get_numeric_input("Enter the number of wickets fallen (0-10): ", 0, 10))
    overs = get_numeric_input("Enter the number of overs completed (0-20): ", 0, 20)
    striker = int(get_numeric_input("Enter the runs scored by the striker: ", 0, 200))
    non_striker = int(get_numeric_input("Enter the runs scored by the non-striker: ", 0, 200))
    
    return runs, wickets, overs, striker, non_striker

def print_accuracy_metrics(model, scaler, test_data):
    """Print model accuracy metrics."""
    X_test, y_test, y_pred = test_data
    r2_score = model.score(scaler.transform(X_test), y_test) * 100
    acc_10 = custom_accuracy(y_test, y_pred, 10)
    acc_20 = custom_accuracy(y_test, y_pred, 20)
    errors = y_pred - y_test
    mean_error = np.mean(errors)
    std_error = np.std(errors)
    
    print('\n' + '=' * 70)
    print('📊 Model Accuracy Summary')
    print('=' * 70)
    print(f'\n🎯 R-squared Score: {r2_score:.2f}%')
    print(f'✅ Custom Accuracy (±10 runs): {acc_10:.2f}%')
    print(f'✅ Custom Accuracy (±20 runs): {acc_20:.2f}%')
    print(f'📉 Mean Error: {mean_error:.2f} runs')
    print(f'📉 Standard Deviation: {std_error:.2f} runs')
    print('=' * 70)

def get_cricket_format():
    """Get cricket format from user."""
    print('\n' + '=' * 70)
    print('🏏 Select Cricket Format')
    print('=' * 70)
    print('\nAvailable formats:')
    print('1. IPL (Indian Premier League)')
    print('2. ODI (One Day International)')
    print('3. T20 (Twenty20 International)')
    
    while True:
        try:
            choice = int(input('\nEnter your choice (1-3): '))
            if 1 <= choice <= 3:
                formats = {1: 'ipl.csv', 2: 'odi.csv', 3: 't20.csv'}
                format_names = {1: 'IPL', 2: 'ODI', 3: 'T20'}
                return formats[choice], format_names[choice]
            print('Please enter a number between 1 and 3')
        except ValueError:
            print('Please enter a valid number')

def main():
    """Main function to run the cricket score predictor."""
    print('=' * 70)
    print('Cricket Score Predictor - Machine Learning Model')
    print('=' * 70)
    
    # Get cricket format from user
    csv_file, format_name = get_cricket_format()
    
    # Train the model
    print(f'\n📊 Loading {format_name} dataset and training model...')
    model, scaler, test_data = train_model(csv_file=csv_file)
    
    while True:
        try:
            # Get user input
            runs, wickets, overs, striker, non_striker = get_match_metrics()
            
            # Make prediction
            predicted = predict_score(model, scaler, runs, wickets, overs, striker, non_striker)
            
            # Display prediction
            print('\n' + '=' * 70)
            print(f'🏏 {format_name} Match Prediction')
            print('=' * 70)
            print(f'\n📊 Current Match State:')
            print(f'   • Format: {format_name}')
            print(f'   • Runs: {runs}')
            print(f'   • Wickets: {wickets}')
            print(f'   • Overs: {overs:.1f}')
            print(f'   • Striker: {striker} runs')
            print(f'   • Non-striker: {non_striker} runs')
            print(f'\n🎯 Predicted Final Score: {predicted:.1f} runs')
            
            # Ask if user wants to make another prediction
            another = input('\nWould you like to make another prediction? (yes/no): ').lower()
            if another not in ['y', 'yes']:
                print_accuracy_metrics(model, scaler, test_data)
                print('\nThank you for using Cricket Score Predictor! 🏏')
                break
                
        except KeyboardInterrupt:
            print('\n\nExiting Cricket Score Predictor. Goodbye! 👋')
            break
        except Exception as e:
            print(f'\n⚠️  An error occurred: {str(e)}')
            print('Please try again with valid inputs.\n')

if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == '--predict':
        if len(sys.argv) != 7:
            print("Usage: python cricket_predictor.py --predict <runs> <wickets> <overs> <striker> <non_striker>")
            sys.exit(1)
        
        csv_file, format_name = get_cricket_format()
        runs, wickets, overs, striker, non_striker = get_match_metrics()
        
        print(f'\n📊 Loading {format_name} dataset and making prediction...')
        model, scaler, test_data = train_model(csv_file=csv_file)
        predicted = predict_score(model, scaler, runs, wickets, overs, striker, non_striker)
        
        print('\n' + '=' * 70)
        print(f'🎯 {format_name} Match Prediction')
        print('=' * 70)
        print(f'\nMatch State:')
        print(f'  • Format: {format_name}')
        print(f'  • Runs: {runs}')
        print(f'  • Wickets: {wickets}')
        print(f'  • Overs: {overs}')
        print(f'  • Striker: {striker}')
        print(f'  • Non-striker: {non_striker}')
        print(f'\n➜ Predicted Final Score: {predicted:.1f} runs')
        
        # Display accuracy summary
        print('\n' + '=' * 70)
        print('📊 Model Accuracy Summary')
        print('=' * 70)
        
        X_test, y_test, y_pred = test_data
        r2_score = model.score(scaler.transform(X_test), y_test) * 100
        acc_10 = custom_accuracy(y_test, y_pred, 10)
        acc_20 = custom_accuracy(y_test, y_pred, 20)
        errors = y_pred - y_test
        mean_error = np.mean(errors)
        std_error = np.std(errors)
        
        print(f'\n🎯 R-squared Score: {r2_score:.2f}%')
        print(f'✅ Custom Accuracy (±10 runs): {acc_10:.2f}%')
        print(f'✅ Custom Accuracy (±20 runs): {acc_20:.2f}%')
        print(f'📉 Mean Error: {mean_error:.2f} runs')
        print(f'📉 Standard Deviation: {std_error:.2f} runs')
        print('=' * 70)
    else:
        main()

