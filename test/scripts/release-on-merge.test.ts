// test/scripts/release-on-merge.test.ts
//
// The release-on-merge gate: a version already on npm is a no-op, a commit not
// on main is refused, and registry failures fail closed.
import { afterEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  checkCommitOnMain, distTag, npmVersionPublished, packageIdentity, releaseGate,
} from "../../scripts/release-on-merge.mjs";

const roots: string[] = [];

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "addons-release-on-merge-"));
  roots.push(root);
  return root;
}

function writePackage(root: string, version: string): void {
  writeFileSync(join(root, "package.json"), JSON.stringify({ name: "material-addons", version }) + "\n");
}

function git(root: string, ...args: string[]): string {
  const result = spawnSync("git", ["-C", root, ...args], {
    encoding: "utf8",
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: "Fixture", GIT_AUTHOR_EMAIL: "fixture@example.invalid",
      GIT_COMMITTER_NAME: "Fixture", GIT_COMMITTER_EMAIL: "fixture@example.invalid",
    },
  });
  expect(result.status, result.stderr).toBe(0);
  return result.stdout.trim();
}

afterEach(() => {
  while (roots.length > 0) rmSync(roots.pop()!, { recursive: true, force: true });
});

describe("release-on-merge gate", () => {
  test("reads package.json and chooses the dist-tag rule", () => {
    const root = tempRoot();
    writePackage(root, "3.3.0");
    expect(packageIdentity(root)).toEqual({ name: "material-addons", version: "3.3.0" });
    expect(distTag("3.3.0")).toBe("latest");
    expect(distTag("3.3.0-next.0")).toBe("next");
  });

  test("asks the registry for one exact version and fails closed on errors", async () => {
    const urls: string[] = [];
    const fake = (status: number) => async (url: string) => {
      urls.push(url);
      return new Response("{}", { status });
    };
    await expect(npmVersionPublished({
      name: "material-addons", version: "3.2.0", registry: "https://registry.example/", fetchImpl: fake(200),
    })).resolves.toBe(true);
    await expect(npmVersionPublished({
      name: "material-addons", version: "3.3.0", registry: "https://registry.example/", fetchImpl: fake(404),
    })).resolves.toBe(false);
    await expect(npmVersionPublished({
      name: "material-addons", version: "3.3.0", registry: "https://registry.example", fetchImpl: fake(503),
    })).rejects.toThrow("HTTP 503");
    expect(urls).toEqual([
      "https://registry.example/material-addons/3.2.0",
      "https://registry.example/material-addons/3.3.0",
      "https://registry.example/material-addons/3.3.0",
    ]);
  });

  test("a published version is a no-op; an unpublished version needs a release", async () => {
    const root = tempRoot();
    writePackage(root, "3.2.0");
    const fetchImpl = (status: number) => async () => new Response("{}", { status });
    expect(await releaseGate({ root, fetchImpl: fetchImpl(200) })).toEqual({
      name: "material-addons", version: "3.2.0", published: true, release: false,
    });
    writePackage(root, "3.3.0");
    expect(await releaseGate({ root, fetchImpl: fetchImpl(404) })).toEqual({
      name: "material-addons", version: "3.3.0", published: false, release: true,
    });
  });

  test("the commit must be an ancestor of main; a commit only on next is refused", () => {
    const root = tempRoot();
    mkdirSync(join(root, "work"));
    const work = join(root, "work");
    git(work, "init", "-q", "--initial-branch=main");
    writePackage(work, "3.2.0");
    git(work, "add", "package.json");
    git(work, "commit", "-q", "-m", "release: bump material-addons to 3.2.0");
    const mainCommit = git(work, "rev-parse", "HEAD");
    git(work, "update-ref", "refs/remotes/origin/main", mainCommit);

    git(work, "switch", "-q", "-c", "next");
    writePackage(work, "3.3.0");
    git(work, "add", "package.json");
    git(work, "commit", "-q", "-m", "feat: next work");
    const nextCommit = git(work, "rev-parse", "HEAD");

    expect(() => checkCommitOnMain({ cwd: work, sha: mainCommit })).not.toThrow();
    expect(() => checkCommitOnMain({ cwd: work, sha: nextCommit })).toThrow("is not on origin/main; releases publish only from main");
    expect(() => checkCommitOnMain({ cwd: work, sha: "not-a-sha" })).toThrow("40-character commit SHA");
  });
});
