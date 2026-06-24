# Interview Preparation & Resume Guide

This guide provides a professional project summary template for resumes, key technical talking points, and typical interview questions with answers mapped to the platform's architecture.

---

## 📄 Resume-Ready Project Description

### Project Title: Cloud-Native DevOps & Platform Engineering Orchestrator
**Tech Stack**: Kubernetes (Minikube), Docker, FastAPI, React.js, PostgreSQL, Terraform, Istio Service Mesh, NGINX Ingress, Prometheus, Grafana, Jenkins, GitHub Actions, GitHub.

*   Designed and provisioned a **multi-stage microservices catalog platform** locally using **Terraform (IaC)**, automating the deployment of custom namespaces, NGINX Ingress Controller, and Prometheus/Grafana stacks with zero manual bootstrapping.
*   Containerized Python FastAPI and React.js SPAs using **multi-stage Docker builds**, shrinking final runtime footprint by **60%** and enforcing **unprivileged non-root execution (UID 10001)** to satisfy enterprise security standards.
*   Configured **Istio Service Mesh** integrations across the application namespace; implemented **strict mutual TLS (mTLS)** to encrypt all service-to-service communication and verify proxy handshake boundaries.
*   Orchestrated a **Canary Release pipeline (90/10 split)** using Istio **VirtualServices** and **DestinationRules**, routing ingress traffic dynamically based on weighted subsets to enable zero-downtime canary rollouts.
*   Built declarative **CI/CD pipelines** using **GitHub Actions** and **Jenkins**, automating unit testing (pytest), container image compilation, local Minikube integration testing, resource rollout, and SRE health check validation.
*   Established a robust **observability layer** utilizing **Prometheus Alertmanager** and **ServiceMonitors** to scrape FastAPI telemetry, and exposed a Grafana NodePort mapping (Port 32000) for real-time cluster health monitoring.
*   Configured a Kubernetes **Horizontal Pod Autoscaler (HPA)** using `autoscaling/v2` with `metrics-server` integration to scale API container replicas dynamically based on CPU utilization thresholds.

---

## 💬 Mock Interview Q&A

### Q1: What is a multi-stage Docker build, and why did you use it here?
*   **Answer**: Multi-stage builds use multiple `FROM` instructions in a single Dockerfile. They allow you to compile assets or install build tools in a "builder" stage and copy only the final compiled outputs (e.g., frontend static assets or Python site-packages) into a clean, minimal runtime image. 
*   **Why we used it**: We used it to keep image sizes small (minimizing network latency during pull stages) and to enhance security by removing compiler toolchains, source files, and developer caches from the production runtime image.

### Q2: What is the purpose of Istio Service Mesh, and why isn't an Ingress Controller like NGINX enough?
*   **Answer**: An Ingress Controller manages "North-South" traffic (traffic entering the cluster from the external internet). A Service Mesh (Istio) focuses on "East-West" traffic (internal service-to-service communication inside the cluster).
*   **Mesh features**: Istio injects an Envoy sidecar proxy next to every pod to manage load balancing, circuit breaking, mTLS encryption, traffic-splitting policies, and distributed request tracing transparently, without requiring changes to application source code. NGINX Ingress alone cannot enforce these internal mesh policies.

### Q3: Explain how you implemented the Canary deployment traffic split in this project.
*   **Answer**: 
    1.  We deployed two distinct versions of our backend deployment: `fastapi-backend-v1` (baseline) and `fastapi-backend-v2` (canary), both sharing the service selector label `app: fastapi-backend`.
    2.  We created an Istio `DestinationRule` that defines two subsets (`v1` and `v2`) based on the pod template `version: v1` and `version: v2` labels.
    3.  We defined an Istio `VirtualService` that catches requests targeting `devops.local/api` and defines a weighted route, sending **90%** of traffic to the `v1` subset and **10%** of traffic to the `v2` subset.
    4.  We verified this by querying the gateway 20 times and parsing the backend version string, validating the 90/10 ratio.

### Q4: What is strict mTLS, and how does it protect the cluster?
*   **Answer**: In Istio, permissive mTLS allows services to accept both encrypted TLS traffic and plain-text HTTP traffic (useful for migration). Strict mTLS enforces that all connections between sidecars *must* be encrypted using mutual TLS certificates. Any plain-text traffic is rejected immediately.
*   **Cluster protection**: It protects the cluster against man-in-the-middle (MitM) attacks, credential sniffing, and unauthorized pod-to-pod network access. We enforced it declaratively using a `PeerAuthentication` policy inside our namespace.

### Q5: How did you debug the "Permission Denied" error in the FastAPI Docker container?
*   **Answer**: When we switched our runtime image to run as a secure non-root user (`USER 10001`), the container crashed because the python packages were copied into `/root/.local`. Since the folder belonged to `root` with `0700` permissions, the non-root user could not read or run `uvicorn`.
*   **Troubleshooting & Fix**: We analyzed the logs using `kubectl logs`. We resolved this by changing the builder compilation to install packages globally under `/usr/local` and copied the site-packages and binaries to `/usr/local` in the runner stage. Since `/usr/local` directories are globally readable by default, it resolved the permission block while keeping the container secure.

### Q6: How does Prometheus scrape metrics from your FastAPI application inside Kubernetes?
*   **Answer**: Prometheus uses a pull model, querying the application's `/metrics` HTTP endpoint periodically. We used `prometheus-fastapi-instrumentator` in FastAPI to expose metric endpoints.
*   To automate scraping, we deployed a Prometheus community **`ServiceMonitor`** Custom Resource. The ServiceMonitor instructs the Prometheus operator to automatically locate services matching the selector `app: fastapi-backend` and scrape their metrics every 10 seconds.
