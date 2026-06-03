variable "kubeconfig_path" {
  type        = string
  description = "Path to the kubeconfig file for cluster connection"
  default     = "~/.kube/config"
}

variable "kubeconfig_context" {
  type        = string
  description = "Kubernetes context to target (e.g. minikube, kind-kind)"
  default     = "minikube"
}

variable "app_namespace" {
  type        = string
  description = "Namespace where our core microservices will be deployed"
  default     = "devops-app"
}

variable "monitoring_namespace" {
  type        = string
  description = "Namespace for Prometheus and Grafana stack"
  default     = "monitoring"
}

variable "nginx_ingress_version" {
  type        = string
  description = "Chart version for NGINX Ingress Controller"
  default     = "4.10.1"
}

variable "kube_prometheus_stack_version" {
  type        = string
  description = "Chart version for Prometheus and Grafana Kube-Prometheus stack"
  default     = "58.2.2"
}
