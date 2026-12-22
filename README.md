# Lightweight DevSecOps CI/CD Gatekeeper

[![DevSecOps CI/CD Gatekeeper](https://github.com/VIDYANKSHINI/devsecops-ci-cd-gatekeeper/actions/workflows/devsecops-gatekeeper.yml/badge.svg?branch=main)](https://github.com/VIDYANKSHINI/devsecops-ci-cd-gatekeeper/actions/workflows/devsecops-gatekeeper.yml)
![Node.js](https://img.shields.io/badge/Node.js-22--alpine%20LTS-339933?logo=node.js&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Multi--Stage%20Non--Root-2496ED?logo=docker&logoColor=white)
![Gitleaks](https://img.shields.io/badge/Secret%20Scan-Gitleaks%20v8.30.1-critical)
![Trivy](https://img.shields.io/badge/CVE%20Scan-Trivy%20v0.36.0-blue)
![AWS OIDC + SSM](https://img.shields.io/badge/AWS-OIDC%20%2B%20SSM%20(Keyless)-FF9900?logo=amazon-aws&logoColor=white)
![GHCR](https://img.shields.io/badge/Registry-GHCR-181717?logo=github&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-green)

An automated, **zero-extra-server-cost DevSecOps CI/CD pipeline** built on **GitHub Actions**, **Gitleaks**, **Trivy**, **Branch Protection**, **GitHub Container Registry (GHCR)**, and **keyless GitHub OIDC → AWS IAM → Systems Manager (SSM) → EC2 (`t3.micro`)** deployment.

Every Pull Request and push is scanned for hardcoded secrets and fixable `HIGH`/`CRITICAL` container vulnerabilities. Risky changes are **blocked from merging**, explained via a **concise redacted PR comment**, and **never deployed**. Verified images from `main` are pushed to GHCR and deployed to AWS EC2 with **no stored AWS Access Keys, no SSH keys, and port 22 completely closed**.

---

## Table of Contents

- [Problem Statement](#problem-statement)
- [Why Not Existing Tools?](#why-not-existing-tools)
- [Solution & Key Highlights](#solution--key-highlights)
- [System Architecture](#system-architecture)
- [CI/CD Pipeline Workflow](#cicd-pipeline-workflow)
- [Two-Branch Demonstration Strategy (Red vs Green)](#two-branch-demonstration-strategy-red-vs-green)
- [Verified Live Results](#verified-live-results)
- [API Endpoints](#api-endpoints)
- [Repository Structure](#repository-structure)
- [Technology Stack & Cost](#technology-stack--cost)
- [Local Development](#local-development)
- [GitHub Configuration](#github-configuration)
- [Keyless AWS Deployment Setup (OIDC + SSM)](#keyless-aws-deployment-setup-oidc--ssm)
- [Security Posture Summary](#security-posture-summary)
- [Real-World Engineering Challenges Solved](#real-world-engineering-challenges-solved)
- [Known Limitations & Production Hardening](#known-limitations--production-hardening)
- [Troubleshooting](#troubleshooting)
- [Future Roadmap](#future-roadmap)
- [License](#license)

---

## Problem Statement

Modern web services are routinely containerized with Docker and deployed to cloud hosts such as AWS. Under rapid development or student/team collaboration, two high-impact security failures frequently reach production undetected:

1. **Hardcoded Secrets** — Database passwords, API keys, and cloud credentials accidentally committed to Git repositories (and persisting in Git history even after deletion).
2. **Vulnerable Container Images** — Docker images built on outdated, end-of-life base images (such as `node:14`) shipping hundreds of unpatched `CRITICAL` and `HIGH` CVEs.

---

## Why Not Existing Tools?

| Tool / Setup | What It Provides | Key Limitation for Small Teams & Projects |
|---|---|---|
| **Jenkins + SonarQube + Trivy** | Classic enterprise CI/CD with code quality and container scanning | Requires high-RAM self-hosted servers (e.g., `t3.medium` / 4 GB+ RAM), heavy maintenance overhead, and screenshots instead of public dashboards |
| **GitHub Advanced Security** | Native push protection and CodeQL analysis | Full automated scanning and push protection require paid tiers on private repositories; does not block final Docker OS CVEs by default |
| **Snyk / Wiz / Aqua** | All-in-one commercial DevSecOps platforms | Enterprise pricing and strict monthly scan caps on free tiers |
| **Standalone CLI Scanners** | Fast local scanning with Gitleaks and Trivy | Dumps long raw terminal logs without summarizing *why* a build failed; does not enforce merge or deployment blocking unless wired into CI/CD gates |

---

## Solution & Key Highlights

- **Zero Extra CI/CD Server Cost** — Runs completely on GitHub Actions free tier (no Jenkins or SonarQube server required).
- **Parallel Shift-Left Security Gates** — Gitleaks (secret scanning) and Docker Build + Trivy (CVE scanning) run in parallel so neither failure masks the other.
- **Readable PR Feedback (Not Raw Logs)** — Posts and updates a single Markdown remediation comment on every Pull Request, with **raw secrets always redacted**.
- **Enforced Merge Blocking** — GitHub Branch Protection locks the Merge button on `main` until all required checks pass.
- **Hardened Runtime Container** — Multi-stage `node:22-alpine` build with `apk upgrade`, unused package managers (`npm`, `corepack`, `yarn`) stripped from Stage 2, non-root `USER node`, minimal `.dockerignore`, and a built-in Node `HEALTHCHECK`.
- **Keyless Cloud Deployment** — Uses **GitHub OIDC** with **immutable owner/repository numeric IDs** (anti-repo-jacking) to assume a scoped AWS IAM Role, then deploys via **AWS SSM Run Command** with **zero AWS Access Keys, zero `.pem` SSH keys, and port 22 closed**.
- **Right-Sized Footprint** — Stateless Express 4 API consuming ~66 MB RSS RAM on a single `t3.micro` (1 GB RAM) instance.

---

## System Architecture

```mermaid
flowchart LR
    Dev["Developer"] -->|"git push / open PR"| Repo["GitHub Repository (Public)"]

    subgraph GHA["GitHub Actions CI/CD Pipeline"]
        direction TB
        G1["Gate 1: Gitleaks v8.30.1<br/>(fetch-depth: 0, --log-opts=HEAD, --redact)"]
        G2["Gate 2 & 3: Docker Build + Trivy v0.36.0<br/>(CRITICAL/HIGH, ignore-unfixed: true)"]
        SUM["Gatekeeper Summary (if: always())<br/>Posts/updates PR comment & enforces gate"]
        G1 --> SUM
        G2 --> SUM
    end

    Repo -->|"main (clean) / vulnerable-demo (PR)"| G1
    Repo -->|"main (clean) / vulnerable-demo (PR)"| G2

    SUM -->|"ANY FAIL"| BLOCK["BLOCKED (Red X)<br/>Merge locked via Branch Protection<br/>Deploy skipped"]
    SUM -->|"ALL PASS + push/dispatch to main"| GHCR["GHCR<br/>ghcr.io/vidyankshini/<br/>devsecops-ci-cd-gatekeeper"]
    GHCR -->|"GitHub OIDC (immutable sub)<br/>AWS IAM Role"| SSM["AWS SSM Run Command<br/>(No SSH / No Port 22)"]
    SSM --> EC2["AWS EC2 (t3.micro)<br/>Non-root Node 22 Container<br/>HTTP :80 -> :3000"]
```
