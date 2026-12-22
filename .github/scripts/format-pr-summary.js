'use strict';

const fs = require('fs');
const path = require('path');

const COMMENT_MARKER = '<!-- gatekeeper-pr-summary -->';
const SEVERITY_ORDER = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3, UNKNOWN: 4 };
const MAX_ROWS = 15;

function readJsonSafe(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8').trim();
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (err) {
    console.warn(`Could not parse JSON report at ${filePath}: ${err.message}`);
    return null;
  }
}

function escapeCell(value) {
  return String(value ?? '-')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ')
    .trim();
}

function statusBadge(result) {
  if (result === 'success') return '✅ PASS';
  if (result === 'failure') return '❌ BLOCKED';
  if (result === 'cancelled') return '⚠️ CANCELLED';
  return `⚠️ ${String(result || 'UNKNOWN').toUpperCase()}`;
}

function buildMarkdown({ secretResult, containerResult, gitleaksFindings, trivyVulns }) {
  const overallPass = secretResult === 'success' && containerResult === 'success';
  const lines = [COMMENT_MARKER];

  lines.push(
    overallPass
      ? '## ✅ DevSecOps Gatekeeper: PASSED'
      : '## ❌ DevSecOps Gatekeeper: BLOCKED'
  );
  lines.push('');
  lines.push(
    overallPass
      ? 'All automated security gates passed. Merging to `main` is allowed (deploy runs only on push to `main`).'
      : 'One or more security gates failed. **Merging and deployment are blocked** until the issues below are resolved.'
  );
  lines.push('');
  lines.push('| Security Gate | Status | Findings |');
  lines.push('|---|---|---|');
  lines.push(
    `| Gate 1 — Secret Scan (Gitleaks) | ${statusBadge(secretResult)} | ${
      gitleaksFindings === null ? 'Report unavailable' : `${gitleaksFindings.length} secret(s)`
    } |`
  );
  lines.push(
    `| Gate 2 & 3 — Docker Build & Trivy CVE Scan | ${statusBadge(containerResult)} | ${
      trivyVulns === null
        ? 'Report unavailable'
        : `${trivyVulns.length} fixable HIGH/CRITICAL CVE(s)`
    } |`
  );
  lines.push('');

  // Gate 1 details (never prints raw secret values)
  if (secretResult !== 'success') {
    lines.push('### 🔑 Gate 1 — Hardcoded Secrets Detected');
    if (Array.isArray(gitleaksFindings) && gitleaksFindings.length > 0) {
      lines.push('| Rule ID | File : Line | Commit |');
      lines.push('|---|---|---|');
      for (const f of gitleaksFindings.slice(0, MAX_ROWS)) {
        const fileLoc = `${f.File || 'unknown'}:${f.StartLine || '?'}`;
        const commit = f.Commit ? String(f.Commit).slice(0, 7) : 'working-tree';
        lines.push(
          `| \`${escapeCell(f.RuleID)}\` | \`${escapeCell(fileLoc)}\` | \`${escapeCell(commit)}\` |`
        );
      }
      if (gitleaksFindings.length > MAX_ROWS) {
        lines.push(`\n*...and ${gitleaksFindings.length - MAX_ROWS} more finding(s) in the \`gitleaks-report\` artifact.*`);
      }
    } else {
      lines.push('Gitleaks failed — inspect the `Gate 1 - Secret Scan (Gitleaks)` job logs for details.');
    }
    lines.push('');
    lines.push(
      '**How to fix:** Remove the secret from code, move it to environment variables / GitHub Secrets, and **rotate/revoke** it immediately if it was a real credential (deleting it in a new commit does not erase Git history).'
    );
    lines.push('');
  }

  // Gate 2 & 3 details
  if (containerResult !== 'success') {
    lines.push('### 🐳 Gate 2 & 3 — Container Vulnerabilities (Trivy)');
    if (Array.isArray(trivyVulns) && trivyVulns.length > 0) {
      const criticalCount = trivyVulns.filter((v) => v.Severity === 'CRITICAL').length;
      const highCount = trivyVulns.filter((v) => v.Severity === 'HIGH').length;
      lines.push(`Found **${criticalCount} CRITICAL** and **${highCount} HIGH** fixable vulnerabilities (\`ignore-unfixed: true\`).`);
      lines.push('');
      lines.push('| Severity | CVE ID | Package | Installed | Fixed In |');
      lines.push('|---|---|---|---|---|');
      for (const v of trivyVulns.slice(0, MAX_ROWS)) {
        lines.push(
          `| **${escapeCell(v.Severity)}** | \`${escapeCell(v.VulnerabilityID)}\` | \`${escapeCell(v.PkgName)}\` | \`${escapeCell(v.InstalledVersion)}\` | \`${escapeCell(v.FixedVersion)}\` |`
        );
      }
      if (trivyVulns.length > MAX_ROWS) {
        lines.push(`\n*...and ${trivyVulns.length - MAX_ROWS} more CVE(s) in the \`trivy-report\` artifact.*`);
      }
    } else {
      lines.push('Docker build or Trivy scan failed — inspect the `Gate 2 & 3 - Docker Build & Trivy Scan` job logs for details.');
    }
    lines.push('');
    lines.push(
      '**How to fix:** Upgrade the base image to a patched LTS (e.g., `node:22-alpine`), run `apk upgrade --no-cache`, and update vulnerable npm packages listed above.'
    );
    lines.push('');
  }

  lines.push('---');
  lines.push('*Automated summary posted by Lightweight DevSecOps CI/CD Gatekeeper (raw secrets are always redacted).*');
  return lines.join('\n');
}

module.exports = async ({ github, context, core }) => {
  const secretResult = process.env.SECRET_SCAN_RESULT || 'unknown';
  const containerResult = process.env.CONTAINER_SCAN_RESULT || 'unknown';

  const gitleaksRaw = readJsonSafe(path.join('reports', 'gitleaks', 'gitleaks-report.json'));
  const gitleaksFindings = Array.isArray(gitleaksRaw) ? gitleaksRaw : gitleaksRaw === null ? null : [];

  const trivyRaw = readJsonSafe(path.join('reports', 'trivy', 'trivy-report.json'));
  let trivyVulns = null;
  if (trivyRaw && Array.isArray(trivyRaw.Results)) {
    trivyVulns = [];
    for (const res of trivyRaw.Results) {
      if (!Array.isArray(res.Vulnerabilities)) continue;
      for (const v of res.Vulnerabilities) {
        if ((v.Severity === 'CRITICAL' || v.Severity === 'HIGH') && v.FixedVersion) {
          trivyVulns.push(v);
        }
      }
    }
    trivyVulns.sort((a, b) => {
      const sa = SEVERITY_ORDER[a.Severity] ?? 99;
      const sb = SEVERITY_ORDER[b.Severity] ?? 99;
      if (sa !== sb) return sa - sb;
      return String(a.VulnerabilityID).localeCompare(String(b.VulnerabilityID));
    });
  }

  const body = buildMarkdown({ secretResult, containerResult, gitleaksFindings, trivyVulns });

  // Always write to GitHub Actions Step Summary
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${body}\n`);
  }

  // Post or update one single comment on Pull Requests (no duplicate spam)
  if (context.eventName === 'pull_request' && context.payload.pull_request) {
    const issue_number = context.payload.pull_request.number;
    const { owner, repo } = context.repo;

    const existingComments = await github.rest.issues.listComments({
      owner,
      repo,
      issue_number,
      per_page: 100
    });

    const botComment = existingComments.data.find(
      (c) => c.user && c.user.type === 'Bot' && c.body && c.body.includes(COMMENT_MARKER)
    );

    if (botComment) {
      await github.rest.issues.updateComment({
        owner,
        repo,
        comment_id: botComment.id,
        body
      });
      console.log(`Updated existing PR summary comment #${botComment.id}`);
    } else {
      await github.rest.issues.createComment({
        owner,
        repo,
        issue_number,
        body
      });
      console.log(`Created new PR summary comment on PR #${issue_number}`);
    }
  }

  if (secretResult !== 'success' || containerResult !== 'success') {
    core.setFailed(
      `Security gates blocked pipeline (secret-scan=${secretResult}, container-scan=${containerResult}).`
    );
  }
};
