"""
Federated Learning Central Aggregation Server
Implements FedAvg algorithm for secure global model aggregation. Supports specific disease execution.
"""
import flwr as fl
import torch
import os
import argparse
from model import HealthNet
from data_loader import DISEASE_FEATURES
from logger_config import setup_logging
from fl_config import federated_hospital_count
from fl_tls import load_server_certificate_tuple

logger = setup_logging('Server')

class SaveModelStrategy(fl.server.strategy.FedAvg):
    """
    Custom FedAvg strategy that saves the global model after aggregation, specific to a disease.
    """
    def __init__(self, disease, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.disease = disease

    def aggregate_fit(self, server_round, results, failures):
        logger.info(f"--- Aggregation Round {server_round} for {self.disease} ---")
        
        aggregated_parameters, aggregated_metrics = super().aggregate_fit(
            server_round, results, failures
        )
        
        if aggregated_parameters is not None:
            input_dim = DISEASE_FEATURES.get(self.disease, DISEASE_FEATURES['heart'])['n_features']
            net = HealthNet(input_dim=input_dim)
            try:
                param_arrays = fl.common.parameters_to_ndarrays(aggregated_parameters)
                params_dict = zip(net.state_dict().keys(), param_arrays)
                state_dict = {k: torch.tensor(v, dtype=torch.float32) for k, v in params_dict}
                
                net.load_state_dict(state_dict, strict=True)
                
                model_name = f'global_model_{self.disease}.pth'
                torch.save(net.state_dict(), model_name)
                logger.info(f"[OK] Global model saved as {model_name} (Round {server_round})")
                    
            except Exception as e:
                logger.error(f"Failed to save model: {e}")
        else:
            logger.warning(f"No aggregated parameters to save (Round {server_round})")
        
        return aggregated_parameters, aggregated_metrics

def start_server(disease, num_rounds=3, min_clients=None):
    if min_clients is None:
        min_clients = federated_hospital_count()
    logger.info("=" * 60)
    logger.info(f"FEDERATED LEARNING SERVER STARTING FOR DISEASE: {disease.upper()}")
    logger.info("=" * 60)
    logger.info(f"Configuration: {num_rounds} rounds, min {min_clients} clients")
    
    # Check if we should initialize with existing weights
    initial_parameters = None
    model_name = f'global_model_{disease}.pth'
    if os.path.exists(model_name):
        logger.info(f"Loading existing global model weights from {model_name}")
        input_dim = DISEASE_FEATURES.get(disease, DISEASE_FEATURES['heart'])['n_features']
        net = HealthNet(input_dim=input_dim)
        net.load_state_dict(torch.load(model_name, map_location='cpu'))
        initial_parameters = fl.common.ndarrays_to_parameters([val.cpu().numpy() for _, val in net.state_dict().items()])

    strategy = SaveModelStrategy(
        disease=disease,
        fraction_fit=1.0,
        fraction_evaluate=1.0,
        min_fit_clients=min_clients,
        min_evaluate_clients=min_clients,
        min_available_clients=min_clients,
        initial_parameters=initial_parameters
    )
    
    certs = load_server_certificate_tuple()
    if certs is not None:
        logger.info("Flower server: TLS enabled on 0.0.0.0:8080")
    else:
        logger.warning("Flower server: insecure gRPC on 0.0.0.0:8080")
        
    fl.server.start_server(
        server_address="0.0.0.0:8080",
        strategy=strategy,
        config=fl.server.ServerConfig(num_rounds=num_rounds),
        certificates=certs,
    )
    
    logger.info("=" * 60)
    logger.info("SERVER SHUTDOWN")
    logger.info("=" * 60)

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="FL Server")
    parser.add_argument('--disease', type=str, default='heart', help='Disease context for FL')
    parser.add_argument('--rounds', type=int, default=3, help='Number of rounds')
    parser.add_argument('--clients', type=int, default=None, help='Minimum clients')
    
    args = parser.parse_args()
    
    start_server(disease=args.disease, num_rounds=args.rounds, min_clients=args.clients)