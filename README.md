# Lightweight DevSecOps CI/CD Gatekeeper

[![DevSecOps CI/CD Gatekeeper](https://github.com/VIDYANKSHINI/Lightweight-DevSecOps-CI-CD-Gatekeeper/actions/workflows/devsecops-gatekeeper.yml/badge.svg?branch=main)](https://github.com/VIDYANKSHINI/Lightweight-DevSecOps-CI-CD-Gatekeeper/actions/workflows/devsecops-gatekeeper.yml)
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
- [Live Visual Demo (Red vs Green)](#live-visual-demo-red-vs-green)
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

## Live Visual Demo (Red vs Green)

### ❌ RED Flow — Blocked Pull Request (`PR #1`: `vulnerable-demo` → `main`)
Both parallel scanners catch violations and `github-actions[bot]` posts a single redacted summary comment with remediation guidance while Branch Protection locks merging:

![Red PR Blocked — Automated Gatekeeper Comment on PR #1](./docs/screenshots/red-pr-blocked.png)

### ✅ GREEN Flow — All 5/5 Jobs Passed & Deployed (`main`, Run `#6`)
Clean `node:22-alpine` non-root build passes both gates, pushes to GHCR, and deploys keylessly to AWS EC2 (`t3.micro`) via GitHub OIDC + SSM:

![Green 5/5 Actions Run — All Gates Passed and Deployed to EC2](./docs/screenshots/green-actions-pipeline.png)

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
    SUM -->|"ALL PASS + push/dispatch to main"| GHCR["GHCR<br/>ghcr.io/vidyankshini/<br/>lightweight-devsecops-ci-cd-gatekeeper"]
    GHCR -->|"GitHub OIDC (immutable sub)<br/>AWS IAM Role"| SSM["AWS SSM Run Command<br/>(No SSH / No Port 22)"]
    SSM --> EC2["AWS EC2 (t3.micro)<br/>Non-root Node 22 Container<br/>HTTP :80 -> :3000"]
```

---

## CI/CD Pipeline Workflow

The workflow in [`.github/workflows/devsecops-gatekeeper.yml`](./.github/workflows/devsecops-gatekeeper.yml) executes **5 jobs** with explicit least-privilege `GITHUB_TOKEN` permissions on every job:

| # | Job Name | Permissions | Runs On | What It Does |
|---|---|---|---|---|
| 1 | `Gate 1 - Secret Scan (Gitleaks)` | `contents: read` | `pull_request` to `main`, `push` to `main`/`vulnerable-demo`, `workflow_dispatch` | Downloads Gitleaks `v8.30.1` CLI, checks out full history (`fetch-depth: 0`), scans current branch only (`--log-opts="HEAD"`) using `.gitleaks.toml`, writes redacted JSON report artifact |
| 2 | `Gate 2 & 3 - Docker Build & Trivy Scan` | `contents: read` | Same as Job 1 (runs **in parallel** with Job 1) | Builds `gatekeeper-app:scan` locally (not pushed yet), runs Trivy `v0.36.0` (`severity: CRITICAL,HIGH`, `ignore-unfixed: true`, `exit-code: "1"`), writes JSON report artifact |
| 3 | `Gatekeeper Summary` | `contents: read`, `pull-requests: write` | Always (`if: always()`) after Jobs 1 & 2 | Downloads both artifacts, runs `.github/scripts/format-pr-summary.js`, writes Job Summary, posts/updates a single redacted PR comment (`<!-- gatekeeper-pr-summary -->`), and exits non-zero if either gate failed |
| 4 | `Build & Push to GHCR` | `contents: read`, `packages: write` | Strictly `push` or `workflow_dispatch` on `refs/heads/main` after Jobs 1–3 pass | Logs into `ghcr.io` with `GITHUB_TOKEN`, lowercases repository URI, pushes `:latest` and `:<commit-sha>` |
| 5 | `Deploy to AWS EC2 (OIDC + SSM)` | `id-token: write`, `contents: read` | Strictly `push` or `workflow_dispatch` on `refs/heads/main` when `AWS_ROLE_ARN`, `AWS_REGION`, and `EC2_INSTANCE_ID` variables are set | Exchanges GitHub OIDC JWT for temporary AWS credentials, executes `AWS-RunShellScript` via SSM (POSIX `set -eu`), pulls exact `:<commit-sha>` tag, restarts container on `-p 80:3000`, verifies `/health`, polls status, prunes old images |

> **Deploy Safety Guard:** Pull Requests can **never** push to GHCR or assume the AWS IAM role — enforced both by workflow `if:` conditions and by the AWS IAM Trust Policy (`ref:refs/heads/main`).

---

## Two-Branch Demonstration Strategy (Red vs Green)

To verify both automated blocking and live keyless deployment safely without exposing real credentials:

| Aspect | `main` (GREEN — Production) | `vulnerable-demo` (RED — Blocked PR) |
|---|---|---|
| Base Image | `node:22-alpine` (patched LTS) | `node:14` (EOL Debian Buster) |
| Build Style | Multi-stage (`deps` → `runtime`), `apk upgrade`, `npm`/`corepack`/`yarn` stripped | Single-stage |
| Runtime User | Non-root (`USER node`) | Default `root` |
| Secrets | None (env vars only; `.env.example` template) | One clearly synthetic token matching custom `.gitleaks.toml` rule (zero real keys) |
| Gate 1 (Gitleaks) | ✅ PASS (`0 secret(s)`) | ❌ BLOCKED (`1 secret(s)`, redacted) |
| Gate 2 & 3 (Trivy) | ✅ PASS (`0 fixable HIGH/CRITICAL CVE(s)`) | ❌ BLOCKED (`473 fixable HIGH/CRITICAL CVE(s)`) |
| Merge to `main` | Allowed | **Locked by Branch Protection** |
| GHCR Push & EC2 Deploy | Executed (`push` / `workflow_dispatch` on `main`) | **Skipped** |

---

## Verified Live Results

### 1. Real CVE Caught & Hardened on `main` (Run `#1` → Run `#2`)
- **Run `#1`** flagged **36 fixable CVEs** (1 `CRITICAL`, 35 `HIGH` — `cross-spawn 7.0.6`, `brace-expansion 2.0.2`, `tar 7.5.22`) originating from **`node:22-alpine`'s bundled `npm` CLI**, not application code.
- After stripping unused `npm`, `npx`, `corepack`, and `yarn` from the final `runtime` stage (`26a1de6`), **Run `#2`** dropped from **36 CVEs (`34.3 KB` report) → 0 CVEs (`9.83 KB` report)**.

### 2. Live RED PR Block (PR `#1`: `vulnerable-demo` → `main`)
- **Gate 1 — Gitleaks:** ❌ BLOCKED — `1 secret(s)` (`gatekeeper-demo-synthetic-secret` at `config/demo-secrets.js:7`, commit `a51a762`, **raw value redacted**).
- **Gate 2 & 3 — Trivy:** ❌ BLOCKED — **`473 fixable HIGH/CRITICAL CVE(s)`** (`19 CRITICAL`, `454 HIGH`, including `python2.7`, `python3.7`, `linux-libc-dev`, `openssh-client`, `git`).
- **Automated Bot Comment:** Posted cleanly on PR `#1` with severity-sorted tables and exact remediation guidance.
- **Branch Protection:** Merge blocked; `Build & Push to GHCR` and `Deploy to AWS EC2 (OIDC + SSM)` both **skipped**.

### 3. Live GREEN End-to-End Deployment (Run `#6`, commit `6a7cae4`)
- **All 5/5 jobs PASSED:** Gitleaks ✅ · Docker Build & Trivy ✅ · Gatekeeper Summary ✅ · GHCR Push ✅ · OIDC + SSM EC2 Deploy ✅
- **Verified HTTP Responses from AWS EC2 (`t3.micro`, `eu-north-1`):**

```json
// GET /health
{"status":"ok","uptimeSeconds":76,"timestamp":"2026-12-22T19:49:49.666Z"}

// GET /api/info
{
  "nodeVersion": "v22.24.0",
  "platform": "linux",
  "architecture": "x64",
  "environment": "aws-ec2",
  "version": "1.0.0",
  "commit": "6a7cae49cdedd2d242df24ff8e23fa190958eab7",
  "memoryMB": { "rss": 65.96, "heapUsed": 7.57 },
  "security": {
    "stateless": true,
    "hardcodedSecrets": false,
    "runningAsRoot": false
  }
}
```

---

## API Endpoints

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/` | Service banner, running status, environment, version, commit SHA, endpoint links |
| `GET` | `/health` | Container health probe (`200 OK`, uptime seconds, ISO timestamp) |
| `GET` | `/api/info` | Runtime metadata, memory usage (MB), and live security posture (`runningAsRoot: false`) |

Security headers enabled on all responses: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and `X-Powered-By` disabled. Graceful `SIGTERM`/`SIGINT` shutdown ensures clean container restarts.

---

## Repository Structure

```text
Lightweight-DevSecOps-CI-CD-Gatekeeper/
├── .github/
│   ├── scripts/
│   │   └── format-pr-summary.js        # Parses Gitleaks + Trivy JSON into redacted PR comments
│   └── workflows/
│       └── devsecops-gatekeeper.yml    # 5-job parallel gates, GHCR push & OIDC/SSM deploy
├── aws/
│   ├── ec2-user-data.sh                # Bootstraps Docker & verifies SSM Agent on EC2
│   ├── github-deploy-policy.json       # Least-privilege SSM Run Command inline IAM policy
│   └── github-oidc-trust-policy.json   # GitHub OIDC trust policy locked to main branch
├── docs/
│   └── screenshots/
│       ├── red-pr-blocked.png          # Live screenshot: PR #1 blocked bot comment
│       └── green-actions-pipeline.png  # Live screenshot: 5/5 green Actions run
├── .dockerignore                       # Excludes git metadata, secrets, docs, and AWS templates
├── .env.example                        # Safe runtime env var template (no secrets)
├── .gitignore                          # Excludes node_modules, .env*, keys, and scan reports
├── .gitleaks.toml                      # Default Gitleaks rules + safe synthetic demo rule
├── Dockerfile                          # Multi-stage hardened node:22-alpine (non-root)
├── package.json                        # Express 4 manifest (Node 14+ compatible, zero native deps)
├── package-lock.json                   # Deterministic dependency lockfile for npm ci
├── server.js                           # Stateless Express 4 API with health & info routes
└── README.md                           # Project documentation
```

---

## Technology Stack & Cost

| Layer | Technology / Service | Role in Architecture | Cost Model |
|---|---|---|---|
| Application | Node.js 22 + Express 4 | Lightweight stateless REST API (~66 MB RSS RAM) | Free (open source) |
| Containerization | Docker (multi-stage `node:22-alpine`) | Reproducible, patched, non-root runtime image | Free |
| CI/CD & Governance | GitHub Actions + Branch Protection | Parallel scans, PR comments, enforced merge blocking | Free (public repo) |
| Secret Scanner | Gitleaks CLI `v8.30.1` | Full-history branch secret scanning with `--redact` | Free (open source) |
| Image Scanner | Trivy (`aquasecurity/trivy-action@v0.36.0`) | OS + npm CVE blocking (`HIGH`/`CRITICAL`, `ignore-unfixed: true`) | Free (open source) |
| PR Reporter | `actions/github-script@v7` | Posts/updates a single readable summary comment on PRs | Free |
| Container Registry | GitHub Container Registry (`ghcr.io`) | Stores verified images tagged `:latest` and `:<sha>` | Free (public package) |
| Cloud Authentication | GitHub OIDC → AWS IAM Role | Short-lived credentials locked via immutable `sub` claim | Free |
| Remote Deployment | AWS Systems Manager (SSM) Run Command | Keyless deployment to EC2 without SSH or port 22 | Free |
| Hosting | AWS EC2 `t3.micro` (1 GiB RAM, Ubuntu 26.04 LTS) | Single cost-efficient host running the API container | Free-tier eligible / low cost |

---

## Local Development

### Run Directly with Node.js (Node 14+)
```bash
git clone https://github.com/VIDYANKSHINI/Lightweight-DevSecOps-CI-CD-Gatekeeper.git
cd Lightweight-DevSecOps-CI-CD-Gatekeeper
cp .env.example .env
npm ci
npm start
# Verify: http://localhost:3000/health
```

### Build & Run the Hardened Docker Container Locally
```bash
docker build --build-arg COMMIT_SHA=local -t gatekeeper-api:local .
docker run --rm -p 3000:3000 -e APP_ENV=local gatekeeper-api:local
# Verify: http://localhost:3000/api/info
```

---

## GitHub Configuration

1. **Repository Visibility:** Use a **Public** repository on GitHub Free so Branch Protection, unlimited Actions minutes, and public GHCR pulls are available at zero cost.
2. **Branch Protection on `main`** (`Settings → Branches`):
   - Enable **Require a pull request before merging**
   - Enable **Require status checks to pass before merging** and add:
     - `Gate 1 - Secret Scan (Gitleaks)`
     - `Gate 2 & 3 - Docker Build & Trivy Scan`
     - `Gatekeeper Summary`
   - *(Optional for final locking)* Enable **Do not allow bypassing the above settings** so repository admins are also restricted.
3. **GHCR Package Visibility:** Confirm the pushed package (`lightweight-devsecops-ci-cd-gatekeeper`) is **Public** under **Packages → Package settings → Danger Zone** so EC2 can pull without storing any GitHub token.
4. **Repository Variables** (`Settings → Secrets and variables → Actions → Variables` — **not** Secrets):

| Variable Name | Description | Example |
|---|---|---|
| `AWS_REGION` | AWS region hosting the EC2 instance | `eu-north-1` |
| `AWS_ROLE_ARN` | ARN of the OIDC deploy IAM role | `arn:aws:iam::<ACCOUNT_ID>:role/github-actions-gatekeeper-deploy` |
| `EC2_INSTANCE_ID` | Target EC2 instance ID | `i-0xxxxxxxxxxxxxxxx` |

> **Zero GitHub Secrets Required:** No `AWS_ACCESS_KEY_ID`, no `AWS_SECRET_ACCESS_KEY`, and no SSH `.pem` keys are stored anywhere in the repository.

---

## Keyless AWS Deployment Setup (OIDC + SSM)

1. **Create EC2 IAM Role (`ec2-ssm-gatekeeper-role`)**
   - Trusted entity: `AWS service → EC2`
   - Attach managed policy: `AmazonSSMManagedInstanceCore`
2. **Launch EC2 (`t3.micro`)**
   - OS: **Ubuntu Server 26.04 LTS** (or 24.04 LTS), `t3.micro`, **Auto-assign public IP: Enable**
   - Key pair: **Proceed without a key pair** *(no SSH needed)*
   - Security Group: Allow **only HTTP (`TCP 80`, `0.0.0.0/0`)** — remove SSH (`port 22`)
   - IAM instance profile: `ec2-ssm-gatekeeper-role`
   - Metadata version: **IMDSv2 only (token required)**
   - Credit specification: **Standard** *(avoids unexpected burst credit billing)*
   - User data: Install `docker.io` and `curl`, enable Docker, verify `amazon-ssm-agent` (see [`aws/ec2-user-data.sh`](./aws/ec2-user-data.sh); on Ubuntu 26.04 use `apt-get install -y docker.io curl`)
   - Confirm the instance shows **Online** in **Systems Manager → Fleet Manager**.
3. **Add GitHub OIDC Identity Provider** (`IAM → Identity providers`)
   - Type: **OpenID Connect**
   - Provider URL: `https://token.actions.githubusercontent.com`
   - Audience: `sts.amazonaws.com`
4. **Create GitHub Actions Deploy Role (`github-actions-gatekeeper-deploy`)**
   - Attach a **Custom trust policy** (supports both classic and GitHub's **immutable numeric ID** format to prevent repo-jacking):

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Principal": {
           "Federated": "arn:aws:iam::<ACCOUNT_ID>:oidc-provider/token.actions.githubusercontent.com"
         },
         "Action": "sts:AssumeRoleWithWebIdentity",
         "Condition": {
           "StringEquals": {
             "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
             "token.actions.githubusercontent.com:sub": [
               "repo:<OWNER>/<REPO>:ref:refs/heads/main",
               "repo:<OWNER>@<OWNER_ID>/<REPO>@<REPO_ID>:ref:refs/heads/main"
             ]
           }
         }
       }
     ]
   }
   ```

   - Attach inline policy **`gatekeeper-ssm-deploy-policy`** (see [`aws/github-deploy-policy.json`](./aws/github-deploy-policy.json)) restricting `ssm:SendCommand` to the **single target EC2 instance** and `AWS-RunShellScript`.
5. **Copy Values to GitHub Variables** — Add `AWS_REGION`, `AWS_ROLE_ARN`, and `EC2_INSTANCE_ID` as shown above, then push or trigger **Run workflow** on `main`.

> **Cost Tip:** Set an AWS Billing Budget alert and stop the EC2 instance when idle to stay well within free-tier/low-cost limits.

---

## Security Posture Summary

- **No Static Cloud Keys** — Short-lived STS tokens via GitHub OIDC only
- **Anti-Repo-Jacking OIDC Lock** — Exact `StringEquals` match with immutable `<OWNER>@<OWNER_ID>/<REPO>@<REPO_ID>` and `ref:refs/heads/main`
- **No SSH / Closed Port 22** — Remote execution exclusively over AWS SSM Run Command
- **Least-Privilege `GITHUB_TOKEN`** — Scoped individually per job (`contents: read`, `pull-requests: write`, `packages: write`, `id-token: write`)
- **Hardened Container** — Multi-stage `node:22-alpine`, `apk upgrade`, unused package managers stripped, non-root `USER node`, IMDSv2 enforced on EC2
- **Redacted Reporting** — Gitleaks runs with `--redact`; `format-pr-summary.js` never prints raw secret values

---

## Real-World Engineering Challenges Solved

Building and validating this pipeline end-to-end uncovered **five genuine production DevSecOps gotchas** — each solved cleanly rather than bypassed:

1. **Bundled `npm` CVEs inside `node:22-alpine` (Run `#1` → Run `#2`)**
   - Trivy blocked our *clean* `main` image with **36 CVEs** (1 `CRITICAL`, 35 `HIGH` in `cross-spawn`, `brace-expansion`, and `tar`) bundled inside `/usr/local/lib/node_modules/npm`.
   - **Fix:** Stripped unused `npm`, `npx`, `corepack`, and `yarn` from the final `runtime` stage (`CMD ["node", "server.js"]` doesn't need them) → **36 CVEs reduced to 0**.
2. **Gitleaks Default Allowlist & Push Protection Safety**
   - AWS's documented example key (`AKIAIOSFODNN7EXAMPLE`) is allowlisted by default in Gitleaks, while realistic fake keys risk GitHub Push Protection blocks on public repos.
   - **Fix:** Extended Gitleaks' default ruleset in `.gitleaks.toml` with a safe custom synthetic rule (`gatekeeper-demo-synthetic-secret`) so real Gitleaks scanning triggers safely.
3. **Cross-Branch History Scanning with `fetch-depth: 0` (Run `#5` → Run `#6`)**
   - `actions/checkout@v4` with `fetch-depth: 0` fetches all branches; `gitleaks git` defaults to scanning all refs — causing `main` to flag `vulnerable-demo` commit `a51a762`.
   - **Fix:** Added `--log-opts="HEAD"` so Gitleaks scans the **full history of the active branch only**.
4. **Ubuntu `dash` Incompatibility in AWS SSM `AWS-RunShellScript`**
   - SSM executes Ubuntu shell commands via `/bin/sh` (`dash`), which rejects Bash-only `set -o pipefail`.
   - **Fix:** Used POSIX-compliant `set -eu` inside the SSM deploy script.
5. **GitHub Immutable OIDC Subject Format (Run `#6`, Attempt `#1` → `#2`)**
   - Newly created GitHub repositories emit immutable numeric IDs in the OIDC `sub` claim (`repo:<OWNER>@<OWNER_ID>/<REPO>@<REPO_ID>:ref:refs/heads/main`) to prevent repo-jacking.
   - **Fix:** Updated the IAM Trust Policy `StringEquals` condition with the exact immutable ID subject format (zero wildcards).

---

## Known Limitations & Production Hardening

This project is deliberately scoped as a lightweight, low-cost prototype. For enterprise production workloads, address the following tradeoffs:

| Limitation in Prototype | Production Upgrade Path |
|---|---|
| No SAST / DAST code vulnerability checks (e.g., SQLi, XSS) | Add **Semgrep** (SAST) as a parallel job and **OWASP ZAP** (DAST) against staging |
| Public repo & public GHCR package (GitHub Free requirement) | Use **GitHub Pro/Team/Enterprise** with private Branch Protection and **AWS ECR** / short-lived tokens |
| `ignore-unfixed: true` skips unpatched zero-days | Log unfixed CVEs as warnings, enforce WAF/non-root runtime guards, and run **scheduled nightly Trivy rescans** |
| Build-time scanning only | Add a GitHub Actions `schedule:` cron job to re-scan deployed GHCR tags daily |
| Brief downtime on restart, HTTP-only, no auto-rollback | Add automatic rollback to previous `:<commit-sha>` on `/health` failure, TLS via **Caddy/Nginx/ALB**, or ECS/Kubernetes rolling deploys |
| No cryptographic image signing | Sign verified images with **Cosign (Sigstore)** via OIDC and verify signatures on EC2 before `docker run` |
| Floating major action tags (e.g., `@v4`) emit Node 20 deprecation warnings | Upgrade to Node 24-native action releases and pin actions to immutable full commit SHAs |

---

## Troubleshooting

| Symptom | Root Cause | Fix |
|---|---|---|
| Status checks missing in Branch Protection | Workflow has not run yet | Push `main` once, wait for completion, then reopen Branch Protection settings |
| `403 permission_denied` pushing to GHCR | Missing `packages: write` | Verify job-level `permissions: packages: write` in workflow |
| EC2 `docker pull` returns `unauthorized` | GHCR package is private | Switch package visibility to **Public** (or authenticate EC2 via token/ECR) |
| `Not authorized to perform sts:AssumeRoleWithWebIdentity` | Mismatched `sub` casing or missing immutable numeric IDs | Verify `owner@ownerId/repo@repoId` exact format in IAM Trust Policy using `StringEquals` |
| SSM `TargetNotConnected` | EC2 IAM role missing or SSM agent initializing | Ensure `ec2-ssm-gatekeeper-role` is attached and wait 2–3 minutes until **Online** in Fleet Manager |
| Gitleaks on `main` flags another branch | `fetch-depth: 0` without `--log-opts="HEAD"` | Pass `--log-opts="HEAD"` to `gitleaks git` |
| Browser fails to load EC2 app | Security Group missing port `80` or using `https://` | Allow inbound `TCP 80` and access **`http://<EC2-IP>/health`** |

---

## Future Roadmap

- [ ] **SAST Integration** — Add **Semgrep** as a parallel job reporting into the same PR summary comment
- [ ] **IaC & Dockerfile Linting** — Add **Trivy Config / Checkov / Hadolint** checks
- [ ] **Supply Chain Security** — Generate **SBOMs** and sign images with **Cosign (Sigstore)**
- [ ] **Continuous Scanning** — Scheduled daily Trivy cron workflow against `:latest` on GHCR
- [ ] **HTTPS & Auto-Rollback** — Reverse proxy TLS (Caddy/Nginx) and health-checked rollback to previous `:<commit-sha>`
- [ ] **ChatOps Alerts** — Slack / Discord webhook notifications on blocked PRs
- [ ] **SHA-Pinned Actions** — Pin all GitHub Actions to immutable commit SHAs and upgrade to Node 24-native versions

---

## License

This project is released under the **MIT License**.

Built by [**VIDYANKSHINI**](https://github.com/VIDYANKSHINI).
