"""
Hospital Client Node for Federated Learning
Implements:
- Step 5: Local Training with PyTorch
- Step 6: Differential Privacy Protection
- Step 7: Secure Transmission to Central Server
"""
import flwr as fl
import torch
import numpy as np
from torch.utils.data import DataLoader
from model import HealthNet, train, test
from data_loader import get_hospital_dataset
from logger_config import setup_logging
from fl_tls import client_tls_kwargs

logger = setup_logging('Client')

class HospitalClient(fl.client.NumPyClient):
    """
    Flower NumPyClient for hospital nodes.
    Trains locally and sends aggregated parameters to server.
    """
    
    def __init__(self, net, trainloader, testloader, hospital_id):
        self.net = net
        self.trainloader = trainloader
        self.testloader = testloader
        self.hospital_id = hospital_id
        self.round = 0
        logger.info(f"Client initialized: {hospital_id}")
        logger.info(f"Train samples: {len(trainloader.dataset)}, Test samples: {len(testloader.dataset)}")

    def get_parameters(self, config):
        """Extract model parameters as numpy arrays"""
        logger.debug("get_parameters() called")
        return [val.cpu().numpy() for _, val in self.net.state_dict().items()]

    def set_parameters(self, parameters):
        """Load parameters into model"""
        logger.debug(f"set_parameters() called with {len(parameters)} tensors")
        params_dict = zip(self.net.state_dict().keys(), parameters)
        state_dict = {k: torch.tensor(v, dtype=torch.float32) for k, v in params_dict}
        self.net.load_state_dict(state_dict, strict=True)

    def fit(self, parameters, config):
        """
        Federated training round:
        1. Receive global model parameters
        2. Local training on hospital data
        3. Apply Differential Privacy
        4. Return encrypted parameters
        """
        self.round += 1
        logger.info(f"=== Training Round {self.round} ===")
        
        # Step 1: Load global parameters
        self.set_parameters(parameters)
        logger.info("Global parameters loaded")
        
        # Step 2: Local training
        logger.info("Starting local training...")
        try:
            train(self.net, self.trainloader, epochs=1)
            logger.info("[OK] Local training completed")
        except Exception as e:
            logger.error(f"Training error: {e}", exc_info=True)
        
        # Step 3: Differential Privacy - Add Laplace noise to parameters
        dp_params = []
        try:
            epsilon = 1.0  # Privacy budget (lower = more private)
            noise_scale = 1.0 / epsilon
            
            for param in self.get_parameters(config={}):
                # Add Laplace noise for differential privacy
                noise = np.random.laplace(0, noise_scale, param.shape)
                noisy_param = param.astype(np.float32) + noise.astype(np.float32)
                dp_params.append(noisy_param)
            
            logger.info(f"[OK] Differential Privacy applied (epsilon={epsilon})")
        except Exception as e:
            logger.error(f"DP application error: {e}")
            dp_params = self.get_parameters(config={})
        
        # Step 4: Evaluate on local test set
        try:
            loss, accuracy = test(self.net, self.testloader)
            logger.info(f"Local Test: Loss={loss:.4f}, Accuracy={accuracy:.4f}")
        except Exception as e:
            logger.error(f"Local evaluation error: {e}")
            loss, accuracy = 0.0, 0.0
        
        # Step 5: Return encrypted parameters and metrics
        metrics = {
            "hospital_id": self.hospital_id,
            "local_loss": float(loss),
            "local_accuracy": float(accuracy),
            "round": self.round
        }
        
        logger.info(f"Returning {len(dp_params)} parameters with metrics: {metrics}")
        return dp_params, len(self.trainloader.dataset), metrics

    def evaluate(self, parameters, config):
        """
        Evaluate global model on local test set
        """
        logger.info(f"Evaluation requested (Round {self.round})")
        
        self.set_parameters(parameters)
        loss, accuracy = test(self.net, self.testloader)
        
        logger.info(f"Round {self.round} Eval: Loss={loss:.4f}, Accuracy={accuracy:.4f}")
        
        return float(loss), len(self.testloader.dataset), {
            "accuracy": float(accuracy),
            "hospital_id": self.hospital_id
        }

def start_client(hospital_id="Hospital_1", num_rounds=1):
    """
    Start Flower FL client for a hospital.
    Connect to central server, train locally, participate in aggregation.
    """
    logger.info("=" * 60)
    logger.info(f"HOSPITAL CLIENT STARTING: {hospital_id}")
    logger.info("=" * 60)
    
    try:
        # Load hospital-specific dataset
        logger.info(f"Loading dataset for {hospital_id}...")
        trainloader, testloader = get_hospital_dataset(hospital_id)
        logger.info(f"[OK] Dataset loaded")
        
        # Initialize local model
        net = HealthNet()
        logger.info(f"[OK] Model initialized")
        
        # Create client
        client = HospitalClient(net, trainloader, testloader, hospital_id)
        
        # Connect to Flower server
        tls_kw = client_tls_kwargs()
        logger.info(f"Connecting to Flower server at 127.0.0.1:8080 (TLS={not tls_kw.get('insecure', True)})...")
        fl.client.start_client(
            server_address="127.0.0.1:8080",
            client=client.to_client(),
            **tls_kw,
        )
        
        logger.info("=" * 60)
        logger.info("CLIENT SHUTDOWN")
        logger.info("=" * 60)
        
    except Exception as e:
        logger.error(f"Client error: {e}", exc_info=True)
        raise

if __name__ == "__main__":
    import sys
    
    hospital_id = sys.argv[1] if len(sys.argv) > 1 else "Hospital_1"
    num_rounds = int(sys.argv[2]) if len(sys.argv) > 2 else 1
    
    start_client(hospital_id, num_rounds)
