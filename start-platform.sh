#!/bin/bash

# ==============================================================================
# Enterprise-Grade Cloud-Native DevOps Platform - Startup Script
# ==============================================================================
# This script starts the Minikube cluster, waits for pods to be ready, and 
# establishes port-forwarding tunnels for the app, docs, and Grafana.
# ==============================================================================

set -e

GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

echo -e "${BLUE}🚀 Starting the DevOps Platform...${NC}"

# 1. Start Minikube
echo -e "${YELLOW}1. Starting Minikube Cluster...${NC}"
minikube start --driver=docker --memory=3000 --cpus=2

# Enable metrics-server for Horizontal Pod Autoscaling (HPA)
echo -e "${YELLOW}2. Enabling metrics-server addon...${NC}"
minikube addons enable metrics-server

# 2. Check if Kubernetes workloads are already deployed
# If namespaces do not exist, run Terraform and apply K8s manifests
if ! kubectl get namespace devops-app >/dev/null 2>&1; then
    echo -e "${YELLOW}3. Platform not deployed. Initializing infrastructure via Terraform...${NC}"
    cd terraform
    terraform init
    terraform apply -auto-approve
    cd ..

    echo -e "${YELLOW}4. Building Docker images directly in Minikube registry...${NC}"
    eval $(minikube -p minikube docker-env)
    docker build -t cloud-native-devops-backend:latest ./app/backend
    docker build -t cloud-native-devops-frontend:latest ./app/frontend

    echo -e "${YELLOW}5. Installing Istio Service Mesh...${NC}"
    if ! command -v istioctl &> /dev/null; then
        echo -e "${RED}Error: istioctl command line tool is not installed. Please install it using: brew install istioctl${NC}"
        exit 1
    fi
    istioctl install --set profile=demo -y

    echo -e "${YELLOW}6. Applying Kubernetes workloads & Istio routing...${NC}"
    kubectl apply -f ./k8s/base/postgres.yaml
    kubectl apply -f ./k8s/base/backend.yaml
    kubectl apply -f ./k8s/base/backend-v2.yaml
    kubectl apply -f ./k8s/base/frontend.yaml
    kubectl apply -f ./k8s/base/ingress.yaml
    kubectl apply -f ./k8s/istio/peer-authentication.yaml
    kubectl apply -f ./k8s/istio/gateway.yaml
    kubectl apply -f ./k8s/istio/destination-rule.yaml
    kubectl apply -f ./k8s/istio/traffic-split.yaml
    kubectl apply -f ./k8s/monitoring/prometheus-rules.yaml
    kubectl apply -f ./k8s/monitoring/servicemonitor.yaml
else
    echo -e "${GREEN}✓ Platform namespaces and workloads already provisioned.${NC}"
fi

# 3. Wait for Application Pods to be ready
echo -e "${YELLOW}3. Waiting for pods in 'devops-app' namespace to be ready...${NC}"
kubectl wait --namespace devops-app \
  --for=condition=ready pod \
  --selector=app=react-frontend \
  --timeout=90s || echo -e "${YELLOW}Warning: Frontend pods taking longer to start. Continuing...${NC}"

# 4. Terminate any stale port forwards
echo -e "${YELLOW}4. Cleaning up old port-forwards...${NC}"
killall kubectl >/dev/null 2>&1 || true

# 5. Establish Port Forwards in background
echo -e "${YELLOW}5. Establishing background port-forwarding sessions...${NC}"

echo -e "${BLUE}→ Port-forwarding React Frontend (Port 3000)${NC}"
kubectl port-forward -n devops-app svc/react-frontend-service 3000:80 > /tmp/pf_frontend.log 2>&1 &

echo -e "${BLUE}→ Port-forwarding FastAPI Backend (Port 8000)${NC}"
kubectl port-forward -n devops-app svc/fastapi-backend-service 8000:8000 > /tmp/pf_backend.log 2>&1 &

echo -e "${BLUE}→ Port-forwarding Grafana Dashboard (Port 3001)${NC}"
kubectl port-forward -n monitoring svc/prometheus-stack-grafana 3001:80 > /tmp/pf_grafana.log 2>&1 &

echo -e "${BLUE}→ Port-forwarding Istio Ingress Gateway (Port 8085)${NC}"
kubectl port-forward -n istio-system svc/istio-ingressgateway 8085:80 > /tmp/pf_ingress.log 2>&1 &

# Sleep briefly to let connection establish
sleep 3

echo -e "\n${GREEN}🚀 ======================================================== 🚀${NC}"
echo -e "${GREEN}   DevOps Platform is ONLINE and ready!${NC}"
echo -e "${GREEN}🚀 ======================================================== 🚀${NC}\n"

echo -e "Access the services in your browser using these links:"
echo -e "👉 ${BLUE}React Frontend Dashboard:${NC} http://localhost:3000  (Credentials: admin / adminpassword)"
echo -e "👉 ${BLUE}FastAPI Swagger Docs:${NC}    http://localhost:8000/docs"
echo -e "👉 ${BLUE}Grafana Observability:${NC}   http://localhost:3001  (Credentials: admin / adminpassword)"
echo -e "👉 ${BLUE}Istio Ingress (Canary):${NC}  http://localhost:8085/health (Host header: devops.local)\n"

echo -e "To stop the project at any time, run: ${YELLOW}./stop-platform.sh${NC}\n"
