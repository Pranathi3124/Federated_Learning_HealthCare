import pandas as pd
import numpy as np
import os

def load_heart_disease_dataset():
    """
    Load UCI Heart Disease dataset.
    If not cached, downloads from UCI ML repository.
    Returns preprocessed features and labels.
    """
    csv_file = 'heart_disease.csv'
    
    # Try to load local cached version first
    if os.path.exists(csv_file):
        print(f"Loading cached dataset from {csv_file}")
        df = pd.read_csv(csv_file)
    else:
        print("Downloading UCI Heart Disease dataset...")
        try:
            url = "https://archive.ics.uci.edu/ml/machine-learning-databases/heart/processed.cleveland.data"
            column_names = [
                'age', 'sex', 'cp', 'trestbps', 'chol', 'fbs', 'restecg',
                'thalach', 'exang', 'oldpeak', 'slope', 'ca', 'thal', 'target'
            ]
            df = pd.read_csv(url, names=column_names, na_values='?')
            
            # Cache locally
            df.to_csv(csv_file, index=False)
            print(f"Dataset cached to {csv_file}")
        except Exception as e:
            print(f"Download failed: {e}. Using synthetic data instead.")
            return None
    
    # Preprocess
    print(f"Dataset shape: {df.shape}")
    
    # Handle missing values
    df = df.dropna()
    print(f"Shape after dropping NaN: {df.shape}")
    
    # Select ALL medical features (13 features)
    # For binary classification: target > 0 = disease present
    X = df[['age', 'sex', 'cp', 'trestbps', 'chol', 'fbs', 'restecg',
            'thalach', 'exang', 'oldpeak', 'slope', 'ca', 'thal']].values.astype(float)
    y = (df['target'] > 0).astype(int).values  # Binary: disease or not
    
    return X, y

NORM = np.array([100.0, 1.0, 3.0, 200.0, 400.0, 1.0, 2.0, 200.0, 1.0, 10.0, 2.0, 3.0, 7.0])
FEATURE_COLS = [
    'age', 'sex', 'cp', 'trestbps', 'chol', 'fbs', 'restecg',
    'thalach', 'exang', 'oldpeak', 'slope', 'ca', 'thal',
]


def get_hospital_dataset(hospital_id, test_size=0.2):
    """
    Build train/test loaders for a hospital node.

    If data_<hospital_id>.csv already exists (e.g. filled by /predict), load it and do not overwrite.
    Otherwise sample from UCI / synthetic data and create that CSV once.
    """
    import torch
    from torch.utils.data import DataLoader, TensorDataset

    hospital_csv = f"data_{str(hospital_id).replace(' ', '_')}.csv"

    if os.path.exists(hospital_csv):
        df = pd.read_csv(hospital_csv)
        missing = [c for c in FEATURE_COLS + ['result'] if c not in df.columns]
        if missing:
            raise ValueError(f"{hospital_csv} missing columns: {missing}")
        X_raw = df[FEATURE_COLS].values.astype(float)
        y = df['result'].values.astype(int)
        X = X_raw / NORM
        print(f"Hospital {hospital_id}: loaded {len(df)} samples from {hospital_csv}")
    else:
        result = load_heart_disease_dataset()

        if result is None:
            print("Generating synthetic dataset for hospital", hospital_id)
            X_raw = np.random.rand(100, 13) * [80, 1, 3, 180, 300, 1, 2, 180, 1, 5, 2, 3, 7]
            y = np.random.randint(0, 2, 100)
        else:
            X_raw, y = result
            np.random.seed(int(hospital_id) if str(hospital_id).isdigit() else 42)
            indices = np.random.permutation(len(X_raw))
            split_size = max(50, len(X_raw) // 5)
            X_raw = X_raw[indices[:split_size]]
            y = y[indices[:split_size]]
            print(f"Hospital {hospital_id} assigned {len(X_raw)} samples from UCI split")

        X = X_raw / NORM

        df_hospital = pd.DataFrame(
            {
                **{FEATURE_COLS[i]: X_raw[:, i] for i in range(13)},
                'result': y,
            }
        )
        df_hospital.to_csv(hospital_csv, index=False)
        print(f"Saved hospital data to {hospital_csv}")
    
    # Create PyTorch tensors and dataloaders
    tensor_x = torch.Tensor(X)
    tensor_y = torch.Tensor(y)
    
    dataset = TensorDataset(tensor_x, tensor_y)
    n = len(dataset)
    if n < 2:
        train_dataset = dataset
        test_dataset = dataset
    else:
        train_size = max(1, min(n - 1, int((1 - test_size) * n)))
        test_size_count = n - train_size
        train_dataset, test_dataset = torch.utils.data.random_split(
            dataset, [train_size, test_size_count]
        )
    
    trainloader = DataLoader(train_dataset, batch_size=16, shuffle=True)
    testloader = DataLoader(test_dataset, batch_size=16)
    
    return trainloader, testloader
