// test/components/line-chart.test.ts - the line and area chart on the shared core
import { beforeEach, describe, expect, test } from "bun:test";
import { createChart, chartLine } from "../../src/components/chart";
import type { ChartConfig, LineChartType, LineData as LineChartData, LineDetail as LineChartPointDetail } from "../../src/components/chart";
type LineChartConfig = Omit<ChartConfig<LineChartType>, "type">;
const createLineChart = (config: LineChartConfig = {}) => createChart({ type: chartLine, ...config });
import { installDom } from "../utils/dom";

installDom();

const data: LineChartData = {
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

const mount = (config: LineChartConfig = {}) => {
  const chart = createLineChart({ data, ...config });
  document.body.appendChild(chart.element);
  return chart;
};

const lines = (chart: ReturnType<typeof mount>) =>
  [...chart.element.querySelectorAll<SVGPathElement>(".mtrl-chart__mark--line")];
const areas = (chart: ReturnType<typeof mount>) =>
  [...chart.element.querySelectorAll<SVGPathElement>(".mtrl-chart__mark--area")];

beforeEach(() => {
  document.body.replaceChildren();
});

describe("line chart rendering", () => {
  test("draws one line per series and breaks it at a null measurement", () => {
    const chart = mount();
    expect(lines(chart).length).toBe(2);
    const north = lines(chart).find((path) => path.getAttribute("data-series") === "north");
    const south = lines(chart).find((path) => path.getAttribute("data-series") === "south");
    expect(north?.getAttribute("data-segments")).toBe("2");
    expect(south?.getAttribute("data-segments")).toBe("1");
    // The south line connects three points; the gapped north line has one
    // command per segment and no segment crossing the gap.
    expect((south?.getAttribute("d") ?? "").match(/L/g)?.length).toBe(2);
    chart.destroy();
  });

  test("draws filled areas when asked, with the area modifier", () => {
    const chart = mount({ options: { area: true } });
    expect(chart.element.classList.contains("mtrl-line-chart--area")).toBe(true);
    expect(areas(chart).length).toBe(3);
    expect(lines(chart).length).toBe(2);
    expect(areas(chart).every((path) => path.getAttribute("data-series"))).toBe(true);
    chart.destroy();
  });

  test("uses the mark family cues in the legend", () => {
    const line = mount();
    expect(line.element.querySelector(".mtrl-chart__sample [data-dash]")).toBeTruthy();
    line.destroy();
    const area = mount({ options: { area: true } });
    expect(area.element.querySelector(".mtrl-chart__sample [data-hatch]")).toBeTruthy();
    area.destroy();
  });

  test("renders the title, summary, legend and the native table", () => {
    const chart = mount({ options: { title: "Revenue", summary: "Every region grows." } });
    expect(chart.element.querySelector(".mtrl-chart__title")?.textContent).toBe("Revenue");
    expect(chart.element.querySelector(".mtrl-chart__summary")?.textContent).toBe("Every region grows.");
    expect(chart.element.querySelectorAll(".mtrl-chart__legend-item").length).toBe(2);
    const table = chart.element.querySelector("table");
    expect(table?.tHead?.rows[0].cells.length).toBe(3);
    expect(table?.tBodies[0].rows.length).toBe(3);
    expect(table?.tBodies[0].rows[1].cells[1].textContent).toBe("—");
    chart.destroy();
  });

  test("keeps the plot accessible when the table is off", () => {
    const chart = mount({ options: { table: false } });
    const svg = chart.element.querySelector("svg.mtrl-chart__plot");
    expect(chart.element.querySelector("table")).toBeNull();
    expect(svg?.getAttribute("role")).toBe("img");
    expect(svg?.getAttribute("aria-label")).toBe("Line chart");
    chart.destroy();
  });
});

describe("line chart x scales", () => {
  test("draws categorical ticks from the declared category order", () => {
    const chart = mount();
    const ticks = [...chart.element.querySelectorAll(".mtrl-chart__tick-label")].map((node) => node.textContent);
    expect(ticks).toContain("Q1");
    expect(chart.getOptions().xScale).toBeUndefined();
    chart.destroy();
  });

  test("supports a linear x scale and formats its ticks", () => {
    const linear: LineChartData = {
      series: [{
        id: "north",
        points: [
          { id: "a", x: 1, y: 4 },
          { id: "b", x: 2, y: 9 },
          { id: "c", x: 3, y: 7 },
        ],
      }],
    };
    const chart = createLineChart({
      data: linear,
      options: { xScale: "linear", formatX: (value) => `${value}s` },
    });
    document.body.appendChild(chart.element);
    const root = chart.element.querySelector(".mtrl-chart__plot");
    const ticks = [...chart.element.querySelectorAll(".mtrl-chart__tick-label")].map((node) => node.textContent ?? "");
    expect(ticks.some((text) => text.endsWith("s"))).toBe(true);
    const line = lines(chart)[0];
    expect(line?.getAttribute("d")?.includes("L")).toBe(true);
    expect(root).toBeTruthy();
    chart.destroy();
  });

  test("supports a time x scale", () => {
    const start = new Date("2026-01-01T00:00:00Z");
    const time: LineChartData = {
      series: [{
        id: "north",
        points: [
          { id: "jan", x: start, y: 4 },
          { id: "feb", x: new Date("2026-02-01T00:00:00Z"), y: 9 },
          { id: "mar", x: new Date("2026-03-01T00:00:00Z"), y: 7 },
        ],
      }],
    };
    const chart = createLineChart({
      data: time,
      options: { xScale: "time", formatX: (value) => (value instanceof Date ? value.toISOString().slice(0, 7) : String(value)) },
    });
    document.body.appendChild(chart.element);
    const ticks = [...chart.element.querySelectorAll(".mtrl-chart__tick-label")].map((node) => node.textContent ?? "");
    expect(ticks.some((text) => /^\d{4}-\d{2}$/.test(text))).toBe(true);
    const table = chart.element.querySelector("table");
    expect(table?.tHead?.rows[0].cells[0]?.textContent).toBe("Date");
    chart.destroy();
  });
});

describe("line chart options contract", () => {
  test("renders both axis titles", () => {
    const chart = mount({ options: { xAxisLabel: "Quarter", valueAxisLabel: "Revenue" } });
    const titles = [...chart.element.querySelectorAll(".mtrl-chart__axis-title")].map((node) => node.textContent).sort();
    expect(titles).toEqual(["Quarter", "Revenue"]);
    chart.destroy();
  });

  test("formatValue reaches ticks, table cells and the tooltip", () => {
    const chart = mount({ options: { formatValue: (value) => `$${value}` } });
    const ticks = [...chart.element.querySelectorAll(".mtrl-chart__tick-label")].map((node) => node.textContent ?? "");
    expect(ticks.some((text) => text.startsWith("$"))).toBe(true);
    expect(chart.element.querySelector("tbody tr td")?.textContent).toBe("$12");
    chart.element.focus();
    expect(chart.element.querySelector(".mtrl-line-chart__tooltip")?.textContent).toBe("North, Q1, $12");
    chart.destroy();
  });

  test("unit formats table cells and the tooltip when no formatter is set", () => {
    const chart = mount({ options: { unit: "kg" } });
    expect(chart.element.querySelector("tbody tr td")?.textContent).toBe("12 kg");
    chart.element.focus();
    expect(chart.element.querySelector(".mtrl-line-chart__tooltip")?.textContent).toBe("North, Q1, 12 kg");
    chart.destroy();
  });

  test("fluent methods return the same public API", () => {
    const chart = mount();
    expect(chart.setOptions({ area: true })).toBe(chart);
    expect(chart.setData(data)).toBe(chart);
    expect(chart.update({ options: { legend: false } })).toBe(chart);
    const handler = () => {};
    expect(chart.on("pointfocus", handler)).toBe(chart);
    expect(chart.off("pointfocus", handler)).toBe(chart);
    chart.destroy();
  });
});

describe("line chart point identity and focus", () => {
  const custom: LineChartData = {
    categories: ["q1", "q2"],
    series: [{
      id: "north",
      label: "North",
      points: [
        { id: "custom-pt-1", x: "q1", y: 12, unit: "kg" },
        { id: "custom-pt-2", x: "q2", y: 18 },
      ],
    }],
  };

  test("keeps caller-supplied point ids, units and x in details", () => {
    const chart = createLineChart({ data: custom, options: { unit: "M" } });
    document.body.appendChild(chart.element);
    const focused: LineChartPointDetail[] = [];
    chart.on("pointfocus", (detail) => focused.push(detail));
    chart.element.focus();
    expect(focused[0]).toEqual(expect.objectContaining({
      id: "custom-pt-1", x: "q1", unit: "kg", value: 12,
    }));
    expect(chart.element.querySelector(".mtrl-line-chart__tooltip")?.textContent).toBe("North, q1, 12 kg");
    chart.destroy();
  });

  test("falls back to a deterministic x:series id when a point has none", () => {
    const chart = createLineChart({
      data: { series: [{ id: "south", points: [{ x: "q1", y: 4 }] }] },
    });
    document.body.appendChild(chart.element);
    const focused: string[] = [];
    chart.on("pointfocus", (detail) => focused.push(detail.id));
    chart.element.focus();
    expect(focused[0]).toBe("q1:south");
    chart.destroy();
  });

  test("keeps focus by point id across update and refreshes the detail silently", () => {
    const chart = createLineChart({ data: custom });
    document.body.appendChild(chart.element);
    const focused: string[] = [];
    chart.on("pointfocus", (detail) => focused.push(detail.id));
    chart.element.focus();
    chart.element.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    expect(focused.at(-1)).toBe("custom-pt-2");

    const activated: LineChartPointDetail[] = [];
    chart.on("pointactivate", (detail) => activated.push(detail));
    const focusedBefore = focused.length;
    chart.update({
      data: {
        ...custom,
        series: [{
          ...custom.series[0],
          points: [
            { id: "custom-pt-1", x: "q1", y: 12 },
            { id: "custom-pt-2", x: "q2", y: 30 },
          ],
        }],
      },
    });
    expect(focused.length).toBe(focusedBefore);
    expect(chart.element.querySelector(".mtrl-chart__focus")?.getAttribute("data-active")).toBe("custom-pt-2");
    expect(chart.element.querySelector(".mtrl-line-chart__tooltip")?.textContent).toBe("North, q2, 30");
    chart.element.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(activated[0]).toEqual(expect.objectContaining({ id: "custom-pt-2", x: "q2", value: 30 }));
    chart.destroy();
  });

  test("destroy is idempotent and empties the root", () => {
    const chart = mount();
    chart.destroy();
    expect(chart.element.children.length).toBe(0);
    expect(() => chart.destroy()).not.toThrow();
  });
});
