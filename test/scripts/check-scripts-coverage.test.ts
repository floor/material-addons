// test/scripts/check-scripts-coverage.test.ts
//
// Ensures every scripts/check-*.mjs file is executed by at least one CI step
// (directly via .github/workflows/ci.yml, via componentChecks() in
// scripts/check-components.mjs, or imported by a covered check script) so
// component checks cannot drop out silently when component.json files move.

import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { root } from "../../scripts/component-inventory.mjs";
import { componentChecks } from "../../scripts/generate-components.mjs";

const extractCheckScripts = (text: string): string[] =>
  [...text.matchAll(/scripts\/(check-[A-Za-z0-9_.-]+\.mjs)/g)].map((m) => m[1]);

const collectCoveredCheckScripts = (rootDir: string): Set<string> => {
  const ci = readFileSync(join(rootDir, ".github/workflows/ci.yml"), "utf8");
  const pkg = JSON.parse(readFileSync(join(rootDir, "package.json"), "utf8")) as {
    scripts?: Record<string, string>;
  };
  const pkgScripts = pkg.scripts ?? {};
  const covered = new Set<string>();

  const addFromCommand = (cmd: string): void => {
    for (const file of extractCheckScripts(cmd)) covered.add(file);
    for (const m of cmd.matchAll(/(?:bun|npm)\s+run\s+([A-Za-z0-9:_-]+)/g)) {
      const target = pkgScripts[m[1]];
      if (target) {
        for (const file of extractCheckScripts(target)) covered.add(file);
      }
    }
  };

  addFromCommand(ci);

  if (covered.has("check-components.mjs")) {
    for (const check of componentChecks(rootDir)) {
      addFromCommand(check.command);
    }
  }

  // Follow relative imports from covered scripts (e.g. helper check modules).
  const queue = [...covered];
  while (queue.length > 0) {
    const file = queue.pop()!;
    const source = readFileSync(join(rootDir, "scripts", file), "utf8");
    for (const m of source.matchAll(/from\s+["']\.\/(check-[A-Za-z0-9_.-]+\.mjs)["']/g)) {
      if (!covered.has(m[1])) {
        covered.add(m[1]);
        queue.push(m[1]);
      }
    }
  }

  return covered;
};

describe("CI check script coverage", () => {
  test("every scripts/check-*.mjs file is run by CI", () => {
    const onDisk = readdirSync(join(root, "scripts"))
      .filter((name) => /^check-.*\.mjs$/.test(name))
      .sort();
    const covered = collectCoveredCheckScripts(root);
    const uncovered = onDisk.filter((file) => !covered.has(file));
    expect(uncovered).toEqual([]);
  });
});
