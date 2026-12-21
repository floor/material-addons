import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  COMPAT_LABEL,
  COMPAT_MARKER,
  decideIssueAction,
  findRollingCompatIssue,
  formatCompatIssueBody,
  formatCompatIssueTitle,
  formatCompatSummary,
  overrideMaterialFromTarball,
  type CompatJobReport,
  type CompatRunReport,
} from "../scripts/material-compat.mjs";

const WORKFLOW_PATH = resolve(import.meta.dir, "../.github/workflows/material-compat.yml");

const GREEN_JOBS: CompatJobReport[] = [
  {
    id: "npm-latest",
    label: "npm latest",
    result: "success",
    materialVersion: "3.21.1",
    materialRef: "npm:material@3.21.1",
  },
  {
    id: "material-next",
    label: "material next",
    result: "success",
    materialVersion: "3.21.1",
    materialSha: "c45bb37684b91b142c401a9c94065bc104af0860",
    materialRef: "floor/material@next",
  },
];

const RED_REPORT: CompatRunReport = {
  repository: "floor/material-addons",
  addonsRef: "next",
  addonsSha: "8f18af4000000000000000000000000000000000",
  runId: "9001",
  runUrl: "https://github.com/floor/material-addons/actions/runs/9001",
  checkedAt: "2026-12-21T04:47:00Z",
  jobs: [
    {
      id: "npm-latest",
      label: "npm latest",
      result: "failure",
      materialVersion: "3.21.1",
      materialRef: "npm:material@3.21.1",
      failedStep: "Component and packed README browser checks",
    },
    {
      id: "material-next",
      label: "material next",
      result: "success",
      materialVersion: "3.21.1",
      materialSha: "c45bb37684b91b142c401a9c94065bc104af0860",
      materialRef: "floor/material@next",
    },
  ],
};

describe("material-compat issue state machine", () => {
  test("stays silent when both jobs are green and no issue is open", () => {
    const report: CompatRunReport = { ...RED_REPORT, jobs: GREEN_JOBS };
    const decision = decideIssueAction(report, []);
    expect(decision.action).toBe("noop");
    expect(decision.overallOk).toBe(true);
  });

  test("opens one issue labelled material-compat when a job fails and none is open", () => {
    const decision = decideIssueAction(RED_REPORT, []);
    expect(decision.action).toBe("open");
    expect(decision.overallOk).toBe(false);
    expect(COMPAT_LABEL).toBe("material-compat");

    const title = formatCompatIssueTitle(RED_REPORT);
    const body = formatCompatIssueBody(RED_REPORT);
    expect(title).toContain("Material compatibility");
    expect(body).toContain(COMPAT_MARKER);
    expect(body).toContain("3.21.1");
    expect(body).toContain("c45bb37");
    expect(body).toContain("Component and packed README browser checks");
    expect(body).toContain("https://github.com/floor/material-addons/actions/runs/9001");
  });

  test("updates the existing open issue in place rather than opening a second one", () => {
    const openIssues = [
      { number: 42, body: `${COMPAT_MARKER}\nprevious failure` },
      { number: 99, body: "unrelated issue" },
    ];
    expect(findRollingCompatIssue(openIssues)?.number).toBe(42);
    const decision = decideIssueAction(RED_REPORT, openIssues);
    expect(decision.action).toBe("update");
    expect(decision.issueNumber).toBe(42);
  });

  test("closes the open issue when both jobs return green", () => {
    const openIssues = [{ number: 42, body: `${COMPAT_MARKER}\nprevious failure` }];
    const greenReport: CompatRunReport = { ...RED_REPORT, jobs: GREEN_JOBS };
    const decision = decideIssueAction(greenReport, openIssues);
    expect(decision.action).toBe("close");
    expect(decision.issueNumber).toBe(42);
    expect(decision.overallOk).toBe(true);

    const body = formatCompatIssueBody(greenReport);
    expect(body).toContain("passing");
    expect(body).toContain("3.21.1");
    expect(body).toContain("c45bb37");
  });

  test("formats job summary with material versions, commits, and failing steps", () => {
    const summary = formatCompatSummary(RED_REPORT);
    expect(summary).toContain("## Material compatibility");
    expect(summary).toContain("| npm latest | failure | `3.21.1` |");
    expect(summary).toContain("| material next | success | `3.21.1` (`c45bb37`) |");
    expect(summary).toContain("Component and packed README browser checks");
  });

  test("prefers tested checkout addonsSha from both jobs over fallback and shows both if next moved between jobs", () => {
    const sameCheckout: CompatRunReport = {
      ...RED_REPORT,
      addonsSha: "",
      jobs: RED_REPORT.jobs.map((job) => ({ ...job, addonsSha: "1111111aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" })),
    };
    expect(formatCompatSummary(sameCheckout)).toContain("- **material-addons:** `next` (`1111111`)");

    const movedBetweenJobs: CompatRunReport = {
      ...RED_REPORT,
      addonsSha: "",
      jobs: [
        { ...RED_REPORT.jobs[0]!, addonsSha: "1111111aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" },
        { ...RED_REPORT.jobs[1]!, addonsSha: "2222222bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb" },
      ],
    };
    expect(formatCompatSummary(movedBetweenJobs)).toContain(
      "- **material-addons:** `next` (npm latest: `1111111`, material next: `2222222`)",
    );
  });
});

describe("material-compat tarball override and planted break", () => {
  test("overrides node_modules/material from a tarball without changing package.json, and catches a planted break", () => {
    const tempRoot = mkdtempSync(join(tmpdir(), "material-compat-test-"));
    try {
      // Create a minimal consumer checkout with pinned material 3.20.1.
      const pkgJson = JSON.stringify({ name: "fixture-addons", devDependencies: { material: "3.20.1" } }, null, 2);
      writeFileSync(join(tempRoot, "package.json"), pkgJson);
      mkdirSync(join(tempRoot, "node_modules/material"), { recursive: true });
      writeFileSync(join(tempRoot, "node_modules/material/package.json"), JSON.stringify({ name: "material", version: "3.20.1" }));
      writeFileSync(join(tempRoot, "node_modules/material/index.js"), "export const createButton = () => 'ok';\n");

      // Helper to pack a synthetic material tarball.
      const makeTarball = (name: string, version: string, indexSource: string): string => {
        const stage = join(tempRoot, `stage-${name}`);
        mkdirSync(join(stage, "package"), { recursive: true });
        writeFileSync(
          join(stage, "package/package.json"),
          JSON.stringify({ name: "material", version, type: "module", exports: { ".": "./index.js" } }),
        );
        writeFileSync(join(stage, "package/index.js"), indexSource);
        const tgz = join(tempRoot, `material-${name}.tgz`);
        const tar = spawnSync("tar", ["-czf", tgz, "-C", stage, "package"], { encoding: "utf8" });
        expect(tar.status).toBe(0);
        return tgz;
      };

      // 1. Intact material 3.21.1 tarball -> consumer import passes (GREEN).
      const goodTgz = makeTarball("good", "3.21.1", "export const createButton = () => 'ok';\n");
      const installedGood = overrideMaterialFromTarball({ root: tempRoot, tarballPath: goodTgz });
      expect(installedGood).toEqual({ name: "material", version: "3.21.1" });
      expect(readFileSync(join(tempRoot, "package.json"), "utf8")).toBe(pkgJson);

      const greenCheck = spawnSync(
        process.execPath,
        ["--input-type=module", "-e", "import { createButton } from 'material'; if (createButton() !== 'ok') process.exit(1);"],
        { cwd: tempRoot, encoding: "utf8" },
      );
      expect(greenCheck.status).toBe(0);

      // 2. Planted break: remove createButton export -> consumer import fails (RED).
      const brokenTgz = makeTarball("broken", "3.21.1-planted", "export const renamedButton = () => 'broken';\n");
      const installedBroken = overrideMaterialFromTarball({ root: tempRoot, tarballPath: brokenTgz });
      expect(installedBroken).toEqual({ name: "material", version: "3.21.1-planted" });
      expect(readFileSync(join(tempRoot, "package.json"), "utf8")).toBe(pkgJson);
      expect(existsSync(join(tempRoot, "node_modules/material/index.js"))).toBe(true);

      const redCheck = spawnSync(
        process.execPath,
        ["--input-type=module", "-e", "import { createButton } from 'material'; createButton();"],
        { cwd: tempRoot, encoding: "utf8" },
      );
      expect(redCheck.status).not.toBe(0);
    } finally {
      rmSync(tempRoot, { recursive: true, force: true });
    }
  });
});

describe("material-compat workflow file", () => {
  test("defines schedule, workflow_dispatch, both compat jobs, and least-privilege issue reporting", () => {
    const workflow = readFileSync(WORKFLOW_PATH, "utf8");
    expect(workflow).toContain("schedule:");
    expect(workflow).toContain("workflow_dispatch:");
    expect(workflow).not.toContain("pull_request_target");
    expect(workflow).toContain("npm-latest:");
    expect(workflow).toContain("material-next:");
    expect(workflow).toContain("report:");
    expect(workflow).toContain("issues: write");
    expect(workflow).toContain("scripts/material-compat.mjs");
  });

  test("records tested add-ons revision via git rev-parse HEAD in both jobs instead of github.sha", () => {
    const workflow = readFileSync(WORKFLOW_PATH, "utf8");
    const revParseMatches = workflow.match(/git rev-parse HEAD/g) ?? [];
    expect(revParseMatches).toHaveLength(2);
    expect(workflow).toContain("NPM_LATEST_ADDONS_SHA: ${{ needs.npm-latest.outputs.addons_sha }}");
    expect(workflow).toContain("MATERIAL_NEXT_ADDONS_SHA: ${{ needs.material-next.outputs.addons_sha }}");
    expect(workflow).not.toContain("ADDONS_SHA: ${{ github.sha }}");
  });
});
