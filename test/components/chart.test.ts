// test/components/chart.test.ts - the unified chart frame and chartBar renderer
import { beforeEach, describe, expect, test } from "bun:test";
import { createBarChart } from "../../src/components/bar-chart";
import { createLineChart } from "../../src/components/line-chart";
import { createScatterChart } from "../../src/components/scatter-chart";
import { createPieChart } from "../../src/components/pie-chart";
import { createRadarChart } from "../../src/components/radar-chart";
import { createGauge } from "../../src/components/gauge";
import { GAUGE_DEFAULTS } from "../../src/components/gauge/constants";
import { createSparkline } from "../../src/components/sparkline";
import {
  createChart,
  chartBar,
  chartLine,
  chartScatter,
  chartPie,
  chartRadar,
  chartGauge,
  chartSparkline,
} from "../../src/components/chart";
import type {
  BarChartType,
  BarData,
  BarDetail,
  BarOptions,
  ChartConfig,
  GaugeOptions,
  LineData,
  LineDetail,
  LineOptions,
  PieDetail,
  PieOptions,
  RadarDetail,
  RadarOptions,
  ScatterData,
  ScatterDetail,
  ScatterOptions,
  SparklineOptions,
} from "../../src/components/chart";
import { installDom } from "../utils/dom";

installDom();

const data: BarData = {
  categories: ["q1", "q2", "q3"],
  series: [
    {
      id: "north",
      label: "North",
      points: [
        { id: "q1:north", category: "q1", value: 12, label: "Q1" },
        { id: "q2:north", category: "q2", value: 18, label: "Q2" },
        { id: "q3:north", category: "q3", value: null, label: "Q3" },
      ],
    },
    {
      id: "south",
      label: "South",
      points: [
        { id: "q1:south", category: "q1", value: 9, label: "Q1" },
        { id: "q2:south", category: "q2", value: 14, label: "Q2" },
        { id: "q3:south", category: "q3", value: 7, label: "Q3" },
      ],
    },
  ],
};

const mount = (config: Omit<ChartConfig<BarChartType>, "type"> = {}) => {
  const chart = createChart({ type: chartBar, data, ...config });
  document.body.appendChild(chart.element);
  return chart;
};

const marks = (chart: ReturnType<typeof mount>) =>
  [...chart.element.querySelectorAll<SVGRectElement>(".mtrl-chart__marks .mtrl-chart__mark")];

beforeEach(() => {
  document.body.replaceChildren();
});

describe("chart frame contract", () => {
  test("requires a chart type at creation", () => {
    expect(() => createChart({} as ChartConfig<BarChartType>)).toThrow(TypeError);
  });

  test("applies shared and type-specific classes on a div root and accepts class/className lists", () => {
    const chart = mount({ className: ["custom-chart", "extra-chart"] });
    expect(chart.element.tagName).toBe("DIV");
    expect(chart.element.getAttribute("role")).toBe("group");
    expect(chart.element.classList.contains("mtrl-chart")).toBe(true);
    expect(chart.element.classList.contains("mtrl-chart--bar")).toBe(true);
    expect(chart.element.classList.contains("mtrl-bar-chart")).toBe(true);
    expect(chart.element.classList.contains("custom-chart")).toBe(true);
    expect(chart.element.classList.contains("extra-chart")).toBe(true);
    chart.destroy();
  });

  test("matches bar-chart normalization, defaults and option semantics", () => {
    const chart = createChart({
      type: chartBar,
      data: {
        categories: ["q1", 123 as unknown as string],
        series: [
          { id: "", points: [{ category: "q1", value: 1 }] },
          {
            id: "north",
            points: [
              { category: "q1", value: "12" as unknown as number },
              { category: 42 as unknown as string, value: 5 },
            ],
          },
        ],
      },
      options: {
        title: "Revenue",
        stacked: "yes" as unknown as boolean,
        domain: [5, 5],
        height: "280" as unknown as number,
        table: false,
      },
    });
    document.body.appendChild(chart.element);
    expect(chart.getData().categories).toEqual(["q1"]);
    expect(chart.getData().series.length).toBe(1);
    expect(chart.getData().series[0]?.points).toEqual([
      { id: "q1:north", category: "q1", value: 12, label: undefined, unit: undefined },
    ]);
    expect(chart.getOptions().minTickSpacing).toBe(44);
    expect(chart.getOptions().stacked).toBe(false);
    expect(chart.getOptions().domain).toEqual([5, 5]);
    expect(chart.getOptions().ariaLabel).toBe("Bar chart");
    expect(chart.element.querySelector("svg.mtrl-chart__plot")?.getAttribute("aria-label")).toBe("Bar chart");
    chart.destroy();
  });

  test("draws the same data, options, attributes and markup as createBarChart across clean and dirty configs", () => {
    const snapshot = (el: HTMLElement) => ({
      tag: el.tagName,
      classes: [...el.classList].filter((c) => c !== "mtrl-chart--bar").sort(),
      ariaLabel: el.getAttribute("aria-label"),
      svgRole: el.querySelector("svg.mtrl-chart__plot")?.getAttribute("role"),
      svgAriaLabel: el.querySelector("svg.mtrl-chart__plot")?.getAttribute("aria-label"),
      svgAriaHidden: el.querySelector("svg.mtrl-chart__plot")?.getAttribute("aria-hidden"),
      marks: [...el.querySelectorAll(".mtrl-chart__marks .mtrl-chart__mark")].map((m) => ({
        series: m.getAttribute("data-series"),
        point: m.getAttribute("data-point"),
        hatch: m.getAttribute("data-hatch"),
        x: m.getAttribute("x"),
        y: m.getAttribute("y"),
        width: m.getAttribute("width"),
        height: m.getAttribute("height"),
      })),
      ticks: [...el.querySelectorAll(".mtrl-chart__tick-label")].map((n) => n.textContent),
      axisTitles: [...el.querySelectorAll(".mtrl-chart__axis-title")].map((n) => n.textContent),
      legend: [...el.querySelectorAll(".mtrl-chart__legend-item")].map((n) => n.textContent),
      rows: [...el.querySelectorAll("tbody tr")].map((tr) => [...tr.cells].map((c) => c.textContent)),
    });
    const configs: Array<{ name: string; config: Record<string, unknown> }> = [
      {
        name: "grouped with axis titles",
        config: { data, options: { title: "Revenue", unit: "M", categoryAxisLabel: "Quarter", valueAxisLabel: "Amount" } },
      },
      {
        name: "stacked",
        config: { data, options: { stacked: true, unit: "M" } },
      },
      {
        name: "horizontal with axis titles",
        config: { data, options: { orientation: "horizontal", categoryAxisLabel: "Quarter", valueAxisLabel: "Amount" } },
      },
      {
        name: "dirty data (missing series id, missing category, missing point id, numeric string, null, NaN)",
        config: {
          data: {
            categories: ["q1", 99, "q2"],
            series: [
              { id: "", points: [{ category: "q1", value: 5 }] },
              { points: [{ category: "q1", value: 5 }] },
              {
                id: "north",
                points: [
                  { category: "q1", value: "12" },
                  { category: "q2", value: null },
                  { category: "q3", value: Number.NaN },
                  { value: 8 },
                  { category: 42, value: 9 },
                ],
              },
            ],
          },
        },
      },
      {
        name: "equal domain ends and title without ariaLabel (table off)",
        config: { data, options: { title: "Revenue", domain: [5, 5], table: false } },
      },
      {
        name: "legend/table/stacked/includeZero as undefined, 0 and 'true', height as string",
        config: {
          data,
          options: {
            legend: 0,
            table: "true",
            stacked: "true",
            includeZero: undefined,
            height: "240",
          },
        },
      },
      {
        name: "legend/table/stacked/includeZero as 'true', 0, 0, 0",
        config: {
          data,
          options: {
            legend: "true",
            table: 0,
            stacked: 0,
            includeZero: 0,
          },
        },
      },
      {
        name: "class as string",
        config: { data, class: "one-class" },
      },
      {
        name: "class as list",
        config: { data, class: ["a-class", "b-class"] },
      },
      {
        name: "className as string",
        config: { data, className: "cn-single" },
      },
      {
        name: "className as list",
        config: { data, className: ["cn-one", "cn-two"] },
      },
      {
        name: "empty series",
        config: { data: { series: [] } },
      },
    ];
    for (const { config } of configs) {
      const legacy = createBarChart(config as never);
      const unified = createChart({ type: chartBar, ...(config as never) });
      document.body.append(legacy.element, unified.element);
      expect(unified.getData()).toEqual(legacy.getData());
      expect(unified.getOptions()).toEqual(legacy.getOptions());
      expect(snapshot(unified.element)).toEqual(snapshot(legacy.element));
      legacy.destroy();
      unified.destroy();
    }
  });
});

describe("chartBar rendering", () => {
  test("draws one mark per finite value and skips a missing measurement", () => {
    const chart = mount();
    expect(marks(chart).length).toBe(5);
    expect(marks(chart).every((mark) => mark.getAttribute("data-series"))).toBe(true);
    expect(marks(chart).some((mark) => mark.getAttribute("data-point") === "q3:north")).toBe(false);
    chart.destroy();
  });

  test("groups bars inside each category", () => {
    const chart = mount();
    const q1 = marks(chart)
      .filter((mark) => mark.getAttribute("data-point")?.startsWith("q1:"))
      .map((mark) => Number(mark.getAttribute("x")));
    expect(q1.length).toBe(2);
    expect(q1[0]).not.toBe(q1[1]);
    chart.destroy();
  });

  test("stacks the series in one column per category", () => {
    const chart = mount({ options: { stacked: true } });
    const q1 = marks(chart)
      .filter((mark) => mark.getAttribute("data-point")?.startsWith("q1:"))
      .map((mark) => Number(mark.getAttribute("x")));
    expect(q1[0]).toBe(q1[1]);
    expect(chart.element.classList.contains("mtrl-bar-chart--stacked")).toBe(true);
    chart.destroy();
  });

  test("draws horizontal bars on request", () => {
    const chart = mount({ options: { orientation: "horizontal" } });
    expect(chart.element.classList.contains("mtrl-bar-chart--horizontal")).toBe(true);
    expect(marks(chart).length).toBe(5);
    chart.destroy();
  });

  test("renders the title, summary, legend and the native table", () => {
    const chart = mount({ options: { title: "Revenue", summary: "Every region grows." } });
    expect(chart.element.querySelector(".mtrl-chart__title")?.textContent).toBe("Revenue");
    expect(chart.element.querySelector(".mtrl-chart__summary")?.textContent).toBe("Every region grows.");
    expect(chart.element.querySelectorAll(".mtrl-chart__legend-item").length).toBe(2);
    const table = chart.element.querySelector("table");
    expect(table?.tHead?.rows[0].cells.length).toBe(3);
    expect(table?.tBodies[0].rows.length).toBe(3);
    expect(table?.tBodies[0].rows[2].cells[1].textContent).toBe("—");
    chart.destroy();
  });

  test("keeps the plot accessible when the table is off", () => {
    const chart = mount({ options: { table: false } });
    const svg = chart.element.querySelector("svg.mtrl-chart__plot");
    expect(chart.element.querySelector("table")).toBeNull();
    expect(svg?.getAttribute("role")).toBe("img");
    expect(svg?.getAttribute("aria-label")).toBe("Bar chart");
    chart.destroy();
  });
});

describe("chartBar updates", () => {
  test("update replaces data and re-renders, announcing nothing", () => {
    const chart = mount();
    const events: string[] = [];
    chart.on("pointfocus", (detail) => events.push(detail.id));
    chart.on("pointactivate", (detail) => events.push(detail.id));
    chart.update({
      data: {
        series: [...data.series, {
          id: "east",
          label: "East",
          points: [
            { id: "q1:east", category: "q1", value: 4 },
            { id: "q2:east", category: "q2", value: 6 },
            { id: "q3:east", category: "q3", value: 8 },
          ],
        }],
      },
    });
    expect(marks(chart).length).toBe(8);
    expect(chart.element.querySelectorAll(".mtrl-chart__legend-item").length).toBe(3);
    expect(events).toEqual([]);
    chart.destroy();
  });

  test("keeps a series' slot when the data is reordered", () => {
    const chart = mount();
    const first = marks(chart).find((mark) => mark.getAttribute("data-series") === "north");
    const paint = first?.getAttribute("fill");
    chart.setData({ ...data, series: [data.series[1], data.series[0]] });
    const again = marks(chart).find((mark) => mark.getAttribute("data-series") === "north");
    expect(again?.getAttribute("fill")).toBe(paint);
    chart.destroy();
  });

  test("patches options without dropping the others", () => {
    const opts: BarOptions = { title: "Revenue" };
    const chart = mount({ options: opts });
    chart.setOptions({ stacked: true });
    expect(chart.getOptions().title).toBe("Revenue");
    expect(chart.getOptions().stacked).toBe(true);
    chart.destroy();
  });
});

describe("chartBar point identity", () => {
  const custom: BarData = {
    categories: ["q1", "q2"],
    series: [{
      id: "north",
      label: "North",
      points: [
        { id: "custom-pt-1", category: "q1", value: 12, unit: "kg" },
        { id: "custom-pt-2", category: "q2", value: 18 },
      ],
    }],
  };

  test("keeps caller-supplied point ids and point units in marks and details", () => {
    const chart = createChart({ type: chartBar, data: custom, options: { unit: "M" } });
    document.body.appendChild(chart.element);
    expect(marks(chart).map((mark) => mark.getAttribute("data-point"))).toEqual(["custom-pt-1", "custom-pt-2"]);

    const focused: BarDetail[] = [];
    chart.on("pointfocus", (detail) => focused.push(detail));
    chart.element.focus();
    expect(focused[0]).toEqual(expect.objectContaining({
      id: "custom-pt-1", category: "q1", unit: "kg", value: 12,
    }));
    const tooltip = chart.element.querySelector<HTMLElement>(".mtrl-bar-chart__tooltip");
    expect(tooltip?.textContent).toBe("North, q1, 12 kg");
    chart.destroy();
  });

  test("falls back to a deterministic category:series id when a point has none", () => {
    const chart = createChart({
      type: chartBar,
      data: { series: [{ id: "south", points: [{ category: "q1", value: 4 }] }] },
    });
    document.body.appendChild(chart.element);
    expect(marks(chart)[0]?.getAttribute("data-point")).toBe("q1:south");
    const focused: string[] = [];
    chart.on("pointfocus", (detail) => focused.push(detail.id));
    chart.element.focus();
    expect(focused[0]).toBe("q1:south");
    chart.destroy();
  });

  test("keeps focus by point id across update and refreshes the detail silently", () => {
    const chart = createChart({ type: chartBar, data: custom });
    document.body.appendChild(chart.element);
    const focused: string[] = [];
    chart.on("pointfocus", (detail) => focused.push(detail.id));
    chart.element.focus();
    chart.element.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    expect(focused.at(-1)).toBe("custom-pt-2");

    const activated: BarDetail[] = [];
    chart.on("pointactivate", (detail) => activated.push(detail));
    const focusedBefore = focused.length;
    chart.update({
      data: {
        ...custom,
        series: [{
          ...custom.series[0],
          points: [
            { id: "custom-pt-1", category: "q1", value: 12 },
            { id: "custom-pt-2", category: "q2", value: 30 },
          ],
        }],
      },
    });
    expect(focused.length).toBe(focusedBefore);
    expect(chart.element.querySelector(".mtrl-chart__focus")?.getAttribute("data-active")).toBe("custom-pt-2");
    const tooltip = chart.element.querySelector<HTMLElement>(".mtrl-bar-chart__tooltip");
    expect(tooltip?.textContent).toBe("North, q2, 30");
    chart.element.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(activated[0]).toEqual(expect.objectContaining({ id: "custom-pt-2", category: "q2", value: 30 }));
    chart.destroy();
  });
});

describe("chartBar options contract", () => {
  const axisTitles = (chart: ReturnType<typeof mount>) =>
    [...chart.element.querySelectorAll(".mtrl-chart__axis-title")].map((node) => node.textContent).sort();

  test("renders both axis titles in vertical and horizontal layouts", () => {
    const vertical = mount({ options: { categoryAxisLabel: "Quarter", valueAxisLabel: "Revenue" } });
    expect(axisTitles(vertical)).toEqual(["Quarter", "Revenue"]);
    vertical.destroy();
    const horizontal = mount({
      options: { categoryAxisLabel: "Quarter", valueAxisLabel: "Revenue", orientation: "horizontal" },
    });
    expect(axisTitles(horizontal)).toEqual(["Quarter", "Revenue"]);
    horizontal.destroy();
  });

  test("formatValue reaches ticks, table cells and the tooltip", () => {
    const chart = mount({ options: { formatValue: (value) => `$${value}` } });
    const ticks = [...chart.element.querySelectorAll(".mtrl-chart__tick-label")].map((node) => node.textContent);
    expect(ticks.some((text) => text?.startsWith("$"))).toBe(true);
    expect(chart.element.querySelector("tbody tr td")?.textContent).toBe("$12");
    chart.element.focus();
    expect(chart.element.querySelector(".mtrl-bar-chart__tooltip")?.textContent).toBe("North, Q1, $12");
    chart.destroy();
  });

  test("unit formats table cells and the tooltip when no formatter is set", () => {
    const chart = mount({ options: { unit: "kg" } });
    expect(chart.element.querySelector("tbody tr td")?.textContent).toBe("12 kg");
    chart.element.focus();
    expect(chart.element.querySelector(".mtrl-bar-chart__tooltip")?.textContent).toBe("North, Q1, 12 kg");
    chart.destroy();
  });

  test("fluent methods return the same public API", () => {
    const chart = mount();
    expect(chart.setOptions({ stacked: true })).toBe(chart);
    expect(chart.setData(data)).toBe(chart);
    expect(chart.update({ options: { legend: false } })).toBe(chart);
    const handler = () => {};
    expect(chart.on("pointfocus", handler)).toBe(chart);
    expect(chart.off("pointfocus", handler)).toBe(chart);
    chart.destroy();
  });
});

describe("chartBar interaction", () => {
  test("focus selects the first point and keyboard moves along the data", () => {
    const chart = mount();
    const focused: string[] = [];
    chart.on("pointfocus", (detail) => focused.push(detail.id));
    chart.element.focus();
    expect(focused[0]).toBe("q1:north");
    chart.element.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    expect(focused.at(-1)).toBe("q2:north");
    chart.element.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    expect(focused.at(-1)).toBe("q2:south");
    chart.destroy();
  });

  test("Enter activates the active point with its series and value", () => {
    const chart = mount();
    const activated: { id: string; seriesId?: string; value: number | null }[] = [];
    chart.on("pointactivate", (detail) => activated.push({ id: detail.id, seriesId: detail.seriesId, value: detail.value }));
    chart.element.focus();
    chart.element.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(activated[0]).toEqual({ id: "q1:north", seriesId: "north", value: 12 });
    chart.destroy();
  });

  test("config callbacks on, onPointFocus and onPointActivate fire", () => {
    const seen: string[] = [];
    const chart = mount({
      on: { pointfocus: (d) => seen.push(`on:${d.id}`) },
      onPointFocus: (d) => seen.push(`prop:${d.id}`),
      onPointActivate: (d) => seen.push(`act:${d.id}`),
    });
    chart.element.focus();
    chart.element.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(seen).toEqual(["prop:q1:north", "on:q1:north", "act:q1:north"]);
    chart.destroy();
  });

  test("one tab stop, and Escape dismisses the tooltip", () => {
    const chart = mount();
    expect(chart.element.getAttribute("tabindex")).toBe("0");
    expect(chart.element.querySelectorAll("[tabindex]:not([tabindex='-1'])").length).toBe(0);
    chart.element.focus();
    const tooltip = chart.element.querySelector<HTMLElement>(".mtrl-bar-chart__tooltip");
    expect(tooltip?.hidden).toBe(false);
    chart.element.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(tooltip?.hidden).toBe(true);
    chart.destroy();
  });

  test("destroy is idempotent and empties the root", () => {
    const chart = mount();
    chart.destroy();
    expect(chart.element.children.length).toBe(0);
    expect(() => chart.destroy()).not.toThrow();
  });
});

describe("chartLine", () => {
  const lineData: LineData = {
    categories: ["q1", "q2", "q3"],
    series: [
      {
        id: "north",
        label: "North",
        points: [
          { id: "q1:north", x: "q1", y: 12, label: "Q1" },
          { id: "q2:north", x: "q2", y: null, label: "Q2" },
          { id: "q3:north", x: "q3", y: 18, label: "Q3" },
        ],
      },
      {
        id: "south",
        label: "South",
        points: [
          { id: "q1:south", x: "q1", y: 9, label: "Q1" },
          { id: "q2:south", x: "q2", y: 14, label: "Q2" },
          { id: "q3:south", x: "q3", y: 7, label: "Q3" },
        ],
      },
    ],
  };

  test("draws lines, breaks at null measurements, and applies line classes", () => {
    const chart = createChart({ type: chartLine, data: lineData });
    document.body.appendChild(chart.element);
    expect(chart.element.classList.contains("mtrl-chart--line")).toBe(true);
    expect(chart.element.classList.contains("mtrl-line-chart")).toBe(true);
    const lines = [...chart.element.querySelectorAll<SVGPathElement>(".mtrl-chart__mark--line")];
    expect(lines.length).toBe(2);
    const north = lines.find((p) => p.getAttribute("data-series") === "north");
    const south = lines.find((p) => p.getAttribute("data-series") === "south");
    expect(north?.getAttribute("data-segments")).toBe("2");
    expect(south?.getAttribute("data-segments")).toBe("1");
    chart.destroy();
  });

  test("draws filled areas and switches legend cue when area is true", () => {
    const chart = createChart({ type: chartLine, data: lineData, options: { area: true } });
    document.body.appendChild(chart.element);
    expect(chart.element.classList.contains("mtrl-line-chart--area")).toBe(true);
    expect(chart.element.querySelectorAll(".mtrl-chart__mark--area").length).toBe(3);
    expect(chart.element.querySelector(".mtrl-chart__sample [data-hatch]")).toBeTruthy();
    chart.destroy();
  });

  test("supports linear and time x scales, table, and keyboard events with x detail", () => {
    const t1 = new Date("2026-01-01T00:00:00Z");
    const t2 = new Date("2026-02-01T00:00:00Z");
    const timeChart = createChart({
      type: chartLine,
      data: {
        series: [{ id: "a", points: [{ x: t1, y: 10 }, { x: t2, y: 20 }] }],
      },
      options: { title: "Trend", xAxisLabel: "Month", valueAxisLabel: "Value", unit: "M" },
    });
    document.body.appendChild(timeChart.element);
    const focused: LineDetail[] = [];
    timeChart.on("pointfocus", (detail) => focused.push(detail));
    timeChart.element.focus();
    expect(focused[0]?.x).toEqual(t1);
    expect(focused[0]?.value).toBe(10);
    const titles = [...timeChart.element.querySelectorAll(".mtrl-chart__axis-title")].map((n) => n.textContent).sort();
    expect(titles).toEqual(["Month", "Value"]);
    const table = timeChart.element.querySelector("table");
    expect(table?.tHead?.rows[0].cells[0].textContent).toBe("Month");
    expect(table?.tBodies[0].rows.length).toBe(2);
    timeChart.destroy();
  });
});

describe("chartScatter", () => {
  const scatterData: ScatterData = {
    series: [
      {
        id: "north",
        label: "North",
        points: [
          { id: "n1", x: 1, y: 4 },
          { id: "n2", x: 2, y: 9 },
          { id: "n3", x: 3, y: null },
        ],
      },
      {
        id: "south",
        label: "South",
        points: [
          { id: "s1", x: 1, y: 7 },
          { id: "s2", x: 2, y: 12 },
        ],
      },
    ],
  };

  test("draws markers per finite point, applies scatter classes, and assigns marker shapes", () => {
    const chart = createChart({ type: chartScatter, data: scatterData });
    document.body.appendChild(chart.element);
    expect(chart.element.classList.contains("mtrl-chart--scatter")).toBe(true);
    expect(chart.element.classList.contains("mtrl-scatter-chart")).toBe(true);
    const pts = [...chart.element.querySelectorAll<SVGElement>(".mtrl-scatter-chart__point")];
    expect(pts.map((p) => p.getAttribute("data-point"))).toEqual(["n1", "n2", "s1", "s2"]);
    expect(chart.element.querySelector(".mtrl-chart__sample [data-marker]")).toBeTruthy();
    chart.destroy();
  });

  test("renders axes, titles, coordinate table, and emits typed x/y point details", () => {
    const chart = createChart({
      type: chartScatter,
      data: scatterData,
      options: { xAxisLabel: "Distance", valueAxisLabel: "Revenue", unit: "M" },
    });
    document.body.appendChild(chart.element);
    const titles = [...chart.element.querySelectorAll(".mtrl-chart__axis-title")].map((n) => n.textContent).sort();
    expect(titles).toEqual(["Distance", "Revenue"]);
    const table = chart.element.querySelector("table");
    expect([...(table?.tHead?.rows[0]?.cells ?? [])].map((c) => c.textContent)).toEqual(["Point", "X", "Y"]);
    expect(table?.tBodies[0].rows.length).toBe(5);
    expect(table?.tBodies[0].rows[2].cells[2].textContent).toBe("—");

    const focused: ScatterDetail[] = [];
    const activated: ScatterDetail[] = [];
    chart.on("pointfocus", (detail) => focused.push(detail));
    chart.on("pointactivate", (detail) => activated.push(detail));
    chart.element.focus();
    chart.element.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(focused[0]).toEqual(expect.objectContaining({ id: "n1", x: 1, y: 4, value: 4 }));
    expect(activated[0]).toEqual(expect.objectContaining({ id: "n1", x: 1, y: 4, value: 4 }));
    chart.destroy();
  });

  test("draws the same data, options, attributes and markup as createLineChart across clean and dirty configs", () => {
    const snap = (el: HTMLElement) => ({
      tag: el.tagName,
      classes: [...el.classList].filter((c) => c !== "mtrl-chart--line").sort(),
      ariaLabel: el.getAttribute("aria-label"),
      svgRole: el.querySelector("svg.mtrl-chart__plot")?.getAttribute("role"),
      svgAriaLabel: el.querySelector("svg.mtrl-chart__plot")?.getAttribute("aria-label"),
      lines: [...el.querySelectorAll(".mtrl-chart__mark--line")].map((m) => ({
        series: m.getAttribute("data-series"),
        segments: m.getAttribute("data-segments"),
        d: m.getAttribute("d"),
      })),
      areas: [...el.querySelectorAll(".mtrl-chart__mark--area")].map((m) => ({
        series: m.getAttribute("data-series"),
        d: m.getAttribute("d"),
      })),
      ticks: [...el.querySelectorAll(".mtrl-chart__tick-label")].map((n) => n.textContent),
      axisTitles: [...el.querySelectorAll(".mtrl-chart__axis-title")].map((n) => n.textContent),
      legend: [...el.querySelectorAll(".mtrl-chart__legend-item")].map((n) => n.textContent),
      rows: [...el.querySelectorAll("tbody tr")].map((tr) => [...tr.cells].map((c) => c.textContent)),
    });
    const baseLine: LineData = {
      categories: ["q1", "q2", "q3"],
      series: [
        { id: "n", label: "North", points: [{ x: "q1", y: 12 }, { x: "q2", y: null }, { x: "q3", y: 18 }] },
        { id: "s", label: "South", points: [{ x: "q1", y: 9 }, { x: "q2", y: 14 }, { x: "q3", y: 7 }] },
      ],
    };
    const cases: Record<string, unknown>[] = [
      { data: baseLine, options: { title: "Trend", unit: "M", xAxisLabel: "Quarter", valueAxisLabel: "Revenue" } },
      { data: { series: [{ id: "a", points: [{ x: 1, y: 5 }, { x: 2, y: 15 }, { x: 4, y: 10 }] }] }, options: { area: true, includeZero: true, domain: [0, 20] } },
      {
        data: {
          categories: ["q1", 99, "q2"],
          series: [
            { id: "", points: [{ x: "q1", y: 5 }] },
            { id: 42, points: [{ x: "q1", y: 5 }] },
            { points: [{ x: "q1", y: 5 }] },
            {
              id: "north",
              points: [
                { id: 101, x: "q1", y: "12", unit: 5 },
                { x: "q2", y: null },
                { x: "q3", y: Number.NaN },
                { y: 8 },
                { x: "", y: 9 },
                { x: { [Symbol.toStringTag]: "Date" }, y: 10 },
              ],
            },
          ],
        },
        options: { title: "", summary: "", unit: "", xAxisLabel: "", valueAxisLabel: "", ariaLabel: "" },
      },
      { data: baseLine, options: { title: "Trend", domain: [5, 5], table: false } },
      { data: baseLine, options: { legend: 0, table: "true", area: "true", includeZero: undefined, height: "240" } },
      { data: baseLine, options: { legend: "true", table: 0, area: 0, includeZero: 0 } },
      { data: baseLine, class: "one-class" },
      { data: baseLine, class: ["a-class", "b-class"] },
      { data: baseLine, className: "cn-single" },
      { data: baseLine, className: ["cn-one", "cn-two"] },
      { data: { series: [] } },
    ];
    for (const c of cases) {
      const legacy = createLineChart(c as never);
      const unified = createChart({ type: chartLine, ...(c as never) });
      document.body.append(legacy.element, unified.element);
      expect(unified.getData()).toEqual(legacy.getData());
      expect(unified.getOptions()).toEqual(legacy.getOptions());
      expect(snap(unified.element)).toEqual(snap(legacy.element));
      legacy.destroy();
      unified.destroy();
    }
    const fmt = (v: number) => `${v}!`;
    const fmtX = (x: unknown) => `[${String(x)}]`;
    const legacyPatch = createLineChart({ data: baseLine, options: { ariaLabel: "Custom", formatValue: fmt, formatX: fmtX } });
    const unifiedPatch = createChart({ type: chartLine, data: baseLine, options: { ariaLabel: "Custom", formatValue: fmt, formatX: fmtX } });
    legacyPatch.setOptions({ ariaLabel: "", formatValue: undefined, formatX: undefined });
    unifiedPatch.setOptions({ ariaLabel: "", formatValue: undefined, formatX: undefined });
    expect(unifiedPatch.getOptions()).toEqual(legacyPatch.getOptions());
    legacyPatch.destroy();
    unifiedPatch.destroy();
  });

  test("draws the same data, options, attributes and markup as createScatterChart across clean and dirty configs", () => {
    const snap = (el: HTMLElement) => ({
      tag: el.tagName,
      classes: [...el.classList].filter((c) => c !== "mtrl-chart--scatter").sort(),
      ariaLabel: el.getAttribute("aria-label"),
      svgRole: el.querySelector("svg.mtrl-chart__plot")?.getAttribute("role"),
      svgAriaLabel: el.querySelector("svg.mtrl-chart__plot")?.getAttribute("aria-label"),
      markers: [...el.querySelectorAll(".mtrl-scatter-chart__point")].map((m) => ({
        series: m.getAttribute("data-series"),
        point: m.getAttribute("data-point"),
        marker: m.getAttribute("data-marker"),
        cx: m.getAttribute("cx"),
        cy: m.getAttribute("cy"),
        d: m.getAttribute("d"),
      })),
      ticks: [...el.querySelectorAll(".mtrl-chart__tick-label")].map((n) => n.textContent),
      axisTitles: [...el.querySelectorAll(".mtrl-chart__axis-title")].map((n) => n.textContent),
      legend: [...el.querySelectorAll(".mtrl-chart__legend-item")].map((n) => n.textContent),
      rows: [...el.querySelectorAll("tbody tr")].map((tr) => [...tr.cells].map((c) => c.textContent)),
    });
    const cases: Record<string, unknown>[] = [
      { data: scatterData, options: { title: "Pairs", unit: "M", xAxisLabel: "X", valueAxisLabel: "Y", xDomain: [0, 5], domain: [0, 20] } },
      {
        data: {
          series: [
            { id: "", points: [{ x: 1, y: 2 }] },
            { id: 42, points: [{ x: 1, y: 2 }] },
            { points: [{ x: 1, y: 2 }] },
            {
              id: "north",
              points: [
                { id: 101, x: "1", y: "12", label: 7, unit: 5 },
                { x: 2, y: null },
                { x: 3, y: Number.NaN },
                { y: 8 },
                { x: Number.NaN, y: 9 },
              ],
            },
          ],
        },
        options: { title: "", summary: "", unit: "", xAxisLabel: "", valueAxisLabel: "", ariaLabel: "" },
      },
      { data: scatterData, options: { title: "Pairs", domain: [5, 5], xDomain: [2, 2], table: false } },
      { data: scatterData, options: { legend: 0, table: "true", includeZero: undefined, height: "240" } },
      { data: scatterData, options: { legend: "true", table: 0, includeZero: 0 } },
      { data: scatterData, class: "one-class" },
      { data: scatterData, class: ["a-class", "b-class"] },
      { data: scatterData, className: "cn-single" },
      { data: scatterData, className: ["cn-one", "cn-two"] },
      { data: { series: [] } },
    ];
    for (const c of cases) {
      const legacy = createScatterChart(c as never);
      const unified = createChart({ type: chartScatter, ...(c as never) });
      document.body.append(legacy.element, unified.element);
      expect(unified.getData()).toEqual(legacy.getData());
      expect(unified.getOptions()).toEqual(legacy.getOptions());
      expect(snap(unified.element)).toEqual(snap(legacy.element));
      legacy.destroy();
      unified.destroy();
    }
    const fmt = (v: number) => `${v}!`;
    const fmtX = (x: number) => `[${x}]`;
    const legacyPatch = createScatterChart({ data: scatterData, options: { ariaLabel: "Custom", formatValue: fmt, formatX: fmtX } });
    const unifiedPatch = createChart({ type: chartScatter, data: scatterData, options: { ariaLabel: "Custom", formatValue: fmt, formatX: fmtX } });
    legacyPatch.setOptions({ ariaLabel: "", formatValue: undefined, formatX: undefined });
    unifiedPatch.setOptions({ ariaLabel: "", formatValue: undefined, formatX: undefined });
    expect(unifiedPatch.getOptions()).toEqual(legacyPatch.getOptions());
    legacyPatch.destroy();
    unifiedPatch.destroy();
  });
});

describe("seeded config parity (old vs new)", () => {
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
  const pick = <T,>(rng: () => number, list: readonly T[]): T => list[Math.floor(rng() * list.length)];
  const dirty = (rng: () => number, right: () => unknown): unknown => {
    const r = rng();
    if (r < 0.45) return right();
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
  const obj = (entries: readonly [string, unknown][]): Record<string, unknown> => {
    const out: Record<string, unknown> = {};
    for (const [k, v] of entries) if (v !== MISSING) out[k] = v;
    return out;
  };
  const genOptions = <T extends object>(
    rng: () => number,
    spec: Record<keyof T, () => unknown>,
  ): Record<string, unknown> => obj(
    (Object.keys(spec) as (keyof T & string)[]).map((key) => [key, dirty(rng, spec[key])]),
  );
  const fmtVal = (rng: () => number) => pick(rng, [(v: number) => `${v}!`, () => ""]);
  const maybeClass = (rng: () => number) => dirty(rng, () => pick(rng, ["cls-a", ["cls-a", "cls-b"]]));
  const maybeDomain = (rng: () => number) => dirty(rng, () => pick(rng, [[0, 50], [5, 5], [-10, 20]]));
  const runPair = (
    makeLegacy: () => { element: HTMLElement; getData(): unknown; getOptions(): unknown; destroy(): void },
    makeUnified: () => { element: HTMLElement; getData(): unknown; getOptions(): unknown; destroy(): void },
    snap: (el: HTMLElement) => unknown,
  ) => {
    let legacyErr: string | null = null;
    let unifiedErr: string | null = null;
    let legacy: ReturnType<typeof makeLegacy> | null = null;
    let unified: ReturnType<typeof makeUnified> | null = null;
    try { legacy = makeLegacy(); document.body.append(legacy.element); } catch (e) { legacyErr = e instanceof Error ? e.name : String(e); }
    try { unified = makeUnified(); document.body.append(unified.element); } catch (e) { unifiedErr = e instanceof Error ? e.name : String(e); }
    try {
      expect(unifiedErr).toBe(legacyErr);
      if (legacy && unified) {
        expect(unified.getData()).toEqual(legacy.getData());
        expect(unified.getOptions()).toEqual(legacy.getOptions());
        expect(snap(unified.element)).toEqual(snap(legacy.element));
      }
    } finally {
      legacy?.destroy();
      unified?.destroy();
    }
  };
  const snapCommon = (el: HTMLElement, dropClass: string) => ({
    tag: el.tagName,
    classes: [...el.classList].filter((c) => c !== dropClass).sort(),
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

  test("bar: 200 seeded configs match createBarChart", () => {
    const rng = createRng(0xba120001);
    const cats = ["q1", "q2", "q3"];
    for (let i = 0; i < 200; i++) {
      const sCount = Math.floor(rng() * 3);
      const series = Array.from({ length: sCount }, (_, si) => obj([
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
        ["data", obj([
          ["categories", dirty(rng, () => ["q1", "q2"])],
          ["series", dirty(rng, () => series)],
        ])],
        ["options", obj([
          ["orientation", dirty(rng, () => pick(rng, ["vertical", "horizontal"]))],
          ["stacked", dirty(rng, () => rng() < 0.5)],
          ["title", dirty(rng, () => "Title")],
          ["summary", dirty(rng, () => "Summary")],
          ["ariaLabel", dirty(rng, () => "Custom bar")],
          ["unit", dirty(rng, () => "%")],
          ["formatValue", dirty(rng, () => (v: number) => `${v}!`)],
          ["legend", dirty(rng, () => rng() < 0.5)],
          ["table", dirty(rng, () => rng() < 0.5)],
          ["categoryAxisLabel", dirty(rng, () => "Cat")],
          ["valueAxisLabel", dirty(rng, () => "Val")],
          ["height", dirty(rng, () => 220)],
          ["minTickSpacing", dirty(rng, () => 40)],
          ["includeZero", dirty(rng, () => rng() < 0.5)],
          ["domain", maybeDomain(rng)],
        ])],
        ["class", maybeClass(rng)],
        ["className", maybeClass(rng)],
      ]);
      runPair(
        () => createBarChart(cfg as never),
        () => createChart({ type: chartBar, ...(cfg as never) }),
        (el) => snapCommon(el, "mtrl-chart--bar"),
      );
    }
  });

  test("line: 200 seeded configs match createLineChart", () => {
    const rng = createRng(0x114e0002);
    const xKinds = [
      () => pick(rng, ["q1", "q2", "q3"]),
      () => Math.round(rng() * 10),
      () => pick(rng, [new Date("2026-01-01T00:00:00Z"), new Date("2026-02-01T00:00:00Z")]),
    ];
    for (let i = 0; i < 200; i++) {
      const xGen = pick(rng, xKinds);
      const sCount = Math.floor(rng() * 3);
      const series = Array.from({ length: sCount }, (_, si) => obj([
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
        ["data", obj([
          ["categories", dirty(rng, () => ["q1", "q2"])],
          ["series", dirty(rng, () => series)],
        ])],
        ["options", obj([
          ["area", dirty(rng, () => rng() < 0.5)],
          ["xScale", dirty(rng, () => pick(rng, ["category", "linear", "time"]))],
          ["title", dirty(rng, () => "Title")],
          ["summary", dirty(rng, () => "Summary")],
          ["ariaLabel", dirty(rng, () => "Custom line")],
          ["unit", dirty(rng, () => "%")],
          ["formatValue", dirty(rng, () => (v: number) => `${v}!`)],
          ["formatX", dirty(rng, () => (x: unknown) => `[${String(x)}]`)],
          ["legend", dirty(rng, () => rng() < 0.5)],
          ["table", dirty(rng, () => rng() < 0.5)],
          ["xAxisLabel", dirty(rng, () => "X")],
          ["valueAxisLabel", dirty(rng, () => "Y")],
          ["height", dirty(rng, () => 220)],
          ["minTickSpacing", dirty(rng, () => 40)],
          ["includeZero", dirty(rng, () => rng() < 0.5)],
          ["domain", maybeDomain(rng)],
        ])],
        ["class", maybeClass(rng)],
        ["className", maybeClass(rng)],
      ]);
      runPair(
        () => createLineChart(cfg as never),
        () => createChart({ type: chartLine, ...(cfg as never) }),
        (el) => snapCommon(el, "mtrl-chart--line"),
      );
    }
  });

  test("scatter: 200 seeded configs match createScatterChart", () => {
    const rng = createRng(0x5ca70003);
    for (let i = 0; i < 200; i++) {
      const sCount = Math.floor(rng() * 3);
      const series = Array.from({ length: sCount }, (_, si) => obj([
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
        ["options", obj([
          ["title", dirty(rng, () => "Title")],
          ["summary", dirty(rng, () => "Summary")],
          ["ariaLabel", dirty(rng, () => "Custom scatter")],
          ["unit", dirty(rng, () => "%")],
          ["formatValue", dirty(rng, () => (v: number) => `${v}!`)],
          ["formatX", dirty(rng, () => (x: number) => `[${x}]`)],
          ["legend", dirty(rng, () => rng() < 0.5)],
          ["table", dirty(rng, () => rng() < 0.5)],
          ["xAxisLabel", dirty(rng, () => "X")],
          ["valueAxisLabel", dirty(rng, () => "Y")],
          ["height", dirty(rng, () => 220)],
          ["minTickSpacing", dirty(rng, () => 40)],
          ["includeZero", dirty(rng, () => rng() < 0.5)],
          ["domain", maybeDomain(rng)],
          ["xDomain", maybeDomain(rng)],
        ])],
        ["class", maybeClass(rng)],
        ["className", maybeClass(rng)],
      ]);
      runPair(
        () => createScatterChart(cfg as never),
        () => createChart({ type: chartScatter, ...(cfg as never) }),
        (el) => snapCommon(el, "mtrl-chart--scatter"),
      );
    }
  });

  test("pie: 200 seeded configs match createPieChart", () => {
    const rng = createRng(0x91e00004);
    for (let i = 0; i < 200; i++) {
      const slices = Array.from({ length: Math.floor(rng() * 5) }, (_, si) => obj([
        ["id", dirty(rng, () => `sl${si}`)],
        ["label", dirty(rng, () => `Slice ${si}`)],
        ["value", dirty(rng, () => Math.round(rng() * 40) - 5)],
        ["unit", dirty(rng, () => "%")],
      ]));
      const cfg = obj([
        ["data", obj([["slices", dirty(rng, () => slices)]])],
        ["options", genOptions<PieOptions>(rng, {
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
      runPair(
        () => createPieChart(cfg as never),
        () => createChart({ type: chartPie, ...(cfg as never) }),
        (el) => ({
          ...snapCommon(el, "mtrl-chart--pie"),
          emptyHidden: el.querySelector<HTMLElement>(".mtrl-pie-chart__empty")?.hidden,
        }),
      );
    }
  });

  test("radar: 200 seeded configs match createRadarChart", () => {
    const rng = createRng(0x2ada0005);
    const dims = ["Speed", "Quality", "Cost", "Safety"];
    for (let i = 0; i < 200; i++) {
      const series = Array.from({ length: Math.floor(rng() * 3) }, (_, si) => obj([
        ["id", dirty(rng, () => `s${si}`)],
        ["label", dirty(rng, () => `Series ${si}`)],
        ["values", dirty(rng, () => obj(dims.map((d) => [d, dirty(rng, () => Math.round(rng() * 100))])))],
      ]));
      const cfg = obj([
        ["data", obj([
          ["dimensions", dirty(rng, () => dims.slice(0, 3))],
          ["series", dirty(rng, () => series)],
        ])],
        ["options", genOptions<RadarOptions>(rng, {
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
      runPair(
        () => createRadarChart(cfg as never),
        () => createChart({ type: chartRadar, ...(cfg as never) }),
        (el) => ({
          ...snapCommon(el, "mtrl-chart--radar"),
          spokes: el.querySelectorAll(".mtrl-radar-chart__spoke").length,
        }),
      );
    }
  });

  test("gauge: 200 seeded configs match createGauge", () => {
    const rng = createRng(0x6a060006);
    for (let i = 0; i < 200; i++) {
      const cfg = obj([
        ["data", obj([["value", dirty(rng, () => Math.round(rng() * 120) - 10)]])],
        ["options", genOptions<GaugeOptions>(rng, {
          min: () => pick(rng, [0, 10, 50]),
          max: () => pick(rng, [100, 10, 200]),
          unit: () => "%",
          formatValue: () => fmtVal(rng),
          title: () => "Title",
          summary: () => "Summary",
          ariaLabel: () => "Custom gauge",
          thresholds: () => pick(rng, [[50, 80], [10, 50, 50, 150], []]),
          height: () => 180,
          table: () => false,
        })],
        ["class", maybeClass(rng)],
        ["className", maybeClass(rng)],
      ]);
      runPair(
        () => createGauge(cfg as never),
        () => createChart({ type: chartGauge, ...(cfg as never) }),
        (el) => ({
          ...snapCommon(el, "mtrl-chart--gauge"),
          track: el.querySelector(".mtrl-gauge__track")?.getAttribute("d"),
          valueArc: el.querySelector(".mtrl-gauge__value")?.getAttribute("d"),
          thresholds: el.querySelectorAll(".mtrl-gauge__threshold").length,
          valueText: el.querySelector(".mtrl-gauge__value-text")?.textContent,
          rangeText: el.querySelector(".mtrl-gauge__range-text")?.textContent,
          thresholdText: el.querySelector(".mtrl-gauge__threshold-text")?.textContent,
        }),
      );
    }
  });

  test("sparkline: 200 seeded configs match createSparkline", () => {
    const rng = createRng(0x59a20007);
    for (let i = 0; i < 200; i++) {
      const points = Array.from({ length: Math.floor(rng() * 5) }, (_, pi) => obj([
        ["id", dirty(rng, () => `pt${pi}`)],
        ["value", dirty(rng, () => Math.round(rng() * 30) - 5)],
        ["label", dirty(rng, () => `P${pi}`)],
      ]));
      const cfg = obj([
        ["data", obj([["points", dirty(rng, () => points)]])],
        ["options", genOptions<SparklineOptions>(rng, {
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
      runPair(
        () => createSparkline(cfg as never),
        () => createChart({ type: chartSparkline, ...(cfg as never) }),
        (el) => ({
          ...snapCommon(el, "mtrl-chart--sparkline"),
          dots: [...el.querySelectorAll(".mtrl-chart__dot")].map((d) => ({
            point: d.getAttribute("data-point"),
            cx: d.getAttribute("cx"),
            cy: d.getAttribute("cy"),
          })),
        }),
      );
    }
  });
});

describe("chartPie", () => {
  test("draws slices, supports doughnut mode, empty state, and share detail", () => {
    const chart = createChart({
      type: chartPie,
      data: {
        slices: [
          { id: "a", label: "Alpha", value: 30 },
          { id: "b", label: "Beta", value: 70 },
        ],
      },
      options: { doughnut: true, unit: "%" },
    });
    document.body.appendChild(chart.element);
    expect(chart.element.classList.contains("mtrl-chart--pie")).toBe(true);
    expect(chart.element.classList.contains("mtrl-pie-chart--doughnut")).toBe(true);
    expect(chart.element.querySelectorAll(".mtrl-chart__mark--slice").length).toBe(2);
    const focused: PieDetail[] = [];
    chart.on("pointfocus", (detail) => focused.push(detail));
    chart.element.focus();
    expect(focused[0]?.share).toBeCloseTo(0.3, 5);

    chart.setData({ slices: [] });
    expect(chart.element.querySelector<HTMLElement>(".mtrl-pie-chart__empty")?.hidden).toBe(false);
    chart.destroy();
  });
});

describe("chartRadar", () => {
  test("draws radial grid, spokes, filled star, table, and dimension detail", () => {
    const chart = createChart({
      type: chartRadar,
      data: {
        dimensions: ["Speed", "Quality", "Cost"],
        series: [
          { id: "v1", label: "V1", values: { Speed: 80, Quality: 90, Cost: 60 } },
          { id: "v2", label: "V2", values: { Speed: 70, Quality: null, Cost: 85 } },
        ],
      },
    });
    document.body.appendChild(chart.element);
    expect(chart.element.classList.contains("mtrl-chart--radar")).toBe(true);
    expect(chart.element.querySelectorAll(".mtrl-radar-chart__spoke").length).toBe(3);
    expect(chart.element.querySelectorAll(".mtrl-chart__mark--radar").length).toBe(3);
    const focused: RadarDetail[] = [];
    chart.on("pointfocus", (detail) => focused.push(detail));
    chart.element.focus();
    expect(focused[0]?.dimension).toBe("Speed");
    expect(chart.element.querySelector("table")?.tBodies[0].rows.length).toBe(3);
    chart.destroy();
  });
});

describe("chartGauge", () => {
  test("GAUGE_DEFAULTS angle literals match Math.PI * 0.75 and Math.PI * 2.25 exactly", () => {
    expect(GAUGE_DEFAULTS.START_ANGLE).toBe(Math.PI * 0.75);
    expect(GAUGE_DEFAULTS.END_ANGLE).toBe(Math.PI * 2.25);
  });

  test("draws track, value arc, thresholds, and full accessible svg label", () => {
    const chart = createChart({
      type: chartGauge,
      data: { value: 72 },
      options: { min: 0, max: 100, unit: "%", thresholds: [50, 85], title: "CPU" },
    });
    document.body.appendChild(chart.element);
    expect(chart.element.classList.contains("mtrl-chart--gauge")).toBe(true);
    expect(chart.element.querySelector(".mtrl-gauge__track")).toBeTruthy();
    expect(chart.element.querySelector(".mtrl-gauge__value")).toBeTruthy();
    expect(chart.element.querySelectorAll(".mtrl-gauge__threshold").length).toBe(2);
    const svg = chart.element.querySelector("svg.mtrl-chart__plot--gauge");
    expect(svg?.getAttribute("role")).toBe("img");
    expect(svg?.getAttribute("aria-label")).toContain("72 %");
    expect(svg?.getAttribute("aria-label")).toContain("range 0 – 100 %");
    expect(svg?.getAttribute("aria-label")).toContain("thresholds 50, 85 %");
    chart.destroy();
  });

  test("draws the same data, options, attributes and markup as createPieChart across clean and dirty configs", () => {
    const snap = (el: HTMLElement) => ({
      tag: el.tagName,
      classes: [...el.classList].filter((c) => c !== "mtrl-chart--pie").sort(),
      ariaLabel: el.getAttribute("aria-label"),
      svgRole: el.querySelector("svg.mtrl-chart__plot")?.getAttribute("role"),
      svgAriaLabel: el.querySelector("svg.mtrl-chart__plot")?.getAttribute("aria-label"),
      slices: [...el.querySelectorAll(".mtrl-chart__mark--slice")].map((m) => ({
        slice: m.getAttribute("data-slice"),
        value: m.getAttribute("data-value"),
        d: m.getAttribute("d"),
      })),
      emptyHidden: el.querySelector<HTMLElement>(".mtrl-pie-chart__empty")?.hidden,
      legend: [...el.querySelectorAll(".mtrl-chart__legend-item")].map((n) => n.textContent),
      rows: [...el.querySelectorAll("tbody tr")].map((tr) => [...tr.cells].map((c) => c.textContent)),
    });
    const base = { slices: [{ id: "a", label: "Alpha", value: 30 }, { id: "b", label: "Beta", value: 70 }] };
    const cases: Record<string, unknown>[] = [
      { data: base, options: { title: "Share", unit: "%" } },
      { data: base, options: { doughnut: true, innerRadius: 0.6, table: false } },
      {
        data: {
          slices: [
            { id: "", value: 10 },
            { id: 99, value: 10 },
            { value: 10 },
            { id: "a", value: "25", label: 7, unit: 5 },
            { id: "b", value: -5 },
            { id: "c", value: Number.NaN },
          ],
        },
        options: { title: "", summary: "", unit: "", ariaLabel: "" },
      },
      { data: base, options: { legend: 0, table: "true", doughnut: "true", height: "240" } },
      { data: base, options: { legend: "true", table: 0, doughnut: 0 } },
      { data: base, class: ["a-class", "b-class"] },
      { data: base, className: ["cn-one", "cn-two"] },
      { data: { slices: [] } },
    ];
    for (const c of cases) {
      const legacy = createPieChart(c as never);
      const unified = createChart({ type: chartPie, ...(c as never) });
      document.body.append(legacy.element, unified.element);
      expect(unified.getData()).toEqual(legacy.getData());
      expect(unified.getOptions()).toEqual(legacy.getOptions());
      expect(snap(unified.element)).toEqual(snap(legacy.element));
      legacy.destroy();
      unified.destroy();
    }
  });

  test("draws the same data, options, attributes and markup as createRadarChart across clean and dirty configs", () => {
    const snap = (el: HTMLElement) => ({
      tag: el.tagName,
      classes: [...el.classList].filter((c) => c !== "mtrl-chart--radar").sort(),
      ariaLabel: el.getAttribute("aria-label"),
      svgRole: el.querySelector("svg.mtrl-chart__plot")?.getAttribute("role"),
      svgAriaLabel: el.querySelector("svg.mtrl-chart__plot")?.getAttribute("aria-label"),
      marks: [...el.querySelectorAll(".mtrl-chart__mark--radar")].map((m) => ({
        series: m.getAttribute("data-series"),
        d: m.getAttribute("d"),
      })),
      spokes: el.querySelectorAll(".mtrl-radar-chart__spoke").length,
      legend: [...el.querySelectorAll(".mtrl-chart__legend-item")].map((n) => n.textContent),
      rows: [...el.querySelectorAll("tbody tr")].map((tr) => [...tr.cells].map((c) => c.textContent)),
    });
    const base = {
      dimensions: ["Speed", "Quality", "Cost"],
      series: [
        { id: "v1", label: "V1", values: { Speed: 80, Quality: 90, Cost: 60 } },
        { id: "v2", label: "V2", values: { Speed: 70, Quality: null, Cost: 85 } },
      ],
    };
    const cases: Record<string, unknown>[] = [
      { data: base, options: { title: "Compare", unit: "pts", min: 0, max: 100 } },
      {
        data: {
          dimensions: ["Speed", "", 42, "Quality", "Cost"],
          series: [
            { id: "", values: { Speed: 10 } },
            { id: 99, values: { Speed: 10 } },
            { id: "v1", values: { Speed: "40", Quality: null, Cost: Number.NaN } },
          ],
        },
        options: { title: "", summary: "", unit: "", ariaLabel: "" },
      },
      { data: base, options: { title: "Compare", table: false } },
      { data: base, options: { legend: 0, table: "true", height: "260" } },
      { data: base, class: ["a-class", "b-class"] },
      { data: base, className: "cn-single" },
      { data: { series: [] } },
    ];
    for (const c of cases) {
      const legacy = createRadarChart(c as never);
      const unified = createChart({ type: chartRadar, ...(c as never) });
      document.body.append(legacy.element, unified.element);
      expect(unified.getData()).toEqual(legacy.getData());
      expect(unified.getOptions()).toEqual(legacy.getOptions());
      expect(snap(unified.element)).toEqual(snap(legacy.element));
      legacy.destroy();
      unified.destroy();
    }
  });

  test("draws the same data, options, attributes and markup as createGauge across clean and dirty configs", () => {
    const snap = (el: HTMLElement) => ({
      tag: el.tagName,
      classes: [...el.classList].filter((c) => c !== "mtrl-chart--gauge").sort(),
      ariaLabel: el.getAttribute("aria-label"),
      svgRole: el.querySelector("svg.mtrl-chart__plot")?.getAttribute("role"),
      svgAriaLabel: el.querySelector("svg.mtrl-chart__plot")?.getAttribute("aria-label"),
      track: el.querySelector(".mtrl-gauge__track")?.getAttribute("d"),
      valueArc: el.querySelector(".mtrl-gauge__value")?.getAttribute("d"),
      thresholds: el.querySelectorAll(".mtrl-gauge__threshold").length,
      valueText: el.querySelector(".mtrl-gauge__value-text")?.textContent,
      rangeText: el.querySelector(".mtrl-gauge__range-text")?.textContent,
      thresholdText: el.querySelector(".mtrl-gauge__threshold-text")?.textContent,
    });
    const cases: Record<string, unknown>[] = [
      { data: { value: 72 }, options: { title: "CPU", unit: "%", min: 0, max: 100, thresholds: [50, 85] } },
      { data: { value: "42" }, options: { min: 10, max: 10, thresholds: [5, 50, 50, 120], title: "", summary: "", unit: "", ariaLabel: "" } },
      { data: { value: null }, options: { height: "180" } },
      { data: { value: Number.NaN }, class: ["a-class", "b-class"] },
      { data: { value: 150 }, className: "cn-single" },
    ];
    for (const c of cases) {
      const legacy = createGauge(c as never);
      const unified = createChart({ type: chartGauge, ...(c as never) });
      document.body.append(legacy.element, unified.element);
      expect(unified.getData()).toEqual(legacy.getData());
      expect(unified.getOptions()).toEqual(legacy.getOptions());
      expect(snap(unified.element)).toEqual(snap(legacy.element));
      legacy.destroy();
      unified.destroy();
    }
  });
});

describe("chartSparkline", () => {
  test("draws line and area segments with null gaps, table and point navigation", () => {
    const chart = createChart({
      type: chartSparkline,
      data: {
        points: [
          { id: "p1", value: 10, label: "Mon" },
          { id: "p2", value: null, label: "Tue" },
          { id: "p3", value: 25, label: "Wed" },
        ],
      },
      options: { area: true, unit: "ms" },
    });
    document.body.appendChild(chart.element);
    expect(chart.element.classList.contains("mtrl-chart--sparkline")).toBe(true);
    expect(chart.element.classList.contains("mtrl-sparkline")).toBe(true);
    expect(chart.element.querySelector(".mtrl-chart__mark--line")?.getAttribute("data-segments")).toBe("2");
    expect(chart.element.querySelectorAll(".mtrl-chart__mark--area").length).toBe(2);
    expect(chart.element.querySelectorAll(".mtrl-chart__dot").length).toBe(2);
    const table = chart.element.querySelector("table");
    expect(table?.tBodies[0].rows.length).toBe(3);
    expect(table?.tBodies[0].rows[1].cells[1].textContent).toBe("—");
    const focused: string[] = [];
    chart.on("pointfocus", (detail) => focused.push(detail.id));
    chart.element.focus();
    expect(focused[0]).toBe("p1");
    chart.destroy();
  });

  test("draws the same data, options, attributes and markup as createSparkline across clean and dirty configs", () => {
    const snap = (el: HTMLElement) => ({
      tag: el.tagName,
      classes: [...el.classList].filter((c) => c !== "mtrl-chart--sparkline").sort(),
      ariaLabel: el.getAttribute("aria-label"),
      svgRole: el.querySelector("svg.mtrl-chart__plot")?.getAttribute("role"),
      svgAriaLabel: el.querySelector("svg.mtrl-chart__plot")?.getAttribute("aria-label"),
      line: el.querySelector(".mtrl-chart__mark--line")?.getAttribute("d"),
      areas: [...el.querySelectorAll(".mtrl-chart__mark--area")].map((m) => m.getAttribute("d")),
      dots: [...el.querySelectorAll(".mtrl-chart__dot")].map((d) => ({
        point: d.getAttribute("data-point"),
        cx: d.getAttribute("cx"),
        cy: d.getAttribute("cy"),
      })),
      rows: [...el.querySelectorAll("tbody tr")].map((tr) => [...tr.cells].map((c) => c.textContent)),
    });
    const base = {
      points: [
        { id: "p1", value: 10, label: "Mon" },
        { id: "p2", value: null, label: "Tue" },
        { id: "p3", value: 25, label: "Wed" },
      ],
    };
    const cases: Record<string, unknown>[] = [
      { data: base, options: { title: "Trend", unit: "ms" } },
      { data: base, options: { area: true, includeZero: true, domain: [0, 30] } },
      {
        data: {
          points: [
            { id: "", value: "12", label: "" },
            { value: null },
            { id: 99, value: Number.NaN, label: 123 },
            { id: "ok", value: 20, label: "Thu" },
          ],
        },
      },
      { data: base, options: { title: "Trend", domain: [5, 5], table: false } },
      { data: base, options: { area: "true", table: 0, includeZero: undefined, height: "64" } },
      { data: base, options: { area: 0, table: "true", includeZero: 0 } },
      { data: base, class: ["a-class", "b-class"] },
      { data: base, className: "cn-single" },
      { data: { points: [] } },
    ];
    for (const c of cases) {
      const legacy = createSparkline(c as never);
      const unified = createChart({ type: chartSparkline, ...(c as never) });
      document.body.append(legacy.element, unified.element);
      expect(unified.getData()).toEqual(legacy.getData());
      expect(unified.getOptions()).toEqual(legacy.getOptions());
      expect(snap(unified.element)).toEqual(snap(legacy.element));
      legacy.destroy();
      unified.destroy();
    }
  });
});
