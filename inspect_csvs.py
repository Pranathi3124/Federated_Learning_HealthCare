import pandas as pd

for name in ['anaemia', 'cancer', 'kidney']:
    df = pd.read_csv(f'c:/Users/aishw/FL-HealthCare/{name}.csv')
    print(f"\n=== {name} ===")
    print(f"SHAPE: {df.shape}")
    print(f"COLUMNS: {list(df.columns)}")
    print("FIRST 2 ROWS:")
    print(df.head(2).to_string())
    print()
