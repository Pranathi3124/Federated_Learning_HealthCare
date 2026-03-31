"""
Disjoint UCI (or synthetic) splits — one CSV per federated hospital for Step 1 / methodology.
"""
import os
import numpy as np
import pandas as pd

from logger_config import setup_logging
from data_loader import load_heart_disease_dataset, FEATURE_COLS

logger = setup_logging("FederatedData")


def _hospital_csv_path(hospital_id: str) -> str:
    return f"data_{str(hospital_id).replace(' ', '_')}.csv"


def materialize_disjoint_hospital_csvs(hospital_ids: list[str], force: bool = False) -> None:
    """
    Ensure each hospital_id has a local CSV. Rows are disjoint across hospitals
    (same permutation, split into contiguous chunks) when files are created in one pass.

    - If force=True: overwrite all listed files from a fresh partition (destructive).
    - If force=False and ALL files exist: no-op.
    - If force=False and SOME missing: fill only missing files using disjoint chunks
      from the same seeded split; existing files are not modified.
    """
    paths = [_hospital_csv_path(h) for h in hospital_ids]
    if not force and all(os.path.exists(p) for p in paths):
        logger.debug("All federated hospital CSVs already present; skipping partition.")
        return

    result = load_heart_disease_dataset()
    if result is None:
        logger.warning("Using synthetic data for disjoint hospital partitions.")
        rng = np.random.RandomState(42)
        n_total = 200
        
        # Generate realistic medical data
        X_raw = np.zeros((n_total, 13))
        X_raw[:, 0] = np.random.randint(30, 80, n_total)           # age: 30-79
        X_raw[:, 1] = np.random.randint(0, 2, n_total).astype(float)   # sex: 0 or 1
        X_raw[:, 2] = np.random.randint(0, 4, n_total).astype(float)   # cp: 0-3 (chest pain type)
        X_raw[:, 3] = np.random.randint(90, 200, n_total).astype(float)  # trestbps: 90-199 mmHg
        X_raw[:, 4] = np.random.randint(120, 400, n_total).astype(float)  # chol: 120-399 mg/dL
        X_raw[:, 5] = np.random.randint(0, 2, n_total).astype(float)   # fbs: 0 or 1
        X_raw[:, 6] = np.random.randint(0, 3, n_total).astype(float)   # restecg: 0-2
        X_raw[:, 7] = np.random.randint(60, 200, n_total).astype(float)  # thalach: 60-199 bpm
        X_raw[:, 8] = np.random.randint(0, 2, n_total).astype(float)   # exang: 0 or 1
        X_raw[:, 9] = np.round(np.random.uniform(0, 7, n_total), 1)   # oldpeak: 0-7 (rounded to 1 decimal)
        X_raw[:, 10] = np.random.randint(0, 3, n_total).astype(float)  # slope: 0-2
        X_raw[:, 11] = np.random.randint(0, 4, n_total).astype(float)  # ca: 0-3 (vessels)
        X_raw[:, 12] = np.random.choice([3, 6, 7], n_total).astype(float)  # thal: 3, 6, or 7
        
        y = rng.randint(0, 2, n_total)
    else:
        X_raw, y = result
        n_total = len(X_raw)

    rng = np.random.RandomState(42)
    perm = rng.permutation(n_total)
    K = len(hospital_ids)
    stripes = [perm[i::K] for i in range(K)]

    for stripe_idx, hospital_id in enumerate(hospital_ids):
        path = _hospital_csv_path(hospital_id)
        if os.path.exists(path) and not force:
            logger.info(f"Keep existing {path}")
            continue
        idx = stripes[stripe_idx]
        if len(idx) == 0:
            logger.warning(f"No samples allocated for {hospital_id}; skipping write.")
            continue
        X_h = X_raw[idx]
        y_h = y[idx]
        df_h = pd.DataFrame(
            {FEATURE_COLS[i]: X_h[:, i] for i in range(13)}
        )
        df_h["result"] = y_h
        df_h.to_csv(path, index=False)
        logger.info(f"Wrote disjoint split for {hospital_id}: {len(df_h)} samples -> {path}")


def partition_bootstrap_on_startup(hospital_ids: list[str]) -> None:
    """Called from API lifespan: rebuild all splits if FL_FORCE_PARTITION=1, else fill gaps."""
    force = os.environ.get("FL_FORCE_PARTITION") == "1"
    materialize_disjoint_hospital_csvs(hospital_ids, force=force)