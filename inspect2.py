import pandas as pd

for name in ['anaemia', 'cancer', 'kidney']:
    df = pd.read_csv(f'c:/Users/aishw/FL-HealthCare/{name}.csv')
    print(f'=== {name} === SHAPE: {df.shape}')
    print('COLUMNS:', list(df.columns))
    print(df.head(2).to_string())
    print()
