#!/bin/bash

# ==============================================================================
# Enterprise-Grade Cloud-Native DevOps Platform - Shutdown Script
# ==============================================================================
# This script terminates all port-forwarding tunnels and powers down the 
# Minikube cluster safely to conserve host system resources.
# ==============================================================================

GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${BLUE}🛑 Stopping the DevOps Platform...${NC}"

# 1. Kill all port forwarding processes
echo -e "${YELLOW}1. Terminating background port-forwarding tunnels...${NC}"
killall kubectl >/dev/null 2>&1 || true
echo -e "${GREEN}✓ Port-forwarding tunnels closed.${NC}"

# 2. Stop Minikube Cluster
echo -e "${YELLOW}2. Shutting down Minikube cluster...${NC}"
minikube stop

echo -e "\n${GREEN}🛑 ======================================================== 🛑${NC}"
echo -e "${GREEN}   DevOps Platform is now OFFLINE. Resources released!${NC}"
echo -e "${GREEN}🛑 ======================================================== 🛑${NC}\n"
