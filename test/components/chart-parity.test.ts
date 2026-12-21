// test/components/chart-parity.test.ts
//
// Side-by-side parity tests comparing createChart({ type }) against the six
// legacy chart factories published in material-addons@3.3.0 (installed as the
// devDependency alias `material-addons-330`).
//
// Intentional root class name changes (the ONLY class names excluded from the
// root classList comparison):
//   mtrl-bar-chart     -> mtrl-chart--bar
//   mtrl-line-chart    -> mtrl-chart--line
//   mtrl-scatter-chart -> mtrl-chart--scatter
//   mtrl-pie-chart     -> mtrl-chart--pie
//   mtrl-radar-chart   -> mtrl-chart--radar
//   mtrl-sparkline     -> mtrl-chart--sparkline
//   mtrl-gauge         -> mtrl-chart--gauge

import { describe, expect, test } from "bun:test";
import {
  createBarChart,
  createGauge,
  createLineChart,
  createPieChart,
  createRadarChart,
  createScatterChart,
  createSparkline,
} from "material-addons-330/components";
import {
  chartBar,
  chartGauge,
  chartLine,
  chartPie,
  chartRadar,
  chartScatter,
  chartSparkline,
  createChart,
} from "../../src/components/chart";
import { installDom } from "../utils/dom";

installDom();

const INTENTIONAL_ROOT_CLASS_RENAMES = new Set([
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

const snapshot = (el: HTMLElement) => ({
  tag: el.tagName,
  classes: [...el.classList].filter((c) => !INTENTIONAL_ROOT_CLASS_RENAMES.has(c)).sort(),
  ariaLabel: el.getAttribute("aria-label"),
  svgRole: el.querySelector("svg.mtrl-chart__plot")?.getAttribute("role"),
  svgAriaLabel: el.querySelector("svg.mtrl-chart__plot")?.getAttribute("aria-label"),
  svgAriaHidden: el.querySelector("svg.mtrl-chart__plot")?.getAttribute("aria-hidden"),
  marks: [...el.querySelectorAll("[class*='__mark'], .mtrl-scatter-chart__point")].map((m) => ({
    tag: m.tagName,
    cls: m.getAttribute("class"),
    series: m.getAttribute("data-series"),
    point: m.getAttribute("data-point"),
    slice: m.getAttribute("data-slice"),
    hatch: m.getAttribute("data-hatch"),
    marker: m.getAttribute("data-marker"),
    segments: m.getAttribute("data-segments"),
    x: m.getAttribute("x"),
    y: m.getAttribute("y"),
    w: m.getAttribute("width"),
    h: m.getAttribute("height"),
    cx: m.getAttribute("cx"),
    cy: m.getAttribute("cy"),
    d: m.getAttribute("d"),
  })),
  areas: [...el.querySelectorAll(".mtrl-chart__mark--area")].map((m) => ({
    series: m.getAttribute("data-series"),
    hatch: m.getAttribute("data-hatch"),
    d: m.getAttribute("d"),
  })),
  slices: [...el.querySelectorAll(".mtrl-chart__mark--slice")].map((m) => ({
    slice: m.getAttribute("data-slice"),
    hatch: m.getAttribute("data-hatch"),
    d: m.getAttribute("d"),
  })),
  dots: [...el.querySelectorAll(".mtrl-chart__dot")].map((d) => ({
    point: d.getAttribute("data-point"),
    cx: d.getAttribute("cx"),
    cy: d.getAttribute("cy"),
  })),
  spokes: el.querySelectorAll(".mtrl-radar-chart__spoke").length,
  rings: el.querySelectorAll(".mtrl-radar-chart__ring").length,
  emptyHidden: el.querySelector<HTMLElement>(".mtrl-pie-chart__empty")?.hidden ?? null,
  gaugeTrack: el.querySelector(".mtrl-gauge__track")?.getAttribute("d") ?? null,
  gaugeValueArc: el.querySelector(".mtrl-gauge__value")?.getAttribute("d") ?? null,
  gaugeThresholds: [...el.querySelectorAll(".mtrl-gauge__threshold")].map((l) => [
    l.getAttribute("x1"),
    l.getAttribute("y1"),
    l.getAttribute("x2"),
    l.getAttribute("y2"),
  ]),
  gaugeTexts: [...el.querySelectorAll(".mtrl-gauge__value-text, .mtrl-gauge__range-text, .mtrl-gauge__threshold-text")].map((t) => [
    t.getAttribute("class"),
    t.textContent,
  ]),
  ticks: [...el.querySelectorAll(".mtrl-chart__tick-label")].map((n) => n.textContent),
  axisTitles: [...el.querySelectorAll(".mtrl-chart__axis-title")].map((n) => n.textContent),
  legend: [...el.querySelectorAll(".mtrl-chart__legend-item")].map((n) => ({
    text: n.textContent,
    hatch: n.querySelector("[data-hatch]")?.getAttribute("data-hatch") ?? null,
    marker: n.querySelector("[data-marker]")?.getAttribute("data-marker") ?? null,
  })),
  rows: [...el.querySelectorAll("tbody tr")].map((tr) => [...tr.cells].map((c) => c.textContent)),
});

interface AnyChart {
  element: HTMLElement;
  getData: () => unknown;
  getOptions: () => unknown;
  setOptions: (options: Record<string, unknown>) => unknown;
  destroy: () => void;
}

const comparePair = (label: string, makeLegacy: () => AnyChart, makeUnified: () => AnyChart) => {
  document.body.replaceChildren();
  let legacyErr: string | null = null;
  let unifiedErr: string | null = null;
  let legacy: AnyChart | null = null;
  let unified: AnyChart | null = null;
  try {
    legacy = makeLegacy();
    document.body.append(legacy.element);
  } catch (e) {
    legacyErr = e instanceof Error ? e.name : String(e);
  }
  try {
    unified = makeUnified();
    document.body.append(unified.element);
  } catch (e) {
    unifiedErr = e instanceof Error ? e.name : String(e);
  }
  try {
    expect(unifiedErr, `${label} error mismatch`).toEqual(legacyErr);
    if (legacy && unified) {
      expect(unified.getData(), `${label} getData mismatch`).toEqual(legacy.getData());
      expect(unified.getOptions(), `${label} getOptions mismatch`).toEqual(legacy.getOptions());
      expect(snapshot(unified.element), `${label} markup mismatch`).toEqual(snapshot(legacy.element));
    }
  } finally {
    legacy?.destroy();
    unified?.destroy();
  }
};

describe("named setOptions patch parity against material-addons@3.3.0", () => {
  const assertSetOptionsPatches = (
    label: string,
    makeLegacy: () => AnyChart,
    makeUnified: () => AnyChart,
    patches: Array<Record<string, unknown>>,
  ) => {
    document.body.replaceChildren();
    const legacy = makeLegacy();
    const unified = makeUnified();
    document.body.append(legacy.element, unified.element);
    try {
      for (const patch of patches) {
        legacy.setOptions(patch);
        unified.setOptions(patch);
        expect(unified.getOptions(), `${label} patch ${JSON.stringify(Object.keys(patch))}`).toEqual(legacy.getOptions());
        expect(snapshot(unified.element), `${label} markup after patch`).toEqual(snapshot(legacy.element));
      }
    } finally {
      legacy.destroy();
      unified.destroy();
    }
  };

  test("bar: setOptions clearing ariaLabel and formatValue matches 3.3.0", () => {
    const data = {
      categories: ["q1", "q2"],
      series: [{ id: "n", label: "North", points: [{ category: "q1", value: 12 }, { category: "q2", value: 18 }] }],
    };
    const options = { ariaLabel: "Custom bar", title: "Sales", formatValue: (v: number) => `$${v}` };
    assertSetOptionsPatches(
      "bar",
      () => createBarChart({ data, options }) as unknown as AnyChart,
      () => createChart({ type: chartBar, data, options }) as unknown as AnyChart,
      [
        { ariaLabel: "" },
        { ariaLabel: undefined },
        { formatValue: undefined },
        { title: "", table: false },
      ],
    );
  });

  test("line: setOptions clearing ariaLabel, formatValue and formatX matches 3.3.0", () => {
    const data = {
      categories: ["q1", "q2", "q3"],
      series: [{ id: "n", label: "North", points: [{ x: "q1", y: 10 }, { x: "q2", y: null }, { x: "q3", y: 20 }] }],
    };
    const options = {
      area: true,
      ariaLabel: "Custom line",
      formatValue: (v: number) => `${v}%`,
      formatX: (x: unknown) => `[${String(x)}]`,
    };
    assertSetOptionsPatches(
      "line",
      () => createLineChart({ data, options }) as unknown as AnyChart,
      () => createChart({ type: chartLine, data, options }) as unknown as AnyChart,
      [
        { ariaLabel: "" },
        { ariaLabel: undefined },
        { formatValue: undefined, formatX: undefined },
        { area: false, table: false },
      ],
    );
  });

  test("scatter: setOptions clearing ariaLabel, formatValue and formatX matches 3.3.0", () => {
    const data = {
      series: [{ id: "a", label: "A", points: [{ x: 1, y: 2 }, { x: 4, y: 8 }] }],
    };
    const options = {
      ariaLabel: "Custom scatter",
      formatValue: (v: number) => `${v}y`,
      formatX: (x: number) => `${x}x`,
    };
    assertSetOptionsPatches(
      "scatter",
      () => createScatterChart({ data, options }) as unknown as AnyChart,
      () => createChart({ type: chartScatter, data, options }) as unknown as AnyChart,
      [
        { ariaLabel: "" },
        { ariaLabel: undefined },
        { formatValue: undefined, formatX: undefined },
        { table: false },
      ],
    );
  });

  test("pie: setOptions clearing ariaLabel and formatValue matches 3.3.0", () => {
    const data = { slices: [{ id: "a", label: "Alpha", value: 30 }, { id: "b", label: "Beta", value: 70 }] };
    const options = { doughnut: true, ariaLabel: "Custom pie", formatValue: (v: number) => `${v}u` };
    assertSetOptionsPatches(
      "pie",
      () => createPieChart({ data, options }) as unknown as AnyChart,
      () => createChart({ type: chartPie, data, options }) as unknown as AnyChart,
      [
        { ariaLabel: "" },
        { ariaLabel: undefined },
        { formatValue: undefined },
        { doughnut: false, table: false },
      ],
    );
  });

  test("radar: setOptions clearing ariaLabel and formatValue matches 3.3.0", () => {
    const data = {
      dimensions: ["Speed", "Quality", "Cost"],
      series: [{ id: "a", label: "A", values: { Speed: 80, Quality: 60, Cost: 40 } }],
    };
    const options = { ariaLabel: "Custom radar", formatValue: (v: number) => `${v}p` };
    assertSetOptionsPatches(
      "radar",
      () => createRadarChart({ data, options }) as unknown as AnyChart,
      () => createChart({ type: chartRadar, data, options }) as unknown as AnyChart,
      [
        { ariaLabel: "" },
        { ariaLabel: undefined },
        { formatValue: undefined },
        { table: false },
      ],
    );
  });

  test("sparkline: setOptions clearing ariaLabel and formatValue matches 3.3.0", () => {
    const data = { points: [{ value: 10 }, { value: null }, { value: 25 }] };
    const options = { area: true, ariaLabel: "Custom sparkline", formatValue: (v: number) => `${v}ms` };
    assertSetOptionsPatches(
      "sparkline",
      () => createSparkline({ data, options }) as unknown as AnyChart,
      () => createChart({ type: chartSparkline, data, options }) as unknown as AnyChart,
      [
        { ariaLabel: "" },
        { ariaLabel: undefined },
        { formatValue: undefined },
        { area: false, table: false },
      ],
    );
  });

  test("gauge: setOptions clearing ariaLabel and formatValue matches 3.3.0", () => {
    const data = { value: 42 };
    const options = { min: 0, max: 100, unit: "kg", thresholds: [60, 80], ariaLabel: "Custom gauge", formatValue: (v: number) => `$${v}` };
    assertSetOptionsPatches(
      "gauge",
      () => createGauge({ data, options }) as unknown as AnyChart,
      () => createChart({ type: chartGauge, data, options }) as unknown as AnyChart,
      [
        { ariaLabel: "" },
        { ariaLabel: undefined },
        { formatValue: undefined },
        { title: "", thresholds: [] },
      ],
    );
  });
});

describe("seeded config parity against material-addons@3.3.0 (200 configs per type)", () => {
  const MISSING = Symbol("missing");
  const createRng = (seed: number) => {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const pick = <T>(rng: () => number, list: readonly T[]): T => list[Math.floor(rng() * list.length)];
  const dirty = (rng: () => number, right: () => unknown): unknown => {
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
  const obj = (entries: Array<[string, unknown]>): Record<string, unknown> => {
    const out: Record<string, unknown> = {};
    for (const [k, v] of entries) if (v !== MISSING) out[k] = v;
    return out;
  };
  const genOptions = (rng: () => number, spec: Record<string, () => unknown>) =>
    obj(Object.keys(spec).map((key) => [key, dirty(rng, spec[key])]));
  const fmtVal = (rng: () => number) => pick(rng, [(v: number) => `${v}!`, () => ""]);
  const maybeClass = (rng: () => number) => dirty(rng, () => pick(rng, ["cls-a", ["cls-a", "cls-b"]]));
  const maybeDomain = (rng: () => number) => dirty(rng, () => pick(rng, [[0, 50], [5, 5], [-10, 20]]));
  const N = 200;

  test("bar: 200 seeded configs match createBarChart@3.3.0", () => {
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
      comparePair(
        `bar[${i}]`,
        () => createBarChart(cfg as never) as unknown as AnyChart,
        () => createChart({ type: chartBar, ...(cfg as never) }) as unknown as AnyChart,
      );
    }
  });

  test("line: 200 seeded configs match createLineChart@3.3.0", () => {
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
          formatX: () => pick(rng, [(x: unknown) => `[${String(x)}]`, () => ""]),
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
      comparePair(
        `line[${i}]`,
        () => createLineChart(cfg as never) as unknown as AnyChart,
        () => createChart({ type: chartLine, ...(cfg as never) }) as unknown as AnyChart,
      );
    }
  });

  test("scatter: 200 seeded configs match createScatterChart@3.3.0", () => {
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
          formatX: () => pick(rng, [(x: number) => `[${x}]`, () => ""]),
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
      comparePair(
        `scatter[${i}]`,
        () => createScatterChart(cfg as never) as unknown as AnyChart,
        () => createChart({ type: chartScatter, ...(cfg as never) }) as unknown as AnyChart,
      );
    }
  });

  test("pie: 200 seeded configs match createPieChart@3.3.0", () => {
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
      comparePair(
        `pie[${i}]`,
        () => createPieChart(cfg as never) as unknown as AnyChart,
        () => createChart({ type: chartPie, ...(cfg as never) }) as unknown as AnyChart,
      );
    }
  });

  test("radar: 200 seeded configs match createRadarChart@3.3.0", () => {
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
      comparePair(
        `radar[${i}]`,
        () => createRadarChart(cfg as never) as unknown as AnyChart,
        () => createChart({ type: chartRadar, ...(cfg as never) }) as unknown as AnyChart,
      );
    }
  });

  test("sparkline: 200 seeded configs match createSparkline@3.3.0", () => {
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
      comparePair(
        `sparkline[${i}]`,
        () => createSparkline(cfg as never) as unknown as AnyChart,
        () => createChart({ type: chartSparkline, ...(cfg as never) }) as unknown as AnyChart,
      );
    }
  });

  test("gauge: 200 seeded configs match createGauge@3.3.0", () => {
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
      comparePair(
        `gauge[${i}]`,
        () => createGauge(cfg as never) as unknown as AnyChart,
        () => createChart({ type: chartGauge, ...(cfg as never) }) as unknown as AnyChart,
      );
    }
  });
});
