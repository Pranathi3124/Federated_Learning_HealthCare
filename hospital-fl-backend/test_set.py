"""
Secure Federated Learning Test Set Module
Creates and persists a central holdout test set for evaluation
"""
import numpy as np
import pandas as pd
import torch
from torch.utils.data import TensorDataset, DataLoader
import os

HOLDOUT_TEST_FILE = 'holdout_test_set.csv'
HOLDOUT_SIZE = 0.1  # 10% of total UCI dataset

def create_holdout_test_set():
    """
    Creates a central test set from UCI dataset for model evaluation.
    Called once during initialization.
    """
    if os.path.exists(HOLDOUT_TEST_FILE):
        print(f"Holdout test set already exists: {HOLDOUT_TEST_FILE}")
        return
    
    print("Creating central holdout test set...")
    
    # Download UCI Heart Disease dataset
    try:
        url = "https://archive.ics.uci.edu/ml/machine-learning-databases/heart/processed.cleveland.data"
        column_names = [
            'age', 'sex', 'cp', 'trestbps', 'chol', 'fbs', 'restecg',
            'thalach', 'exang', 'oldpeak', 'slope', 'ca', 'thal', 'target'
        ]
        df = pd.read_csv(url, names=column_names, na_values='?')
        df = df.dropna()
        
        # Select ALL features for holdout set
        X = df[['age', 'sex', 'cp', 'trestbps', 'chol', 'fbs', 'restecg',
                'thalach', 'exang', 'oldpeak', 'slope', 'ca', 'thal']].values.astype(float)
        y = (df['target'] > 0).astype(int).values
        
        # Create holdout set
        n_holdout = int(HOLDOUT_SIZE * len(X))
        indices = np.random.RandomState(42).permutation(len(X))
        X_holdout = X[indices[:n_holdout]]
        y_holdout = y[indices[:n_holdout]]
        
        # Save holdout set with all features
        df_holdout = pd.DataFrame({
            'age': X_holdout[:, 0],
            'sex': X_holdout[:, 1],
            'cp': X_holdout[:, 2],
            'trestbps': X_holdout[:, 3],
            'chol': X_holdout[:, 4],
            'fbs': X_holdout[:, 5],
            'restecg': X_holdout[:, 6],
            'thalach': X_holdout[:, 7],
            'exang': X_holdout[:, 8],
            'oldpeak': X_holdout[:, 9],
            'slope': X_holdout[:, 10],
            'ca': X_holdout[:, 11],
            'thal': X_holdout[:, 12],
            'result': y_holdout
        })
        df_holdout.to_csv(HOLDOUT_TEST_FILE, index=False)
        print(f"Holdout test set created: {len(df_holdout)} samples")
        
    except Exception as e:
        print(f"Failed to create holdout set: {e}")
        # Create synthetic fallback with all features
        np.random.seed(42)
        X_holdout = np.random.rand(30, 13) * [80, 1, 3, 180, 300, 1, 2, 180, 1, 5, 2, 3, 7]
        y_holdout = np.random.randint(0, 2, 30)
        df_holdout = pd.DataFrame({
            'age': X_holdout[:, 0],
            'sex': X_holdout[:, 1],
            'cp': X_holdout[:, 2],
            'trestbps': X_holdout[:, 3],
            'chol': X_holdout[:, 4],
            'fbs': X_holdout[:, 5],
            'restecg': X_holdout[:, 6],
            'thalach': X_holdout[:, 7],
            'exang': X_holdout[:, 8],
            'oldpeak': X_holdout[:, 9],
            'slope': X_holdout[:, 10],
            'ca': X_holdout[:, 11],
            'thal': X_holdout[:, 12],
            'result': y_holdout
        })
        df_holdout.to_csv(HOLDOUT_TEST_FILE, index=False)
        print(f"Synthetic holdout set created: {len(df_holdout)} samples")

def get_holdout_test_loader(batch_size=16):
    """
    Loads the central holdout test set.
    Returns PyTorch DataLoader for evaluation.
    """
    if not os.path.exists(HOLDOUT_TEST_FILE):
        create_holdout_test_set()
    
    df = pd.read_csv(HOLDOUT_TEST_FILE)
    X = df[['age', 'sex', 'cp', 'trestbps', 'chol', 'fbs', 'restecg',
            'thalach', 'exang', 'oldpeak', 'slope', 'ca', 'thal']].values / [100.0, 1.0, 3.0, 200.0, 400.0, 1.0, 2.0, 200.0, 1.0, 10.0, 2.0, 3.0, 7.0]
    y = df['result'].values
    
    tensor_x = torch.Tensor(X)
    tensor_y = torch.Tensor(y)
    dataset = TensorDataset(tensor_x, tensor_y)
    return DataLoader(dataset, batch_size=batch_size, shuffle=False)
