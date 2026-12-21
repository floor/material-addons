// Parity check for step 5: compares createChart({ type }) against the six
// legacy chart factories published in material-addons@3.3.0 across 200 seeded
// configs per type (1,200 total).
//
//   bun scripts/check-chart-parity-330.mjs

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";
import {
  chartBar,
  chartGauge,
  chartLine,
  chartPie,
  chartRadar,
  chartScatter,
  chartSparkline,
  createChart,
} from "../src/components/chart/index.ts";

const dom = new JSDOM("<!doctype html><html><body></body></html>");
for (const key of ["window", "document", "HTMLElement", "SVGElement", "Element", "Node", "Event", "CustomEvent", "KeyboardEvent", "getComputedStyle", "ResizeObserver"]) {
  if (key in dom.window) Object.defineProperty(globalThis, key, { value: dom.window[key], configurable: true, writable: true });
}

const work = mkdtempSync(join(tmpdir(), "mtrl-chart-parity-330-"));
try {
  writeFileSync(join(work, "package.json"), JSON.stringify({ name: "parity-330", private: true }));
  execFileSync("bun", ["add", "material-addons@3.3.0", "--no-save"], { cwd: work, stdio: "pipe" });
  const localMaterial = resolve("node_modules/material");
  const tmpMaterial = join(work, "node_modules/material");
  rmSync(tmpMaterial, { recursive: true, force: true });
  symlinkSync(localMaterial, tmpMaterial, "dir");

  const oldPkg = await import(pathToFileURL(join(work, "node_modules/material-addons/dist/components/index.mjs")).href);
  const {
    createBarChart,
    createLineChart,
    createScatterChart,
    createPieChart,
    createRadarChart,
    createSparkline,
    createGauge,
  } = oldPkg;

  const MISSING = Symbol("missing");
  const createRng = (seed) => {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const pick = (rng, list) => list[Math.floor(rng() * list.length)];
  const dirty = (rng, right) => {
    if (rng() < 0.45) return right();
    return pick(rng, [
      MISSING,
      undefined,
      null,
      "",
      0,
      42,
      "24",
      true,
      false,
      { bad: 1 },
      { [Symbol.toStringTag]: "Date" },
      new Date("2026-01-15T00:00:00Z"),
      new Date("invalid"),
    ]);
  };
  const obj = (entries) => {
    const out = {};
    for (const [k, v] of entries) if (v !== MISSING) out[k] = v;
    return out;
  };
  const genOptions = (rng, spec) =>
    obj(Object.keys(spec).map((key) => [key, dirty(rng, spec[key])]));
  const fmtVal = (rng) => pick(rng, [(v) => `${v}!`, () => ""]);
  const maybeClass = (rng) => dirty(rng, () => pick(rng, ["cls-a", ["cls-a", "cls-b"]]));
  const maybeDomain = (rng) => dirty(rng, () => pick(rng, [[0, 50], [5, 5], [-10, 20]]));

  const LEGACY_ROOTS = new Set([
    "mtrl-bar-chart",
    "mtrl-line-chart",
    "mtrl-scatter-chart",
    "mtrl-pie-chart",
    "mtrl-radar-chart",
    "mtrl-sparkline",
    "mtrl-gauge",
    "mtrl-chart--bar",
    "mtrl-chart--line",
    "mtrl-chart--scatter",
    "mtrl-chart--pie",
    "mtrl-chart--radar",
    "mtrl-chart--sparkline",
    "mtrl-chart--gauge",
  ]);

  const snapCommon = (el) => ({
    tag: el.tagName,
    classes: [...el.classList].filter((c) => !LEGACY_ROOTS.has(c)).sort(),
    ariaLabel: el.getAttribute("aria-label"),
    svgRole: el.querySelector("svg.mtrl-chart__plot")?.getAttribute("role"),
    svgAriaLabel: el.querySelector("svg.mtrl-chart__plot")?.getAttribute("aria-label"),
    marks: [...el.querySelectorAll("[class*='__mark'], .mtrl-scatter-chart__point")].map((m) => ({
      tag: m.tagName,
      series: m.getAttribute("data-series"),
      point: m.getAttribute("data-point"),
      x: m.getAttribute("x"),
      y: m.getAttribute("y"),
      w: m.getAttribute("width"),
      h: m.getAttribute("height"),
      cx: m.getAttribute("cx"),
      cy: m.getAttribute("cy"),
      d: m.getAttribute("d"),
    })),
    ticks: [...el.querySelectorAll(".mtrl-chart__tick-label")].map((n) => n.textContent),
    axisTitles: [...el.querySelectorAll(".mtrl-chart__axis-title")].map((n) => n.textContent),
    legend: [...el.querySelectorAll(".mtrl-chart__legend-item")].map((n) => n.textContent),
    rows: [...el.querySelectorAll("tbody tr")].map((tr) => [...tr.cells].map((c) => c.textContent)),
  });

  const runPair = (name, i, makeLegacy, makeUnified, extraSnap = () => ({})) => {
    document.body.replaceChildren();
    let legacyErr = null;
    let unifiedErr = null;
    let legacy = null;
    let unified = null;
    try { legacy = makeLegacy(); document.body.append(legacy.element); } catch (e) { legacyErr = e instanceof Error ? e.name : String(e); }
    try { unified = makeUnified(); document.body.append(unified.element); } catch (e) { unifiedErr = e instanceof Error ? e.name : String(e); }
    try {
      assert.equal(unifiedErr, legacyErr, `${name}[${i}] error mismatch`);
      if (legacy && unified) {
        assert.deepEqual(unified.getData(), legacy.getData(), `${name}[${i}] getData mismatch`);
        assert.deepEqual(unified.getOptions(), legacy.getOptions(), `${name}[${i}] getOptions mismatch`);
        assert.deepEqual(
          { ...snapCommon(unified.element), ...extraSnap(unified.element) },
          { ...snapCommon(legacy.element), ...extraSnap(legacy.element) },
          `${name}[${i}] markup mismatch`,
        );
      }
    } finally {
      legacy?.destroy();
      unified?.destroy();
    }
  };

  const N = 200;

  // Bar
  {
    const rng = createRng(0xba120001);
    const cats = ["q1", "q2", "q3"];
    for (let i = 0; i < N; i++) {
      const series = Array.from({ length: Math.floor(rng() * 3) }, (_, si) => obj([
        ["id", dirty(rng, () => `s${si}`)],
        ["label", dirty(rng, () => `Series ${si}`)],
        ["points", dirty(rng, () => Array.from({ length: Math.floor(rng() * 4) }, (_, pi) => obj([
          ["id", dirty(rng, () => `p${si}_${pi}`)],
          ["category", dirty(rng, () => pick(rng, cats))],
          ["value", dirty(rng, () => Math.round(rng() * 30) - 5)],
          ["label", dirty(rng, () => `P${pi}`)],
          ["unit", dirty(rng, () => "M")],
        ])))],
      ]));
      const cfg = obj([
        ["data", obj([["categories", dirty(rng, () => ["q1", "q2"])], ["series", dirty(rng, () => series)]])],
        ["options", genOptions(rng, {
          orientation: () => pick(rng, ["vertical", "horizontal"]),
          stacked: () => rng() < 0.5,
          title: () => "Title",
          summary: () => "Summary",
          ariaLabel: () => "Custom bar",
          unit: () => "%",
          formatValue: () => fmtVal(rng),
          legend: () => rng() < 0.5,
          table: () => rng() < 0.5,
          categoryAxisLabel: () => "Cat",
          valueAxisLabel: () => "Val",
          height: () => 220,
          minTickSpacing: () => 40,
          includeZero: () => rng() < 0.5,
          domain: () => pick(rng, [[0, 50], [5, 5], [-10, 20]]),
        })],
        ["class", maybeClass(rng)],
        ["className", maybeClass(rng)],
      ]);
      runPair("bar", i, () => createBarChart(cfg), () => createChart({ type: chartBar, ...cfg }));
    }
  }

  // Line
  {
    const rng = createRng(0x114e0002);
    const xKinds = [
      () => pick(rng, ["q1", "q2", "q3"]),
      () => Math.round(rng() * 10),
      () => pick(rng, [new Date("2026-01-01T00:00:00Z"), new Date("2026-02-01T00:00:00Z")]),
    ];
    for (let i = 0; i < N; i++) {
      const xGen = pick(rng, xKinds);
      const series = Array.from({ length: Math.floor(rng() * 3) }, (_, si) => obj([
        ["id", dirty(rng, () => `s${si}`)],
        ["label", dirty(rng, () => `Series ${si}`)],
        ["points", dirty(rng, () => Array.from({ length: Math.floor(rng() * 4) }, (_, pi) => obj([
          ["id", dirty(rng, () => `p${si}_${pi}`)],
          ["x", dirty(rng, xGen)],
          ["y", dirty(rng, () => Math.round(rng() * 30) - 5)],
          ["label", dirty(rng, () => `P${pi}`)],
          ["unit", dirty(rng, () => "M")],
        ])))],
      ]));
      const cfg = obj([
        ["data", obj([["categories", dirty(rng, () => ["q1", "q2"])], ["series", dirty(rng, () => series)]])],
        ["options", genOptions(rng, {
          area: () => rng() < 0.5,
          xScale: () => pick(rng, ["category", "linear", "time"]),
          title: () => "Title",
          summary: () => "Summary",
          ariaLabel: () => "Custom line",
          unit: () => "%",
          formatValue: () => fmtVal(rng),
          formatX: () => pick(rng, [(x) => `[${String(x)}]`, () => ""]),
          legend: () => rng() < 0.5,
          table: () => rng() < 0.5,
          xAxisLabel: () => "X",
          valueAxisLabel: () => "Y",
          height: () => 220,
          minTickSpacing: () => 40,
          includeZero: () => rng() < 0.5,
          domain: () => pick(rng, [[0, 50], [5, 5], [-10, 20]]),
        })],
        ["class", maybeClass(rng)],
        ["className", maybeClass(rng)],
      ]);
      runPair("line", i, () => createLineChart(cfg), () => createChart({ type: chartLine, ...cfg }));
    }
  }

  // Scatter
  {
    const rng = createRng(0x5ca70003);
    for (let i = 0; i < N; i++) {
      const series = Array.from({ length: Math.floor(rng() * 3) }, (_, si) => obj([
        ["id", dirty(rng, () => `s${si}`)],
        ["label", dirty(rng, () => `Series ${si}`)],
        ["points", dirty(rng, () => Array.from({ length: Math.floor(rng() * 4) }, (_, pi) => obj([
          ["id", dirty(rng, () => `p${si}_${pi}`)],
          ["x", dirty(rng, () => Math.round(rng() * 20))],
          ["y", dirty(rng, () => Math.round(rng() * 30) - 5)],
          ["label", dirty(rng, () => `P${pi}`)],
          ["unit", dirty(rng, () => "M")],
        ])))],
      ]));
      const cfg = obj([
        ["data", obj([["series", dirty(rng, () => series)]])],
        ["options", genOptions(rng, {
          title: () => "Title",
          summary: () => "Summary",
          ariaLabel: () => "Custom scatter",
          unit: () => "%",
          formatValue: () => fmtVal(rng),
          formatX: () => pick(rng, [(x) => `[${x}]`, () => ""]),
          legend: () => rng() < 0.5,
          table: () => rng() < 0.5,
          xAxisLabel: () => "X",
          valueAxisLabel: () => "Y",
          height: () => 220,
          minTickSpacing: () => 40,
          includeZero: () => rng() < 0.5,
          domain: () => maybeDomain(rng),
          xDomain: () => maybeDomain(rng),
        })],
        ["class", maybeClass(rng)],
        ["className", maybeClass(rng)],
      ]);
      runPair("scatter", i, () => createScatterChart(cfg), () => createChart({ type: chartScatter, ...cfg }));
    }
  }

  // Pie
  {
    const rng = createRng(0x91e00004);
    for (let i = 0; i < N; i++) {
      const slices = Array.from({ length: Math.floor(rng() * 5) }, (_, si) => obj([
        ["id", dirty(rng, () => `sl${si}`)],
        ["label", dirty(rng, () => `Slice ${si}`)],
        ["value", dirty(rng, () => Math.round(rng() * 40) - 5)],
        ["unit", dirty(rng, () => "%")],
      ]));
      const cfg = obj([
        ["data", obj([["slices", dirty(rng, () => slices)]])],
        ["options", genOptions(rng, {
          doughnut: () => rng() < 0.5,
          innerRadius: () => pick(rng, [0, 0.4, 0.7, 1.2]),
          title: () => "Title",
          summary: () => "Summary",
          ariaLabel: () => "Custom pie",
          unit: () => "%",
          formatValue: () => fmtVal(rng),
          legend: () => rng() < 0.5,
          table: () => rng() < 0.5,
          height: () => 220,
        })],
        ["class", maybeClass(rng)],
        ["className", maybeClass(rng)],
      ]);
      runPair("pie", i, () => createPieChart(cfg), () => createChart({ type: chartPie, ...cfg }), (el) => ({
        emptyHidden: el.querySelector(".mtrl-pie-chart__empty")?.hidden,
      }));
    }
  }

  // Radar
  {
    const rng = createRng(0x2ada0005);
    const dims = ["Speed", "Quality", "Cost", "Safety"];
    for (let i = 0; i < N; i++) {
      const series = Array.from({ length: Math.floor(rng() * 3) }, (_, si) => obj([
        ["id", dirty(rng, () => `s${si}`)],
        ["label", dirty(rng, () => `Series ${si}`)],
        ["values", dirty(rng, () => obj(dims.map((d) => [d, dirty(rng, () => Math.round(rng() * 100))])))],
      ]));
      const cfg = obj([
        ["data", obj([["dimensions", dirty(rng, () => dims.slice(0, 3))], ["series", dirty(rng, () => series)]])],
        ["options", genOptions(rng, {
          title: () => "Title",
          summary: () => "Summary",
          ariaLabel: () => "Custom radar",
          unit: () => "pts",
          formatValue: () => fmtVal(rng),
          legend: () => rng() < 0.5,
          table: () => rng() < 0.5,
          height: () => 260,
          minTickSpacing: () => 40,
          min: () => 0,
          max: () => 100,
        })],
        ["class", maybeClass(rng)],
        ["className", maybeClass(rng)],
      ]);
      runPair("radar", i, () => createRadarChart(cfg), () => createChart({ type: chartRadar, ...cfg }), (el) => ({
        spokes: el.querySelectorAll(".mtrl-radar-chart__spoke").length,
      }));
    }
  }

  // Sparkline
  {
    const rng = createRng(0x59a20007);
    for (let i = 0; i < N; i++) {
      const points = Array.from({ length: Math.floor(rng() * 5) }, (_, pi) => obj([
        ["id", dirty(rng, () => `pt${pi}`)],
        ["value", dirty(rng, () => Math.round(rng() * 30) - 5)],
        ["label", dirty(rng, () => `P${pi}`)],
      ]));
      const cfg = obj([
        ["data", obj([["points", dirty(rng, () => points)]])],
        ["options", genOptions(rng, {
          area: () => rng() < 0.5,
          title: () => "Trend",
          summary: () => "Summary",
          ariaLabel: () => "Custom sparkline",
          unit: () => "ms",
          formatValue: () => fmtVal(rng),
          table: () => rng() < 0.5,
          height: () => 56,
          includeZero: () => rng() < 0.5,
          domain: () => pick(rng, [[0, 50], [5, 5], [-10, 20]]),
        })],
        ["class", maybeClass(rng)],
        ["className", maybeClass(rng)],
      ]);
      runPair("sparkline", i, () => createSparkline(cfg), () => createChart({ type: chartSparkline, ...cfg }), (el) => ({
        dots: [...el.querySelectorAll(".mtrl-chart__dot")].map((d) => ({
          point: d.getAttribute("data-point"),
          cx: d.getAttribute("cx"),
          cy: d.getAttribute("cy"),
        })),
      }));
    }
  }

  // Gauge
  {
    const rng = createRng(0x6a060006);
    for (let i = 0; i < N; i++) {
      const cfg = obj([
        ["data", obj([["value", dirty(rng, () => Math.round(rng() * 140) - 20)]])],
        ["options", genOptions(rng, {
          min: () => pick(rng, [0, -10, 50, 100]),
          max: () => pick(rng, [50, 100, 200]),
          unit: () => "kg",
          formatValue: () => fmtVal(rng),
          title: () => "Storage",
          summary: () => "Summary",
          ariaLabel: () => "Custom gauge",
          thresholds: () => pick(rng, [[], [25, 75], [-5, 50, 120]]),
          height: () => 200,
        })],
        ["class", maybeClass(rng)],
        ["className", maybeClass(rng)],
      ]);
      runPair("gauge", i, () => createGauge(cfg), () => createChart({ type: chartGauge, ...cfg }), (el) => ({
        track: el.querySelector(".mtrl-gauge__track")?.getAttribute("d") ?? null,
        valueArc: el.querySelector(".mtrl-gauge__value")?.getAttribute("d") ?? null,
        thresholds: [...el.querySelectorAll(".mtrl-gauge__threshold")].map((l) => [
          l.getAttribute("x1"),
          l.getAttribute("y1"),
          l.getAttribute("x2"),
          l.getAttribute("y2"),
        ]),
        texts: [...el.querySelectorAll("text")].map((t) => [t.getAttribute("class"), t.textContent]),
      }));
    }
  }

  console.log(`check-chart-parity-330: PASS (bar, line, scatter, pie, radar, sparkline, gauge: ${N} seeded configs each, ${N * 7} total vs material-addons@3.3.0)`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
