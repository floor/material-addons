// Release-on-merge gate for material-addons.
//
// A push to `main` publishes the version package.json names when npm does not
// already have it. The verify job runs this script twice before any check:
//   node scripts/release-on-merge.mjs check-main
//   node scripts/release-on-merge.mjs gate
//
// `check-main` refuses any commit that is not an ancestor of origin/main.
// `gate` reads package.json, asks the npm registry whether that exact version
// exists, and writes release=true|false, name and version to GITHUB_OUTPUT.
// A version already on npm is a no-op; registry failures fail closed.
import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const DEFAULT_REGISTRY = "https://registry.npmjs.org";

export function packageIdentity(root = process.cwd()) {
  const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  if (typeof manifest.name !== "string" || !manifest.name.trim()) {
    throw new Error("package.json has no package name");
  }
  if (typeof manifest.version !== "string" || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(manifest.version)) {
    throw new Error(`package.json has an invalid version: ${JSON.stringify(manifest.version)}`);
  }
  return { name: manifest.name, version: manifest.version };
}

/** Prereleases go under npm's next dist-tag; stable versions under latest. */
export function distTag(version) {
  return version.includes("-") ? "next" : "latest";
}

/** Ask the registry for one exact version; anything but 200/404 fails closed. */
export async function npmVersionPublished({
  name,
  version,
  registry = process.env.NPM_REGISTRY_URL || DEFAULT_REGISTRY,
  fetchImpl = fetch,
}) {
  const base = registry.replace(/\/+$/, "");
  const response = await fetchImpl(`${base}/${encodeURIComponent(name)}/${encodeURIComponent(version)}`, {
    headers: { Accept: "application/json" },
  });
  if (response.status === 200) return true;
  if (response.status === 404) return false;
  throw new Error(`npm registry returned HTTP ${response.status} for ${name}@${version}`);
}

/** Refuse a commit that is not an ancestor of main. */
export function checkCommitOnMain({
  cwd = process.cwd(),
  sha,
  mainRef = "origin/main",
  fetchRemote = false,
  git = (args, options = {}) => spawnSync("git", args, { cwd, encoding: "utf8", ...options }),
}) {
  if (typeof sha !== "string" || !/^[0-9a-f]{40}$/.test(sha)) {
    throw new Error(`GITHUB_SHA must be a 40-character commit SHA, got ${JSON.stringify(sha)}`);
  }
  if (fetchRemote) {
    const fetched = git(["fetch", "--no-tags", "origin", "main:refs/remotes/origin/main"]);
    if (fetched.status !== 0) {
      throw new Error(`could not fetch origin/main: ${(fetched.stderr || fetched.stdout || "").trim()}`);
    }
  }
  const ancestor = git(["merge-base", "--is-ancestor", sha, mainRef]);
  if (ancestor.status !== 0) {
    throw new Error(`the commit ${sha} is not on ${mainRef}; releases publish only from main`);
  }
}

/** The verify job's decision: release unless npm already has package.json's version. */
export async function releaseGate({ root = process.cwd(), registry, fetchImpl } = {}) {
  const { name, version } = packageIdentity(root);
  const published = await npmVersionPublished({ name, version, registry, fetchImpl });
  return { name, version, published, release: !published };
}

function appendOutputs(values) {
  const path = process.env.GITHUB_OUTPUT;
  if (!path) return;
  appendFileSync(path, Object.entries(values).map(([key, value]) => `${key}=${value}\n`).join(""));
}

async function main() {
  const [command] = process.argv.slice(2);
  if (command === "check-main") {
    let sha = process.env.GITHUB_SHA;
    if (!sha) sha = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
    try {
      checkCommitOnMain({ sha, fetchRemote: true });
      console.log(`Commit ${sha} is on origin/main.`);
    } catch (error) {
      console.error(`::error::${error.message}`);
      process.exit(1);
    }
    return;
  }
  if (command === "gate") {
    try {
      const result = await releaseGate();
      if (result.release) {
        console.log(`${result.name}@${result.version} is not on npm; verify will pack and publish it.`);
      } else {
        console.log(`${result.name}@${result.version} is already on npm; nothing to do.`);
      }
      appendOutputs({ release: result.release, name: result.name, version: result.version });
    } catch (error) {
      console.error(`::error::${error.message}`);
      process.exit(1);
    }
    return;
  }
  console.error("release-on-merge: usage: node scripts/release-on-merge.mjs <check-main|gate>");
  process.exit(2);
}

const invokedDirectly = process.argv[1]
  && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (invokedDirectly) await main();
