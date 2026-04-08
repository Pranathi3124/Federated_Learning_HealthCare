import pandas as pd
import os

files = [
    'cancer.csv',
    'anaemia.csv',
    'hospital-fl-backend/data_HOSP-001_heart.csv',
    'hospital-fl-backend/data_HOSP-001_cancer.csv',
    'hospital-fl-backend/data_HOSP-001_anaemia.csv'
]

for f in files:
    if os.path.exists(f):
        print(f"--- {f} ---")
        df = pd.read_csv(f)
        print(df.columns.tolist())
    else:
        print(f"--- {f} NOT FOUND ---")
