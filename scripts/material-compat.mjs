#!/usr/bin/env node
/**
 * Nightly compatibility helper for floor/material-addons.
 *
 * Subcommands:
 *   node scripts/material-compat.mjs override-tarball <tarballPath>
 *   node scripts/material-compat.mjs report
 *
 * `override-tarball` replaces `node_modules/material` with the unpacked tarball
 * without modifying `package.json` or `bun.lock`.
 *
 * `report` writes a job summary table and maintains one rolling open issue
 * labelled `material-compat`: opens or updates it when either job fails, and
 * updates and closes it when both jobs pass again.
 */

import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";

const USER_AGENT = "material-addons-compat-tracker";
export const COMPAT_LABEL = "material-compat";
export const COMPAT_MARKER = "<!-- material-compat:status -->";

/**
 * Replace `node_modules/material` with the contents of a packed `material`
 * tarball without touching `package.json` or `bun.lock`.
 *
 * @param {{ root: string, tarballPath: string }} options
 * @returns {{ name: string, version: string }}
 */
export function overrideMaterialFromTarball({ root, tarballPath }) {
  const absRoot = resolve(root);
  const absTarball = resolve(tarballPath);
  if (!existsSync(absTarball)) {
    throw new Error(`Tarball not found: ${absTarball}`);
  }

  const targetDir = join(absRoot, "node_modules", "material");
  rmSync(targetDir, { recursive: true, force: true });
  mkdirSync(targetDir, { recursive: true });

  const untar = spawnSync("tar", ["-xzf", absTarball, "--strip-components=1", "-C", targetDir], {
    cwd: absRoot,
    encoding: "utf8",
  });
  if (untar.status !== 0) {
    throw new Error(`tar failed (${untar.status}): ${untar.stderr || untar.stdout}`);
  }

  const manifestPath = join(targetDir, "package.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  if (manifest.name !== "material" || typeof manifest.version !== "string") {
    throw new Error(`Expected material package manifest in tarball, got ${JSON.stringify(manifest.name)}`);
  }

  return { name: manifest.name, version: manifest.version };
}

/**
 * Find the rolling compatibility issue among open issues with the compat label.
 *
 * @param {readonly { number: number, body?: string | null, html_url?: string }[]} openIssues
 */
export function findRollingCompatIssue(openIssues) {
  return openIssues.find((issue) => typeof issue.body === "string" && issue.body.includes(COMPAT_MARKER)) ?? null;
}

/**
 * Decide whether to open, update, close, or leave untouched the rolling issue.
 *
 * @param {{ jobs: readonly { result: string }[] }} report
 * @param {readonly { number: number, body?: string | null, html_url?: string }[]} openIssues
 */
export function decideIssueAction(report, openIssues) {
  const overallOk = report.jobs.length > 0 && report.jobs.every((job) => job.result === "success");
  const existing = findRollingCompatIssue(openIssues);

  if (overallOk) {
    if (existing) return { action: "close", issueNumber: existing.number, overallOk: true };
    return { action: "noop", overallOk: true };
  }

  if (existing) return { action: "update", issueNumber: existing.number, overallOk: false };
  return { action: "open", overallOk: false };
}

const shortSha = (sha) => (sha ? sha.slice(0, 7) : "");

const formatAddonsRevision = (report) => {
  const jobShas = report.jobs
    .map((job) => ({ label: job.label, sha: job.addonsSha || "" }))
    .filter((entry) => entry.sha);
  const unique = [...new Set(jobShas.map((entry) => entry.sha))];
  if (unique.length === 1) return ` (\`${shortSha(unique[0])}\`)`;
  if (unique.length > 1) {
    return ` (${jobShas.map((entry) => `${entry.label}: \`${shortSha(entry.sha)}\``).join(", ")})`;
  }
  return report.addonsSha ? ` (\`${shortSha(report.addonsSha)}\`)` : "";
};

const formatTargetCell = (job) => {
  const version = job.materialVersion ? `\`${job.materialVersion}\`` : "-";
  const sha = job.materialSha ? ` (\`${shortSha(job.materialSha)}\`)` : "";
  return `${version}${sha}`;
};

/**
 * Format the markdown table for the GitHub Actions job summary.
 *
 * @param {{
 *   repository: string,
 *   addonsRef: string,
 *   addonsSha: string,
 *   runId: string,
 *   runUrl: string,
 *   checkedAt: string,
 *   jobs: readonly {
 *     id: string,
 *     label: string,
 *     result: string,
 *     materialVersion?: string,
 *     materialSha?: string,
 *     materialRef?: string,
 *     failedStep?: string,
 *   }[]
 * }} report
 */
export function formatCompatSummary(report) {
  const overallOk = report.jobs.length > 0 && report.jobs.every((job) => job.result === "success");
  const lines = [
    "## Material compatibility",
    "",
    `- **Status:** ${overallOk ? "passing" : "failing"}`,
    `- **material-addons:** \`${report.addonsRef}\`${formatAddonsRevision(report)}`,
    `- **Run:** [#${report.runId}](${report.runUrl})`,
    `- **Checked at:** ${report.checkedAt}`,
    "",
    "| Target | Result | Material tested | Failing step |",
    "| --- | --- | --- | --- |",
  ];

  for (const job of report.jobs) {
    lines.push(
      `| ${job.label} | ${job.result} | ${formatTargetCell(job)} | ${job.failedStep || "-"} |`,
    );
  }

  return lines.join("\n");
}

/** @param {{ jobs: readonly { label: string, result: string }[] }} report */
export function formatCompatIssueTitle(report) {
  const failing = report.jobs.filter((job) => job.result !== "success").map((job) => job.label);
  if (failing.length === 0) return "Material compatibility: passing";
  return `Material compatibility: failing against ${failing.join(" & ")}`;
}

/**
 * Format the rolling issue body (both when failing and on green recovery before close).
 */
export function formatCompatIssueBody(report) {
  const overallOk = report.jobs.length > 0 && report.jobs.every((job) => job.result === "success");
  const intro = overallOk
    ? "Nightly compatibility checks are **passing** again against both `material` targets. Closing this issue."
    : "Nightly compatibility checks are **failing** against upstream `material` (with `package.json`'s pin left unchanged and overridden in the job).";

  const lines = [
    COMPAT_MARKER,
    intro,
    "",
    formatCompatSummary(report),
  ];

  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// GitHub Actions runtime
// ---------------------------------------------------------------------------

const ghHeaders = (token) => ({
  Authorization: `Bearer ${token}`,
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
  "User-Agent": USER_AGENT,
});

async function ghJson(url, token, init = {}) {
  const res = await fetch(url, {
    ...init,
    headers: { ...ghHeaders(token), ...(init.headers ?? {}) },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`GitHub API ${res.status} for ${url}: ${text.slice(0, 200)}`);
  }
  return res.json();
}

async function applyIssueDecision(repo, token, report) {
  const headers = { ...ghHeaders(token), "Content-Type": "application/json" };

  // Ensure label exists (422 means it already exists).
  const labelRes = await fetch(`https://api.github.com/repos/${repo}/labels`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      name: COMPAT_LABEL,
      color: "D93F0B",
      description: "Nightly compatibility check against upstream material",
    }),
  });
  if (!labelRes.ok && labelRes.status !== 422) {
    throw new Error(`Failed ensuring label ${COMPAT_LABEL}: HTTP ${labelRes.status}`);
  }

  const openIssues = await ghJson(
    `https://api.github.com/repos/${repo}/issues?state=open&labels=${encodeURIComponent(COMPAT_LABEL)}&per_page=100`,
    token,
  );
  const decision = decideIssueAction(report, openIssues);
  const title = formatCompatIssueTitle(report);
  const body = formatCompatIssueBody(report);

  if (decision.action === "noop") {
    console.log("material-compat: all targets green and no open issue.");
    return decision;
  }

  if (decision.action === "open") {
    const created = await ghJson(`https://api.github.com/repos/${repo}/issues`, token, {
      method: "POST",
      headers,
      body: JSON.stringify({ title, body, labels: [COMPAT_LABEL] }),
    });
    console.log(`material-compat: opened issue #${created.number} (${created.html_url ?? ""})`);
    return decision;
  }

  if (decision.action === "update") {
    const updated = await ghJson(`https://api.github.com/repos/${repo}/issues/${decision.issueNumber}`, token, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ title, body }),
    });
    console.log(`material-compat: updated issue #${decision.issueNumber} (${updated.html_url ?? ""})`);
    return decision;
  }

  if (decision.action === "close") {
    const closed = await ghJson(`https://api.github.com/repos/${repo}/issues/${decision.issueNumber}`, token, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ title, body, state: "closed" }),
    });
    console.log(`material-compat: closed issue #${decision.issueNumber} (${closed.html_url ?? ""})`);
    return decision;
  }

  return decision;
}

async function runCli() {
  const [command, ...args] = process.argv.slice(2);

  if (command === "override-tarball") {
    const tarballPath = args[0];
    if (!tarballPath) {
      console.error("Usage: node scripts/material-compat.mjs override-tarball <tarballPath>");
      process.exit(2);
    }
    const installed = overrideMaterialFromTarball({ root: process.cwd(), tarballPath });
    console.log(`Installed ${installed.name}@${installed.version} into node_modules/material`);
    return;
  }

  if (command === "report") {
    const repo = process.env.GITHUB_REPOSITORY || "floor/material-addons";
    const token = process.env.GITHUB_TOKEN;
    const runId = process.env.GITHUB_RUN_ID || "0";
    const serverUrl = process.env.GITHUB_SERVER_URL || "https://github.com";
    const report = {
      repository: repo,
      addonsRef: process.env.ADDONS_REF || "next",
      addonsSha: process.env.ADDONS_SHA || "",
      runId,
      runUrl: `${serverUrl}/${repo}/actions/runs/${runId}`,
      checkedAt: new Date().toISOString(),
      jobs: [
        {
          id: "npm-latest",
          label: "npm latest",
          result: process.env.NPM_LATEST_RESULT || "unknown",
          addonsSha: process.env.NPM_LATEST_ADDONS_SHA || "",
          materialVersion: process.env.NPM_LATEST_VERSION || "",
          materialRef: process.env.NPM_LATEST_VERSION ? `npm:material@${process.env.NPM_LATEST_VERSION}` : "npm:material@latest",
          failedStep: process.env.NPM_LATEST_FAILED_STEP || "",
        },
        {
          id: "material-next",
          label: "material next",
          result: process.env.MATERIAL_NEXT_RESULT || "unknown",
          addonsSha: process.env.MATERIAL_NEXT_ADDONS_SHA || "",
          materialVersion: process.env.MATERIAL_NEXT_VERSION || "",
          materialSha: process.env.MATERIAL_NEXT_SHA || "",
          materialRef: "floor/material@next",
          failedStep: process.env.MATERIAL_NEXT_FAILED_STEP || "",
        },
      ],
    };

    const summary = formatCompatSummary(report);
    console.log(summary);
    if (process.env.GITHUB_STEP_SUMMARY) {
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
    }

    let overallOk = report.jobs.every((job) => job.result === "success");
    if (token && !args.includes("--dry-run")) {
      const decision = await applyIssueDecision(repo, token, report);
      overallOk = decision.overallOk;
    }

    if (!overallOk) process.exit(1);
    return;
  }

  console.error("Usage: node scripts/material-compat.mjs <override-tarball|report>");
  process.exit(2);
}

const isMain = process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname);
if (isMain) {
  await runCli();
}
