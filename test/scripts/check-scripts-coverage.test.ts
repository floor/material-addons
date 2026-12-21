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
  [...text.matchAll(/(?:^|[\s"'=])scripts\/(check-[A-Za-z0-9_.-]+\.mjs)(?=$|[\s"'&;|)])/g)].map((m) => m[1]);

const extractCiRunCommands = (yaml: string): string[] => {
  const lines = yaml.split(/\r?\n/);
  const out: string[] = [];
  let blockIndent: number | null = null;

  const stripComment = (line: string): string => line.replace(/(?:^|\s+)#.*$/, "");

  for (const raw of lines) {
    if (blockIndent !== null) {
      if (raw.trim() === "") continue;
      const indent = raw.match(/^\s*/)![0].length;
      if (indent > blockIndent) {
        const cleaned = stripComment(raw).trim();
        if (cleaned) out.push(cleaned);
        continue;
      }
      blockIndent = null;
    }

    const cleaned = stripComment(raw);
    const match = cleaned.match(/^(\s*)(?:-\s+)?run:\s*(.*)$/);
    if (!match) continue;
    const indent = match[1].length;
    const value = match[2].trim();
    if (/^[|>][-+]?$/.test(value)) {
      blockIndent = indent;
    } else if (value) {
      out.push(value);
    }
  }
  return out.flatMap((line) => line.split(/\s*(?:&&|\|\||;)\s*/).map((part) => part.trim()).filter(Boolean));
};

const jsTranspiler = new Bun.Transpiler({ loader: "js" });

const resolvePackageRuns = (cmd: string, pkgScripts: Record<string, string | undefined>): string => {
  const expand = (text: string, active: Set<string>): string =>
    text.replace(
      /((?:bun|npm)\s+run\s+([A-Za-z0-9:_-]+))(?:\s+--(?=\s|$))?(?=$|[\s"'&;|)])/g,
      (_whole, _invocation: string, name: string) => {
        if (active.has(name)) {
          throw new Error(`Cyclic package script: ${[...active, name].join(" -> ")}`);
        }
        const target = pkgScripts[name];
        if (target === undefined) {
          throw new Error(`Missing package script: ${name}`);
        }
        const next = new Set(active);
        next.add(name);
        return expand(target, next);
      },
    );
  return expand(cmd, new Set());
};

const collectCoveredCheckScripts = (
  rootDir: string,
  ciOverride?: string,
  sourceOverrides?: Map<string, string>,
  pkgScriptsOverride?: Record<string, string | undefined>,
): Set<string> => {
  const ci = ciOverride ?? readFileSync(join(rootDir, ".github/workflows/ci.yml"), "utf8");
  const pkg = JSON.parse(readFileSync(join(rootDir, "package.json"), "utf8")) as {
    scripts?: Record<string, string>;
  };
  const pkgScripts: Record<string, string | undefined> = { ...(pkg.scripts ?? {}), ...(pkgScriptsOverride ?? {}) };
  const covered = new Set<string>();

  const addFromCommand = (cmd: string): void => {
    for (const file of extractCheckScripts(resolvePackageRuns(cmd, pkgScripts))) covered.add(file);
  };

  let allComponentChecks = false;
  const namedComponentChecks = new Set<string>();
  const commands = extractCiRunCommands(ci).flatMap((cmd) =>
    resolvePackageRuns(cmd, pkgScripts)
      .split(/\s*(?:&&|\|\||;)\s*/)
      .map((part) => part.trim())
      .filter(Boolean),
  );

  for (const cmd of commands) {
    const compMatch = cmd.match(
      /(?:(?:node|bun)\s+scripts\/check-components\.mjs)(?=$|\s)(.*)$/,
    );
    if (compMatch) {
      covered.add("check-components.mjs");
      const rawArgs = compMatch[1].trim().split(/\s+/).filter(Boolean);
      const sep = rawArgs.indexOf("--");
      const names = (sep === -1 ? rawArgs : rawArgs.slice(0, sep)).filter((arg) => !arg.startsWith("-"));
      if (names.length === 0) allComponentChecks = true;
      else for (const name of names) namedComponentChecks.add(name);
      continue;
    }
    addFromCommand(cmd);
  }

  if (allComponentChecks || namedComponentChecks.size > 0) {
    for (const check of componentChecks(rootDir)) {
      const shortName = check.script.replace(/^check:/, "");
      if (allComponentChecks || namedComponentChecks.has(shortName)) {
        addFromCommand(check.command);
      }
    }
  }

  // Follow real static ES imports from covered scripts (ignores comments and strings).
  const queue = [...covered];
  while (queue.length > 0) {
    const file = queue.pop()!;
    const source = sourceOverrides?.get(file) ?? readFileSync(join(rootDir, "scripts", file), "utf8");
    for (const imp of jsTranspiler.scanImports(source)) {
      const m = imp.path.match(/^\.\/(check-[A-Za-z0-9_.-]+\.mjs)$/);
      if (m && !covered.has(m[1])) {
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

  test("ignores check scripts mentioned only in YAML comments or non-run fields", () => {
    const fakeCi = [
      "jobs:",
      "  check:",
      "    steps:",
      "      # see scripts/check-demo-hole.mjs",
      "      - name: Mention scripts/check-name-only.mjs",
      "        run: echo ok # scripts/check-inline-comment.mjs",
      "      - name: Multiline block",
      "        run: |",
      "          # node scripts/check-block-comment.mjs",
      "          echo ok",
    ].join("\n");
    const covered = collectCoveredCheckScripts(root, fakeCi);
    expect(covered.has("check-demo-hole.mjs")).toBe(false);
    expect(covered.has("check-name-only.mjs")).toBe(false);
    expect(covered.has("check-inline-comment.mjs")).toBe(false);
    expect(covered.has("check-block-comment.mjs")).toBe(false);
  });

  test("ignores commented imports inside a covered script's source (1b)", () => {
    const fakeSources = new Map([
      ["check-entry.mjs", [
        "// import './check-line-comment-import.mjs';",
        "/* import { x } from './check-block-comment-import.mjs'; */",
        "const s = \"import './check-string-import.mjs'\";",
        "import { ok } from './check-real-helper.mjs';",
      ].join("\n")],
      ["check-real-helper.mjs", "export const ok = 1;"],
    ]);
    const fakeCi = "jobs:\n  check:\n    steps:\n      - run: node scripts/check-entry.mjs\n";
    const covered = collectCoveredCheckScripts(root, fakeCi, fakeSources);
    expect(covered.has("check-real-helper.mjs")).toBe(true);
    expect(covered.has("check-line-comment-import.mjs")).toBe(false);
    expect(covered.has("check-block-comment-import.mjs")).toBe(false);
    expect(covered.has("check-string-import.mjs")).toBe(false);
  });

  test("counts only named component checks when check:components runs with names (2)", () => {
    const fakeCi = "jobs:\n  check:\n    steps:\n      - run: bun run check:components avatar\n";
    const covered = collectCoveredCheckScripts(root, fakeCi);
    expect(covered.has("check-avatar.mjs")).toBe(true);
    expect(covered.has("check-bar-chart.mjs")).toBe(false);
    expect(covered.has("check-rating.mjs")).toBe(false);
  });

  test("requires an end boundary so scripts/check-foo.mjs.bak does not match check-foo.mjs (3)", () => {
    const fakeCi = "jobs:\n  check:\n    steps:\n      - run: ls scripts/check-foo.mjs.bak scripts/check-bar.mjs2\n";
    const covered = collectCoveredCheckScripts(root, fakeCi);
    expect(covered.has("check-foo.mjs")).toBe(false);
    expect(covered.has("check-bar.mjs")).toBe(false);
  });

  test("follows bun run check:components into package.json scripts and reads names there (4)", () => {
    const fakeCi = "jobs:\n  check:\n    steps:\n      - run: bun run check:components\n";
    const covered = collectCoveredCheckScripts(root, fakeCi, undefined, {
      "check:components": "node scripts/check-components.mjs avatar",
    });
    expect(covered.has("check-components.mjs")).toBe(true);
    expect(covered.has("check-avatar.mjs")).toBe(true);
    expect(covered.has("check-bar-chart.mjs")).toBe(false);
    expect(covered.has("check-rating.mjs")).toBe(false);
  });

  test("follows nested package scripts and reads names from script and invocation (5)", () => {
    const fakeCi = "jobs:\n  check:\n    steps:\n      - run: bun run check:components rating\n";
    const covered = collectCoveredCheckScripts(root, fakeCi, undefined, {
      "check:components": "bun run check:components:inner",
      "check:components:inner": "node scripts/check-components.mjs avatar",
    });
    expect(covered.has("check-components.mjs")).toBe(true);
    expect(covered.has("check-avatar.mjs")).toBe(true);
    expect(covered.has("check-rating.mjs")).toBe(true);
    expect(covered.has("check-bar-chart.mjs")).toBe(false);
  });

  test("fails when the check:components package script is missing (6)", () => {
    const fakeCi = "jobs:\n  check:\n    steps:\n      - run: bun run check:components\n";
    expect(() =>
      collectCoveredCheckScripts(root, fakeCi, undefined, { "check:components": undefined }),
    ).toThrow(/Missing package script: check:components/);
  });

  test("fails when package scripts form a cycle (7)", () => {
    const fakeCi = "jobs:\n  check:\n    steps:\n      - run: bun run check:components\n";
    expect(() =>
      collectCoveredCheckScripts(root, fakeCi, undefined, {
        "check:components": "bun run check:components:inner",
        "check:components:inner": "bun run check:components",
      }),
    ).toThrow(/Cyclic package script/);
  });

  test("strips the runner -- separator before reading names (8)", () => {
    for (const runner of ["npm run", "bun run"]) {
      const fakeCi = `jobs:\n  check:\n    steps:\n      - run: ${runner} check:components -- rating\n`;
      const covered = collectCoveredCheckScripts(root, fakeCi, undefined, {
        "check:components": "node scripts/check-components.mjs",
      });
      expect(covered.has("check-components.mjs")).toBe(true);
      expect(covered.has("check-rating.mjs")).toBe(true);
      expect(covered.has("check-avatar.mjs")).toBe(false);
      expect(covered.has("check-bar-chart.mjs")).toBe(false);
    }
  });
});
