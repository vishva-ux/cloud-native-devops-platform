# Deployment Guide: Enterprise-Grade Cloud-Native DevOps Platform

This guide outlines the step-by-step instructions to initialize, build, and deploy the entire platform stack on a local machine.

---

## 📋 Prerequisites

Ensure your machine has the following tools installed:

1. **Docker Desktop** (Make sure the application is active)
2. **Homebrew** (macOS Package Manager)
3. **Terraform** CLI (`brew install hashicorp/tap/terraform` or `brew install opentofu`)
4. **Minikube** (`brew install minikube`)
5. **Kubectl** (`brew install kubernetes-cli`)
6. **Istioctl** (`brew install istioctl`)

---

## 🛠️ Step-by-Step Deployment

### Step 1: Run Local Dev Environment (Optional)
If you want to test the application stack rapidly in Docker without spinning up a Kubernetes cluster, run the following from the root directory:
```bash
docker compose up --build
```
* **React Dashboard**: `http://localhost:3000`
* **FastAPI Docs**: `http://localhost:8000/docs`
* **Prometheus Metrics**: `http://localhost:8000/metrics`

*Note: User auth admin credentials are `admin` / `adminpassword`.*

---

### Step 2: Bootstrap Minikube Cluster
Spin up a local Kubernetes cluster optimized with 3GB memory (fitting Docker Desktop allocations):
```bash
minikube start --driver=docker --memory=3000 --cpus=2
```
Enable the Kubernetes resource metrics server (required for Horizontal Pod Autoscaling):
```bash
minikube addons enable metrics-server
```

---

### Step 3: Deploy Core Infrastructure via Terraform
Initialize Terraform, install required providers, and provision namespaces, the Ingress Controller, and Prometheus/Grafana:
```bash
cd terraform/
terraform init
terraform apply -auto-approve
cd ..
```
*Verification*: Ensure namespaces `devops-app` and `monitoring` are active:
```bash
kubectl get ns
```

---

### Step 4: Install Istio Service Mesh
Install the Istio control plane and gateways using the pre-configured `demo` profile:
```bash
istioctl install --set profile=demo -y
```
*Verification*: Ensure `istiod` and Ingress Gateway pods are running in `istio-system`:
```bash
kubectl get pods -n istio-system
```

---

### Step 5: Build Container Images inside Minikube
Switch your shell's Docker environment to build images directly inside Minikube's local registry cache:
```bash
eval $(minikube -p minikube docker-env)
```
Compile the multi-stage images:
```bash
docker build -t cloud-native-devops-backend:latest ./app/backend
docker build -t cloud-native-devops-frontend:latest ./app/frontend
```

---

### Step 6: Deploy Workloads & Enforce Security Policies
Apply core workloads, mTLS boundaries, gateways, and Canary weights:
```bash
# Apply Deployments (Postgres, v1 & v2 Backends, Frontend)
kubectl apply -f ./k8s/base/postgres.yaml
kubectl apply -f ./k8s/base/backend.yaml
kubectl apply -f ./k8s/base/backend-v2.yaml
kubectl apply -f ./k8s/base/frontend.yaml

# Apply Outer boundary Ingress (hosted in istio-system namespace)
kubectl apply -f ./k8s/base/ingress.yaml

# Apply Strict mTLS boundary Policy
kubectl apply -f ./k8s/istio/peer-authentication.yaml

# Apply Istio routing, Destination Subsets, and Canary Traffic Splits
kubectl apply -f ./k8s/istio/gateway.yaml
kubectl apply -f ./k8s/istio/destination-rule.yaml
kubectl apply -f ./k8s/istio/traffic-split.yaml

# Apply Custom Prometheus Alerts & scraping rules
kubectl apply -f ./k8s/monitoring/prometheus-rules.yaml
kubectl apply -f ./k8s/monitoring/servicemonitor.yaml
```

---

### Step 7: Verify Deployments
Ensure all workloads in the application namespace are `2/2` (App container + Envoy sidecar) and `Running`:
```bash
kubectl get pods -n devops-app
```

Verify that the Horizontal Pod Autoscaler is loaded:
```bash
kubectl get hpa -n devops-app
```

---

### Step 8: Access the Dashboards (macOS Port-Forwarding)
Due to macOS Docker networking limitations, `minikube ip` is not directly reachable on host ports. Establish the following port-forwarding sessions:

1. **Access React Frontend**:
   ```bash
   kubectl port-forward -n devops-app svc/react-frontend-service 3000:80
   ```
   Open `http://localhost:3000` in your browser.

2. **Access FastAPI API Docs**:
   ```bash
   kubectl port-forward -n devops-app svc/fastapi-backend-service 8000:8000
   ```
   Open `http://localhost:8000/docs` to test CRUD endpoints.

3. **Access Grafana Observability Dashboards**:
   ```bash
   kubectl port-forward -n monitoring svc/prometheus-stack-grafana 3001:80
   ```
   Open `http://localhost:3001` (User: `admin` | Password: `adminpassword`).
