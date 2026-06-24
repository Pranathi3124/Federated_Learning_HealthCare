# Federated Learning HealthCare

This is a Federated Learning application designed for the healthcare domain. It enables multiple hospitals (clients) to collaboratively train machine learning models for disease prediction (such as Heart Disease, Anaemia, and Cancer) without sharing raw, sensitive patient data with a centralized server.

## 🚀 Features
* **Privacy-Preserving Training**: Patient data never leaves the hospital's local premises. Only model parameters (weights) are exchanged using the **Flower (Flwr)** framework.
* **Multi-Disease Prediction**: Currently supports modular training for various diseases.
* **REST API & Dashboard**: A **FastAPI** backend serves the trained global models to a **React** interactive dashboard, allowing healthcare professionals to view analytics and perform global inferences.
* **Secure Communication**: Built-in TLS and encryption for secure weight aggregation.

## 🛠️ Technology Stack
* **Backend**: Python, FastAPI, Flower (Flwr), PyTorch, Pandas, Scikit-Learn
* **Frontend**: React, Vite, Tailwind CSS
* **Homomorphic Encryption / Cryptography**: TenSEAL, PyCryptodome 

## 📋 Prerequisites
* Python 3.11+
* Node.js 18+ (and npm)

## ⚙️ Setup and Installation

### 1. Backend Setup
Navigate to the backend directory and install the required Python dependencies.
```bash
cd hospital-fl-backend
pip install -r requirements.txt
```

### 2. Frontend Setup
Navigate to the frontend directory and install the required npm packages.
```bash
cd hospital-fl-app
npm install
```

## ▶️ Running the Application

To run the full federated learning lifecycle, you need to open multiple terminals.

### Step 1: Start the FL Server
The server manages the aggregation of model weights from various hospitals.
```bash
cd hospital-fl-backend
python server.py
```

### Step 2: Start the Backend API
The FastAPI application serves endpoints for the dashboard.
```bash
cd hospital-fl-backend
python api.py
```

### Step 3: Start the FL Clients (Hospitals)
Open a new terminal for **each** hospital client. (Default server config requires a minimum of 4 clients).
```bash
# Terminal A
cd hospital-fl-backend
python client.py --hospital HOSP-001

# Terminal B
cd hospital-fl-backend
python client.py --hospital HOSP-002

# Terminal C
cd hospital-fl-backend
python client.py --hospital HOSP-003

# Terminal D
cd hospital-fl-backend
python client.py --hospital HOSP-004
```

### Step 4: Start the Frontend UI
Finally, start the React application to interact with the dashboard.
```bash
cd hospital-fl-app
npm run dev
```

Visit the frontend dashboard at `http://localhost:5173` (or the URL provided by Vite).

## 🔁 Deployment (Vercel frontend + Render backend)

When deploying the frontend to Vercel and the backend to Render, set the frontend environment variable to point to your Render backend URL so the UI calls the correct API endpoints.

1. In Vercel project settings, add the following Environment Variable:

```
VITE_API_URL=https://YOUR_RENDER_BACKEND_URL.onrender.com
```

2. Re-deploy the Vercel project. The frontend will read `import.meta.env.VITE_API_URL` at build time and use it as the API base URL. A local fallback to `http://127.0.0.1:8000` remains for development.

Note: In Render, ensure your backend is reachable (public service) and set `PYTHON_VERSION=3.11.0` in Render Environment to match the project's tested Python runtime.

## 📄 License
This project is open-source.
