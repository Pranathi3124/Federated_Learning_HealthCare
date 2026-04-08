"""
Run this script once to regenerate all hospital disease CSVs with correct features.
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.chdir(os.path.dirname(os.path.abspath(__file__)))

from federated_data import materialize_disjoint_hospital_csvs

hospital_ids = ['HOSP-001', 'HOSP-002', 'HOSP-003', 'HOSP-004']
materialize_disjoint_hospital_csvs(hospital_ids, force=True)
print("\nDone regenerating all hospital CSVs\n")

import pandas as pd
for disease in ['heart', 'kidney', 'cancer', 'anaemia']:
    for h in hospital_ids:
        path = f'data_{h}_{disease}.csv'
        if os.path.exists(path):
            df = pd.read_csv(path)
            print(f"OK  {path}: {df.shape}  cols={list(df.columns)[:6]}")
        else:
            print(f"MISSING  {path}")
