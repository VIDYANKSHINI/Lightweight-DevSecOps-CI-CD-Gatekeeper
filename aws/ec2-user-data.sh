#!/bin/bash
set -euxo pipefail

# Install Docker Engine on Ubuntu 24.04 LTS (t3.micro)
apt-get update -y
apt-get install -y ca-certificates curl
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc

echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  tee /etc/apt/sources.list.d/docker.list > /dev/null

apt-get update -y
apt-get install -y docker-ce docker-ce-cli containerd.io
systemctl enable --now docker

# Confirm AWS Systems Manager Agent is running (keyless deployment, no port 22 needed)
systemctl status snap.amazon-ssm-agent.amazon-ssm-agent.service || snap start amazon-ssm-agent
