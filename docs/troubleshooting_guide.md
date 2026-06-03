# Troubleshooting Guide: Common DevOps & K8s Issues

This document compiles common errors encountered during local DevOps development, service mesh configuration, and SRE monitoring, along with their root causes and resolutions.

---

## 🐋 1. Docker & Minikube Connectivity

### Issue: Cannot connect to the Docker daemon
```text
ERROR: Cannot connect to the Docker daemon at unix:///Users/vishva/.docker/run/docker.sock. Is the docker daemon running?
```
* **Root Cause**: Docker Desktop application is not started or crashed on the macOS host, leaving the Docker unix socket unavailable.
* **SRE Resolution**: Start Docker Desktop on macOS. From the terminal, you can run:
  ```bash
  open -a Docker
  ```
  Wait 10–15 seconds and verify connectivity with:
  ```bash
  docker info
  ```

### Issue: Minikube fails to start due to memory exhaustion
```text
X Exiting due to MK_USAGE: Docker Desktop has only 3918MB memory but you specified 4096MB
```
* **Root Cause**: The resource configuration allotted to your Docker Desktop VM is less than the requested cluster configuration (4096MB).
* **SRE Resolution**: Re-create the cluster allocating a lower memory footprint (such as 3GB) which fits within the Docker Desktop VM limits:
  ```bash
  minikube delete
  minikube start --driver=docker --memory=3000 --cpus=2
  ```

---

## 🐍 2. Workload & Permission Crashes

### Issue: Container command fails with Permission Denied
```text
/usr/local/bin/python3.11: can't open file '/root/.local/bin/uvicorn': [Errno 13] Permission denied
```
* **Root Cause**: Dependencies were installed via `pip install --user` in the builder stage, writing packages to `/root/.local`. Since the container switches to a secure unprivileged non-root user (`USER 10001`), the container cannot read files in the root user's home folder.
* **SRE Resolution**: Refactor your `Dockerfile` to install dependencies globally (without `--user`) and copy `/usr/local/lib/python3.11/site-packages` and `/usr/local/bin` to the runner stage. Ensure the runner files belong to the application user:
  ```dockerfile
  COPY --from=builder /usr/local/lib/python3.11/site-packages /usr/local/lib/python3.11/site-packages
  COPY --from=builder /usr/local/bin /usr/local/bin
  RUN useradd -u 10001 devopsuser && chown -R devopsuser:devopsuser /app
  USER devopsuser
  ```

### Issue: Database connection failures
```text
OperationalError: (psycopg2.OperationalError) connection to server at "postgres-db-service" (10.100.x.x), port 5432 failed: Connection refused
```
* **Root Cause**: The PostgreSQL database container is starting up and not yet accepting TCP socket connections, or the service credentials inside `ConfigMaps`/`Secrets` are mismatched.
* **SRE Resolution**:
  1. Inspect Postgres container status: `kubectl get pods -n devops-app -l app=postgres-db`
  2. Read container logs: `kubectl logs -n devops-app deploy/postgres-db`
  3. Validate database environment variables inside `postgres-secrets` (base64 values must be correctly padded without newlines).
  4. Ensure your FastAPI application implements exponential backoff connection retry loops (like our `database.py`) to absorb startup delays.

---

## ⛵ 3. Istio Service Mesh & mTLS

### Issue: Connection between sidecars fails (mTLS handshake error)
* **Root Cause**: A `PeerAuthentication` policy is set to `STRICT` mode, but some client pods do not have an injected Envoy sidecar proxy, attempting plain-text HTTP connections.
* **SRE Resolution**:
  1. Verify sidecar injection status (look for `2/2` ready containers):
     ```bash
     kubectl get pods -n devops-app
     ```
  2. If showing `1/1`, ensure the namespace has the correct injection label:
     ```bash
     kubectl get ns --show-labels
     ```
  3. Apply label and trigger a rolling rollout restart to inject the proxies:
     ```bash
     kubectl label namespace devops-app istio-injection=enabled --overwrite
     kubectl rollout restart deployment -n devops-app
     ```
  4. Analyze mesh configuration errors using Istio CLI:
     ```bash
     istioctl analyze -n devops-app
     ```

---

## 📊 4. Ingress & Observability

### Issue: Terraform hangs on NGINX Ingress creation (context deadline exceeded)
* **Root Cause**: Ingress controllers are exposed as `LoadBalancer` services. Local cluster environments (like Minikube or Kind) do not have a cloud load-balancer provider to dynamically assign external IPs. As a result, the service remains `<pending>` and Terraform blocks waiting for confirmation.
* **SRE Resolution**: Configure the `helm_release` resource inside Terraform to skip the readiness check:
  ```terraform
  resource "helm_release" "nginx_ingress" {
    ...
    wait = false # Skip blocking check for LoadBalancer IP
  }
  ```

### Issue: Horizontal Pod Autoscaler (HPA) CPU metrics read `<unknown>`
* **Root Cause**: The Kubernetes `metrics-server` API aggregator is not enabled or failed to fetch compute details from the Kubelet.
* **SRE Resolution**: Enable the metrics-server addon in Minikube:
  ```bash
  minikube addons enable metrics-server
  ```
  Wait 1–2 minutes for the metrics aggregator to scrape resource usage. Confirm metrics-server is online by running:
  ```bash
  kubectl top pods -n devops-app
  ```
