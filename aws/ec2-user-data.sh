#!/bin/bash
set -euxo pipefail

# Install Docker & curl on Ubuntu 24.04 / 26.04 LTS (t3.micro)
apt-get update -y
apt-get install -y docker.io curl
systemctl enable --now docker

# Confirm AWS Systems Manager Agent is running (keyless deployment, no port 22 needed)
systemctl status snap.amazon-ssm-agent.amazon-ssm-agent.service || snap start amazon-ssm-agent
