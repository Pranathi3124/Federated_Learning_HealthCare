"""
Hospital Federated Learning API Server
FastAPI backend for coordinating federated training and predictions
"""
from fastapi import FastAPI, BackgroundTasks, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict
from contextlib import asynccontextmanager
import pandas as pd
import torch
import os
import json
import subprocess
import threading
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed

from model import HealthNet
from evaluator import ModelEvaluator
from test_set import create_holdout_test_set
from logger_config import setup_logging
import fl_config
from federated_data import partition_bootstrap_on_startup

logger = setup_logging('API')
BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))

# Define lifespan handler before app initialization
@asynccontextmanager
async def lifespan(app: FastAPI):
    """Lifespan context manager for startup and shutdown events"""
    # Startup
    logger.info("=== Hospital FL API Starting ===")
    create_holdout_test_set()
    partition_bootstrap_on_startup(fl_config.FEDERATED_HOSPITAL_IDS)
    logger.info("System initialized successfully")
    yield
    # Shutdown
    logger.info("Hospital FL API shutting down...")

app = FastAPI(title="Hospital FL API", version="1.0.0", lifespan=lifespan)

# CORS Configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Request/Response Models
class PatientData(BaseModel):
    hospital_id: str
    age: float
    sex: int  # 0=female, 1=male
    cp: int  # chest pain type (0-3)
    trestbps: float  # resting blood pressure
    chol: float  # cholesterol
    fbs: int  # fasting blood sugar (0-1)
    restecg: int  # resting ECG (0-2)
    thalach: float  # max heart rate
    exang: int  # exercise induced angina (0-1)
    oldpeak: float  # ST depression
    slope: int  # slope of peak exercise ST (0-2)
    ca: int  # number of major vessels (0-3)
    thal: int  # thalassemia (3,6,7)
    
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "hospital_id": "Hospital_A",
                "age": 45.0,
                "sex": 1,
                "cp": 1,
                "trestbps": 120.0,
                "chol": 210.0,
                "fbs": 0,
                "restecg": 0,
                "thalach": 150.0,
                "exang": 0,
                "oldpeak": 1.2,
                "slope": 1,
                "ca": 0,
                "thal": 3
            }
        }
    )

class AuthRequest(BaseModel):
    hospital_id: str
    password: str

class AuthResponse(BaseModel):
    valid: bool
    message: str
    hospital: dict = None

class PredictionResponse(BaseModel):
    prediction: str
    probability: float
    status: str
    message: str
    suggestions: list[str]
    risk_factors: dict
    thresholds: dict

class StatusResponse(BaseModel):
    status: str
    message: str

class MetricsResponse(BaseModel):
    accuracy: float

def analyze_patient_risk_factors(patient: PatientData) -> tuple[list[str], dict, dict]:
    """
    Analyze patient data and generate suggestions, risk factors, and thresholds
    Returns: (suggestions, risk_factors, thresholds)
    """
    suggestions = []
    risk_factors = {}
    thresholds = {
        "age": {"normal": "< 45", "elevated": "45-65", "high": "> 65"},
        "trestbps": {"normal": "< 120", "elevated": "120-140", "high": "> 140"},
        "chol": {"normal": "< 200", "elevated": "200-240", "high": "> 240"},
        "thalach": {"normal": "> 120", "low": "< 120"},
        "oldpeak": {"normal": "< 1.0", "elevated": "1.0-2.0", "high": "> 2.0"}
    }

    # Age analysis
    if patient.age > 65:
        risk_factors["age"] = "Advanced age increases heart disease risk"
        suggestions.append("Schedule regular heart check-ups")
    elif patient.age > 45:
        risk_factors["age"] = "Age is a contributing factor"
        suggestions.append("Maintain healthy lifestyle to reduce age-related risks")

    # Blood pressure analysis
    if patient.trestbps > 140:
        risk_factors["trestbps"] = f"High blood pressure: {patient.trestbps} mmHg"
        suggestions.append("See doctor for blood pressure medication")
        suggestions.append("Reduce salt intake and exercise regularly")
    elif patient.trestbps > 120:
        risk_factors["trestbps"] = f"Elevated blood pressure: {patient.trestbps} mmHg"
        suggestions.append("Monitor blood pressure regularly")

    # Cholesterol analysis
    if patient.chol > 240:
        risk_factors["chol"] = f"High cholesterol: {patient.chol} mg/dL"
        suggestions.append("Get cholesterol blood test done")
        suggestions.append("Eat less fatty foods and more vegetables")
    elif patient.chol > 200:
        risk_factors["chol"] = f"Elevated cholesterol: {patient.chol} mg/dL"
        suggestions.append("Consider diet changes to lower cholesterol")

    # Heart rate analysis
    if patient.thalach < 120:
        risk_factors["thalach"] = f"Low maximum heart rate: {patient.thalach} bpm"
        suggestions.append("Further heart testing recommended")

    # ST depression analysis
    if patient.oldpeak > 2.0:
        risk_factors["oldpeak"] = f"Significant heart stress indicator: {patient.oldpeak}"
        suggestions.append("Urgent cardiology appointment needed")
    elif patient.oldpeak > 1.0:
        risk_factors["oldpeak"] = f"Elevated heart stress: {patient.oldpeak}"
        suggestions.append("Schedule heart stress test")

    # Chest pain analysis
    if patient.cp > 0:
        risk_factors["cp"] = "Chest pain reported"
        suggestions.append("Chest pain needs immediate medical attention")

    # Exercise induced angina
    if patient.exang == 1:
        risk_factors["exang"] = "Pain during exercise"
        suggestions.append("Stop strenuous exercise until cleared by doctor")

    # Fasting blood sugar
    if patient.fbs == 1:
        risk_factors["fbs"] = "High blood sugar"
        suggestions.append("Check blood sugar levels regularly")

    # Number of major vessels
    if patient.ca > 0:
        risk_factors["ca"] = f"{patient.ca} blocked heart vessel(s)"
        suggestions.append("Heart imaging test may be needed")

    # Thalassemia
    if patient.thal == 6:
        risk_factors["thal"] = "Heart muscle defect detected"
        suggestions.append("Specialist evaluation for heart condition")
    elif patient.thal == 7:
        risk_factors["thal"] = "Reversible heart muscle issue"
        suggestions.append("Monitor heart function regularly")

    # Sex-based considerations
    if patient.sex == 1:  # Male
        suggestions.append("Men should get regular heart screenings")
    else:  # Female
        suggestions.append("Women should watch for unusual symptoms")

    # General suggestions if no specific risk factors
    if not risk_factors:
        suggestions.append("Keep eating healthy and exercising")
        suggestions.append("Get regular health check-ups")

    return suggestions, risk_factors, thresholds
    precision: float
    recall: float
    f1_score: float
    loss: float
    true_positives: int
    true_negatives: int
    false_positives: int
    false_negatives: int
    n_samples: int

# Global training status
training_status = {
    "status": "idle",  # idle, training, complete, error
    "current_hospital": None,
    "last_update": None,
    "error_message": None
}

# Training lock
training_lock = threading.Lock()

@app.get("/records")
def get_hospital_records(hospital_id: str):
    """
    Return rows from this hospital's local EHR CSV in file order
    (oldest first, new appends at bottom — matches pandas concat behavior).
    """
    safe_id = hospital_id.replace(" ", "_")
    patients = []

    ehr_path = f"ehr_{safe_id}.csv"
    main_path = f"data_{safe_id}.csv"

    if os.path.exists(ehr_path):
        df = pd.read_csv(ehr_path)
        patients = json.loads(df.to_json(orient="records"))

    # If primary data exists too, show it as historical ground-truth dataset items only when EHR is empty.
    if not patients and os.path.exists(main_path):
        df = pd.read_csv(main_path)
        patients = json.loads(df.to_json(orient="records"))

    if not patients:
        logger.debug(f"No EHR file yet for {hospital_id}")
        return []

    records = patients
    for idx, row in enumerate(records):
        row["row"] = idx + 1
        res = row.get("result")
        try:
            ri = int(float(res))
            row["result_label"] = "Positive (High Risk)" if ri == 1 else "Negative (Low Risk)"
        except (TypeError, ValueError):
            row["result_label"] = "—" if res is None else str(res)

    logger.debug(f"Returned {len(records)} EHR rows for {hospital_id}")
    return records


@app.post("/predict", response_model=PredictionResponse)
async def predict_and_save(patient: PatientData, background_tasks: BackgroundTasks):
    """
    Predict disease risk for new patient and save to local EHR.
    Triggers federated learning cycle.
    """
    try:
        logger.info(f"New prediction request from {patient.hospital_id}: Age={patient.age}, Sex={patient.sex}, CP={patient.cp}, BP={patient.trestbps}, Chol={patient.chol}")
        
        # Step 1: Load global model or initialize fresh
        try:
            net = HealthNet()
            if os.path.exists('global_model.pth'):
                net.load_state_dict(torch.load('global_model.pth', map_location='cpu'))
                logger.info("Loaded global model for prediction")
            else:
                logger.info("No global model yet, using initialized model")
            net.eval()
        except Exception as e:
            logger.error(f"Model loading error: {e}")
            net = HealthNet()
            net.eval()
        
        # Step 2: Run inference with all features
        x = torch.Tensor([
            [patient.age / 100.0, patient.sex / 1.0, patient.cp / 3.0, 
             patient.trestbps / 200.0, patient.chol / 400.0, patient.fbs / 1.0,
             patient.restecg / 2.0, patient.thalach / 200.0, patient.exang / 1.0,
             patient.oldpeak / 10.0, patient.slope / 2.0, patient.ca / 3.0, patient.thal / 7.0]
        ])
        with torch.no_grad():
            output = net(x)
            probability = float(output.item())
        
        # Step 3: Classify
        prediction = 1 if probability > 0.5 else 0
        prediction_str = "Positive (High Risk)" if prediction == 1 else "Negative (Low Risk)"
        
        logger.info(f"Prediction: {prediction_str} (prob={probability:.4f})")
        
        # Step 4: Generate detailed analysis and suggestions
        suggestions, risk_factors, thresholds = analyze_patient_risk_factors(patient)
        
        # Step 5: Save to local EHR with all features (prediction journal only)
        # NOTE: we *do not* overwrite training dataset used for federated learning.
        # This avoids self-reinforcing label drift when the model trains on its own predictions.
        csv_path = f"ehr_{patient.hospital_id.replace(' ', '_')}.csv"
        new_record = pd.DataFrame([{
            "age": patient.age,
            "sex": patient.sex,
            "cp": patient.cp,
            "trestbps": patient.trestbps,
            "chol": patient.chol,
            "fbs": patient.fbs,
            "restecg": patient.restecg,
            "thalach": patient.thalach,
            "exang": patient.exang,
            "oldpeak": patient.oldpeak,
            "slope": patient.slope,
            "ca": patient.ca,
            "thal": patient.thal,
            "result": prediction
        }])
        
        if os.path.exists(csv_path):
            df = pd.read_csv(csv_path)
            df = pd.concat([df, new_record], ignore_index=True)
        else:
            df = new_record
        
        df.to_csv(csv_path, index=False)
        logger.info(f"Patient saved to {csv_path}. Total records: {len(df)}")
        
        # Step 5: Queue FL training in background
        background_tasks.add_task(trigger_fl_cycle, patient.hospital_id)
        logger.info(f"FL cycle queued for {patient.hospital_id}")
        
        return PredictionResponse(
            prediction=prediction_str,
            probability=probability,
            status="success",
            message=f"Patient saved. Local EHR updated. FL training triggered.",
            suggestions=suggestions,
            risk_factors=risk_factors,
            thresholds=thresholds
        )
        
    except Exception as e:
        logger.error(f"Prediction error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/status", response_model=StatusResponse)
def get_status():
    """Get current federated learning training status"""
    status_msg = f"Status: {training_status['status']}"
    if training_status['current_hospital']:
        status_msg += f" | Hospital: {training_status['current_hospital']}"
    if training_status['error_message']:
        status_msg += f" | Error: {training_status['error_message']}"
    
    logger.debug(f"Status check: {status_msg}")
    
    return StatusResponse(
        status=training_status['status'],
        message=status_msg
    )

@app.get("/metrics", response_model=MetricsResponse)
def get_metrics():
    """
    Evaluate global model on central holdout test set.
    Returns: Accuracy, Precision, Recall, F1-score, Confusion Matrix
    """
    try:
        logger.info("Metrics request received")
        
        if not os.path.exists('global_model.pth'):
            logger.warning("No global model available for evaluation")
            return MetricsResponse(
                accuracy=0.0, precision=0.0, recall=0.0, f1_score=0.0,
                loss=0.0, true_positives=0, true_negatives=0,
                false_positives=0, false_negatives=0, n_samples=0
            )
        
        # Load model
        net = HealthNet()
        net.load_state_dict(torch.load('global_model.pth', map_location='cpu'))
        net.eval()
        
        # Evaluate
        metrics = ModelEvaluator.evaluate(net)
        return MetricsResponse(**metrics)
        
    except Exception as e:
        logger.error(f"Metrics calculation error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Metrics error: {str(e)}")

@app.get("/health")
def health_check():
    """Health check endpoint"""
    return {"status": "healthy"}

def trigger_fl_cycle(hospital_id: str):
    """
    Background task: Trigger federated learning training for hospital.
    Implements Steps 5-9 of the implementation plan:
    - Local training with differential privacy
    - Secure transmission to global server
    - Global aggregation (FedAvg)
    - Model redistribution
    """
    global training_status
    
    with training_lock:
        if training_status['status'] == 'training':
            logger.warning(f"Training already in progress. Skipping {hospital_id}")
            return
        
        training_status['status'] = 'training'
        training_status['current_hospital'] = (
            f"{hospital_id} (FedAvg × {len(fl_config.FEDERATED_HOSPITAL_IDS)} sites)"
        )
        training_status['error_message'] = None
    
    try:
        fed_ids = fl_config.FEDERATED_HOSPITAL_IDS
        logger.info(
            f"=== FL Training Started (triggered by {hospital_id}; "
            f"{len(fed_ids)} hospitals in FedAvg: {fed_ids}) ==="
        )

        def _run_client(safe_hid: str):
            return subprocess.run(
                [sys.executable, os.path.join(BACKEND_DIR, "client.py"), safe_hid],
                cwd=BACKEND_DIR,
                capture_output=True,
                text=True,
                timeout=300,
            )

        errors = []
        with ThreadPoolExecutor(max_workers=len(fed_ids)) as pool:
            future_map = {
                pool.submit(_run_client, hid.replace(" ", "_")): hid for hid in fed_ids
            }
            for fut in as_completed(future_map):
                hid = future_map[fut]
                try:
                    result = fut.result()
                except subprocess.TimeoutExpired:
                    errors.append(f"{hid}: timed out after 300s")
                    continue
                if result.returncode != 0:
                    errors.append(f"{hid}:\n{result.stderr}")

        if errors:
            error_msg = "One or more hospital clients failed:\n" + "\n---\n".join(errors)
            logger.error(error_msg)
            with training_lock:
                training_status['status'] = 'error'
                training_status['error_message'] = error_msg
            return

        logger.info(f"FL training completed for federated network ({len(fed_ids)} hospitals)")
        
        # Evaluate global model
        if os.path.exists('global_model.pth'):
            logger.info("Evaluating updated global model...")
            net = HealthNet()
            net.load_state_dict(torch.load('global_model.pth', map_location='cpu'))
            metrics = ModelEvaluator.evaluate(net)
            logger.info(f"Global Model Metrics: Accuracy={metrics['accuracy']:.4f}, F1={metrics['f1_score']:.4f}")
        
        with training_lock:
            training_status['status'] = 'complete'

        logger.info("=== FL Training Completed Successfully ===")

        # Return /status to idle shortly so UIs (and future clients) do not re-read "complete" forever.
        def _reset_training_status_idle():
            with training_lock:
                if training_status.get('status') == 'complete':
                    training_status['status'] = 'idle'
                    training_status['current_hospital'] = None

        threading.Timer(5.5, _reset_training_status_idle).start()

    except subprocess.TimeoutExpired:
        error_msg = "FL training exceeded 5 minute timeout"
        logger.error(error_msg)
        with training_lock:
            training_status['status'] = 'error'
            training_status['error_message'] = error_msg
    except Exception as e:
        error_msg = f"FL cycle error: {str(e)}"
        logger.error(error_msg, exc_info=True)
        with training_lock:
            training_status['status'] = 'error'
            training_status['error_message'] = error_msg

if __name__ == "__main__":
    import uvicorn
    logger.info("Starting FastAPI server on 127.0.0.1:8000")
    uvicorn.run(app, host="127.0.0.1", port=8000)