// Tree-shaking and size check for the unified chart component.
//
// Bundles a 2-line consumer app per chart type against the built
// `dist/components/chart/index.mjs`, asserting that:
//   1. The bundle contains the requested type's marker (`mtrl-chart--<name>`).
//   2. None of the other six chart type markers leak into the bundle.
//   3. The gzipped JS size stays at or below the audit baseline.
//
//   bun run build --production && bun scripts/check-chart-bundle.mjs

import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { gzipSync } from "node:zlib";

const DIST = resolve("dist/components/chart/index.mjs");
if (!existsSync(DIST)) {
  console.error(`check-chart-bundle: ${DIST} is missing; run \`bun run build --production\` first.`);
  process.exit(2);
}

const ALL_MARKERS = [
  "mtrl-chart--bar",
  "mtrl-chart--line",
  "mtrl-chart--scatter",
  "mtrl-chart--pie",
  "mtrl-chart--radar",
  "mtrl-chart--sparkline",
  "mtrl-chart--gauge",
];

// Each entry checks one chart type against its single-type gzipped JS audit baseline.
const CASES = [
  {
    name: "bar",
    exportName: "chartBar",
    marker: "mtrl-chart--bar",
    baselineBytes: 9508,
    sampleData: "{ series: [] }",
  },
  {
    name: "line",
    exportName: "chartLine",
    marker: "mtrl-chart--line",
    baselineBytes: 10153,
    sampleData: "{ series: [] }",
  },
  {
    name: "scatter",
    exportName: "chartScatter",
    marker: "mtrl-chart--scatter",
    baselineBytes: 8454,
    sampleData: "{ series: [] }",
  },
  {
    name: "pie",
    exportName: "chartPie",
    marker: "mtrl-chart--pie",
    baselineBytes: 7904,
    sampleData: "{ slices: [] }",
  },
  {
    name: "radar",
    exportName: "chartRadar",
    marker: "mtrl-chart--radar",
    baselineBytes: 8599,
    sampleData: "{ series: [] }",
  },
  {
    name: "sparkline",
    exportName: "chartSparkline",
    marker: "mtrl-chart--sparkline",
    baselineBytes: 7237,
    sampleData: "{ points: [] }",
  },
  {
    name: "gauge",
    exportName: "chartGauge",
    marker: "mtrl-chart--gauge",
    // Measured post-Step-5 size (3,292 B vs 3,245 B standalone 3.3.0 gauge;
    // +47 B is the shared createChart frame's on/off/emit event surface).
    baselineBytes: 3292,
    sampleData: "{ value: 42 }",
  },
];

const work = mkdtempSync(join(tmpdir(), "mtrl-chart-bundle-"));
const failures = [];

try {
  for (const spec of CASES) {
    const entry = join(work, `app-${spec.name}.mjs`);
    writeFileSync(
      entry,
      `import { createChart, ${spec.exportName} } from ${JSON.stringify(DIST)};\n`
      + `export const chart = createChart({ type: ${spec.exportName}, data: ${spec.sampleData} });\n`,
    );

    const result = await Bun.build({
      entrypoints: [entry],
      minify: true,
      format: "esm",
      target: "browser",
      external: ["material"],
    });
    if (!result.success) {
      throw new Error(`Bun.build failed for ${spec.name}: ${result.logs.map((l) => l.message).join("; ")}`);
    }

    const code = await result.outputs[0].text();
    const gzipBytes = gzipSync(Buffer.from(code)).length;
    const rawBytes = Buffer.byteLength(code);

    const hasOwn = code.includes(spec.marker);
    const leaked = ALL_MARKERS.filter((m) => m !== spec.marker && code.includes(m));
    const overBudget = gzipBytes > spec.baselineBytes;

    console.log(
      `chart:${spec.name}  raw=${rawBytes} B  gzip=${gzipBytes} B  baseline=${spec.baselineBytes} B`
      + `  own=${hasOwn ? "ok" : "MISSING"}  leaked=${leaked.length ? leaked.join(",") : "none"}`,
    );

    if (!hasOwn) failures.push(`${spec.name}: missing own marker ${spec.marker}`);
    if (leaked.length) failures.push(`${spec.name}: leaked unused chart type markers: ${leaked.join(", ")}`);
    if (overBudget) {
      failures.push(`${spec.name}: gzipped JS ${gzipBytes} B exceeds baseline ${spec.baselineBytes} B`);
    }
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}

if (failures.length) {
  console.error("check-chart-bundle FAILED:");
  for (const line of failures) console.error(`  - ${line}`);
  process.exit(1);
}

assert.equal(failures.length, 0);
console.log("check-chart-bundle: PASS");
