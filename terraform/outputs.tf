output "app_namespace" {
  value       = kubernetes_namespace.app.metadata[0].name
  description = "The namespace allocated for core microservices"
}

output "monitoring_namespace" {
  value       = kubernetes_namespace.monitoring.metadata[0].name
  description = "The namespace allocated for telemetry systems"
}

output "nginx_status" {
  value       = helm_release.nginx_ingress.status
  description = "Release status of the NGINX Ingress controller"
}

output "prometheus_stack_status" {
  value       = helm_release.prometheus_stack.status
  description = "Release status of the Prometheus/Grafana stack"
}

output "grafana_access_guide" {
  value       = "Grafana is exposed inside your cluster. On Minikube, access it via: http://<minikube-ip>:32000 (username: admin, password: adminpassword). Alternatively, run: kubectl port-forward -n monitoring svc/prometheus-stack-grafana 3001:80"
  description = "Access guide for Grafana dashboard"
}
