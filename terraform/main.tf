terraform {
  required_version = ">= 1.5.0"
  
  required_providers {
    kubernetes = {
      source  = "hashicorp/kubernetes"
      version = "~> 2.30.0"
    }
    helm = {
      source  = "hashicorp/helm"
      version = "~> 2.13.0"
    }
  }
}

# Provider Setup
provider "kubernetes" {
  config_path    = var.kubeconfig_path
  config_context = var.kubeconfig_context
}

provider "helm" {
  kubernetes {
    config_path    = var.kubeconfig_path
    config_context = var.kubeconfig_context
  }
}

# ==========================================
# Kubernetes Namespaces
# ==========================================
resource "kubernetes_namespace" "app" {
  metadata {
    name = var.app_namespace
    labels = {
      # This label triggers auto-injection of Istio sidecars (for Phase 5)
      "istio-injection" = "enabled"
    }
  }
}

resource "kubernetes_namespace" "monitoring" {
  metadata {
    name = var.monitoring_namespace
  }
}

# ==========================================
# NGINX Ingress Controller Helm Release
# ==========================================
resource "helm_release" "nginx_ingress" {
  name             = "nginx-ingress"
  repository       = "https://kubernetes.github.io/ingress-nginx"
  chart            = "ingress-nginx"
  version          = var.nginx_ingress_version
  namespace        = "kube-system" # Ingress controller is typically hosted globally
  create_namespace = false
  wait             = false         # Do not wait for LoadBalancer external IP allocation on local clusters!

  # Optimize ingress settings for local dev running
  set {
    name  = "controller.service.type"
    value = "LoadBalancer"
  }

  set {
    name  = "controller.metrics.enabled"
    value = "true"
  }

  set {
    name  = "controller.metrics.serviceMonitor.enabled"
    value = "false" # Keep simple without requiring CRD pre-checks
  }
}

# ==========================================
# Kube-Prometheus-Stack (Prometheus + Grafana)
# ==========================================
resource "helm_release" "prometheus_stack" {
  name             = "prometheus-stack"
  repository       = "https://prometheus-community.github.io/helm-charts"
  chart            = "kube-prometheus-stack"
  version          = var.kube_prometheus_stack_version
  namespace        = kubernetes_namespace.monitoring.metadata[0].name
  create_namespace = false
  timeout          = 600 # Extend timeout to support local resource-constrained clusters

  values = [
    yamlencode({
      # Disable alertmanagers to save memory on local clusters
      alertmanager = {
        enabled = false
      }

      # Grafana Dashboard Configuration
      grafana = {
        enabled       = true
        adminPassword = "adminpassword"
        service = {
          type     = "NodePort"
          nodePort = 32000
        }
      }

      # Prometheus Configuration
      prometheus = {
        prometheusSpec = {
          # Make sure Prometheus scrapes service monitors in any namespace
          serviceMonitorSelectorNilUsesHelix = false
          podMonitorSelectorNilUsesHelix     = false
          
          # Adjust retention for local disk optimization
          retention = "12h"
          
          resources = {
            requests = {
              cpu    = "100m"
              memory = "256Mi"
            }
            limits = {
              cpu    = "500m"
              memory = "1Gi"
            }
          }
        }
      }
      
      # Node Exporter settings
      nodeExporter = {
        enabled = true
      }
    })
  ]
}
