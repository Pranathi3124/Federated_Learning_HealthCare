"""
Federated Learning Central Aggregation Server
Implements FedAvg algorithm for secure global model aggregation
"""
import flwr as fl
import torch
import os
from model import HealthNet
from logger_config import setup_logging
from fl_config import federated_hospital_count
from fl_tls import load_server_certificate_tuple

logger = setup_logging('Server')

class SaveModelStrategy(fl.server.strategy.FedAvg):
    """
    Custom FedAvg strategyUm that saves the global model after aggregation.
    Implements Steps 8-9: Federated Aggregation & Model Redistribution
    """
    
    def aggregate_fit(self, server_round, results, failures):
        """
        Aggregate model weights from all hospital clients.
        Save the aggregated global model.
        """
        logger.info(f"--- Aggregation Round {server_round} ---")
        logger.info(f"Received {len(results)} client updates, {len(failures)} failures")
        
        # Call parent FedAvg aggregation
        aggregated_parameters, aggregated_metrics = super().aggregate_fit(
            server_round, results, failures
        )
        
        if aggregated_parameters is not None:
            logger.info(f"Aggregated parameters type: {type(aggregated_parameters)}")
            logger.info(f"Aggregated parameters tensors count: {len(aggregated_parameters.tensors) if hasattr(aggregated_parameters, 'tensors') else 'N/A'}")
            
            # Convert aggregated parameters to model state dict
            net = HealthNet()
            logger.info(f"Model state dict keys: {list(net.state_dict().keys())}")
            
            try:
                # Convert Flower Parameters to numpy arrays, then to PyTorch tensors
                param_arrays = fl.common.parameters_to_ndarrays(aggregated_parameters)
                params_dict = zip(net.state_dict().keys(), param_arrays)
                state_dict = {k: torch.tensor(v, dtype=torch.float32) for k, v in params_dict}
                
                logger.info(f"Converted state dict keys: {list(state_dict.keys())}")
                logger.info(f"Sample parameter shape: {state_dict[list(state_dict.keys())[0]].shape}")
                
                net.load_state_dict(state_dict, strict=True)
                torch.save(net.state_dict(), 'global_model.pth')
                logger.info(f"[OK] Global model saved (Round {server_round})")
                
                # Verify file was created
                import os
                if os.path.exists('global_model.pth'):
                    logger.info(f"[OK] File global_model.pth exists on disk")
                else:
                    logger.error(f"[FAIL] File global_model.pth NOT found on disk")
                    
            except Exception as e:
                logger.error(f"Failed to save model: {e}")
                logger.error(f"Exception type: {type(e)}")
                import traceback
                logger.error(f"Traceback: {traceback.format_exc()}")
        else:
            logger.warning(f"No aggregated parameters to save (Round {server_round})")
        
        logger.info(f"Aggregation metrics: {aggregated_metrics}")
        return aggregated_parameters, aggregated_metrics

def start_server(num_rounds=3, min_clients=None):
    """
    Start Flower FL server with FedAvg strategy.
    
    Args:
        num_rounds: Number of federated training rounds
        min_clients: Clients required per round (default: federated network size from fl_config)
    """
    if min_clients is None:
        min_clients = federated_hospital_count()
    logger.info("=" * 60)
    logger.info("FEDERATED LEARNING SERVER STARTING")
    logger.info("=" * 60)
    logger.info(f"Configuration: {num_rounds} rounds, min {min_clients} clients")
    
    strategy = SaveModelStrategy(
        fraction_fit=1.0,           # Sample 100% of available clients
        fraction_evaluate=1.0,      # Evaluate on 100% of clients
        min_fit_clients=min_clients,
        min_evaluate_clients=min_clients,
        min_available_clients=min_clients,
        initial_parameters=None     # Init from first client
    )
    
    certs = load_server_certificate_tuple()
    if certs is not None:
        logger.info("Flower server: TLS enabled on 0.0.0.0:8080 (gRPC over TLS)")
    else:
        logger.warning("Flower server: insecure gRPC on 0.0.0.0:8080")
    logger.info("Waiting for hospital clients to connect...")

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
    import sys
    import time

    num_rounds = int(sys.argv[1]) if len(sys.argv) > 1 else 3
    min_clients = int(sys.argv[2]) if len(sys.argv) > 2 else federated_hospital_count()

    # Flower stops listening after num_rounds. Loop so each new Predict (new client run) can connect
    # without manually restarting this process.
    try:
        while True:
            start_server(num_rounds=num_rounds, min_clients=min_clients)
            logger.info("Round batch finished. Restarting listener for the next FL cycle (Ctrl+C to quit).")
            time.sleep(0.5)
    except KeyboardInterrupt:
        logger.info("Server stopped by user.")
