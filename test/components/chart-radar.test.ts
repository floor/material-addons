// test/components/radar-chart.test.ts - values keyed by dimension on the shared core
import { beforeEach, describe, expect, test } from "bun:test";
import { createChart, chartRadar } from "../../src/components/chart";
import type { ChartConfig, RadarChartType, RadarData, RadarDetail as RadarPointDetail } from "../../src/components/chart";
type RadarChartConfig = Omit<ChartConfig<RadarChartType>, "type">;
const createRadarChart = (config: RadarChartConfig = {}) => createChart({ type: chartRadar, ...config });
import { installDom } from "../utils/dom";

installDom();

const dimensions = ["speed", "range", "comfort", "cost", "safety"];
const data: RadarData = {
  dimensions,
  series: [
    { id: "north", label: "North", values: { speed: 4, range: 3, comfort: 5, cost: 2, safety: 4 } },
    { id: "south", label: "South", values: { speed: 3, range: null, comfort: 4, cost: 3, safety: 5 } },
  ],
};

const mount = (config: RadarChartConfig = {}) => {
  const chart = createRadarChart({ data, ...config });
  document.body.appendChild(chart.element);
  return chart;
};

const stars = (chart: ReturnType<typeof mount>) =>
  [...chart.element.querySelectorAll<SVGPathElement>(".mtrl-chart__mark--radar")];
const dots = (chart: ReturnType<typeof mount>) =>
  [...chart.element.querySelectorAll<SVGCircleElement>(".mtrl-chart__dot")];

beforeEach(() => {
  document.body.replaceChildren();
});

describe("radar chart rendering", () => {
  test("draws a filled star per series and breaks it at a missing value", () => {
    const chart = mount();
    // The missing value splits the south outline into two open segments.
    expect(stars(chart).length).toBe(3);
    const north = stars(chart).find((path) => path.getAttribute("data-series") === "north");
    const south = stars(chart).filter((path) => path.getAttribute("data-series") === "south");
    expect(north?.getAttribute("d")?.endsWith("Z")).toBe(true);
    expect(north?.getAttribute("fill")).not.toBe("none");
    expect(south.every((path) => !(path.getAttribute("d") ?? "").endsWith("Z"))).toBe(true);
    expect(south.every((path) => path.getAttribute("fill") === "none")).toBe(true);
    expect(dots(chart).length).toBe(9);
    chart.destroy();
  });

  test("respects the declared dimension order and discovers one when omitted", () => {
    const chart = mount();
    const labels = [...chart.element.querySelectorAll(".mtrl-chart__tick-label")].map((node) => node.textContent);
    expect(labels).toEqual(dimensions);
    chart.destroy();

    const discovered = createRadarChart({
      data: { series: [{ id: "north", values: { range: 1, speed: 2, cost: 3 } }] },
    });
    document.body.appendChild(discovered.element);
    const order = [...discovered.element.querySelectorAll(".mtrl-chart__tick-label")].map((node) => node.textContent);
    expect(order).toEqual(["range", "speed", "cost"]);
    discovered.destroy();
  });

  test("draws rings and spokes", () => {
    const chart = mount();
    expect(chart.element.querySelectorAll(".mtrl-radar-chart__grid").length).toBeGreaterThan(1);
    expect(chart.element.querySelectorAll(".mtrl-radar-chart__spoke").length).toBe(5);
    chart.destroy();
  });

  test("handles empty, too-sparse and flat domains without NaN geometry", () => {
    const empty = createRadarChart({ data: { series: [] } });
    document.body.appendChild(empty.element);
    expect(stars(empty).length).toBe(0);
    expect(empty.element.querySelector("svg")?.innerHTML.includes("NaN")).toBe(false);
    empty.destroy();

    const sparse = createRadarChart({
      data: { dimensions: ["a", "b"], series: [{ id: "north", values: { a: 1, b: 2 } }] },
    });
    document.body.appendChild(sparse.element);
    expect(stars(sparse).length).toBe(0);
    sparse.destroy();

    const flat = createRadarChart({
      data: {
        dimensions: ["a", "b", "c"],
        series: [{ id: "north", values: { a: 5, b: 5, c: 5 } }],
      },
      options: { min: 0, max: 5 },
    });
    document.body.appendChild(flat.element);
    expect(stars(flat).length).toBe(1);
    expect(flat.element.querySelector("svg")?.innerHTML.includes("NaN")).toBe(false);
    flat.destroy();
  });

  test("renders the legend and the native table with dimension rows", () => {
    const chart = mount({ options: { unit: "points" } });
    expect(chart.element.querySelectorAll(".mtrl-chart__legend-item").length).toBe(2);
    const table = chart.element.querySelector("table");
    expect(table?.tHead?.rows[0].cells[0].textContent).toBe("Dimension");
    expect(table?.tBodies[0].rows.length).toBe(5);
    expect(table?.tBodies[0].rows[0].cells[1].textContent).toBe("4 points");
    expect(table?.tBodies[0].rows[0].cells[2].textContent).toBe("3 points");
    expect(table?.tBodies[0].rows[1].cells[2].textContent).toBe("—");
    chart.destroy();
  });

  test("gives a repeated role the hatch fallback in the legend and the star", () => {
    const chart = createRadarChart({
      data: {
        dimensions: ["a", "b", "c"],
        series: [
          { id: "s1", values: { a: 1, b: 2, c: 3 } },
          { id: "s2", values: { a: 2, b: 3, c: 1 } },
          { id: "s3", values: { a: 3, b: 1, c: 2 } },
          { id: "s4", values: { a: 1, b: 1, c: 1 } },
        ],
      },
    });
    document.body.appendChild(chart.element);
    const samples = [...chart.element.querySelectorAll<SVGRectElement>(".mtrl-chart__legend-item rect[data-hatch]")];
    expect(samples.map((sample) => sample.dataset.hatch)).toEqual(["none", "none", "none", "diagonal"]);
    expect(stars(chart).find((path) => path.getAttribute("data-series") === "s4")?.getAttribute("data-hatch")).toBe("diagonal");
    chart.destroy();
  });

  test("keeps the plot accessible when the table is off", () => {
    const chart = mount({ options: { table: false } });
    const svg = chart.element.querySelector("svg.mtrl-chart__plot");
    expect(chart.element.querySelector("table")).toBeNull();
    expect(svg?.getAttribute("role")).toBe("img");
    expect(svg?.getAttribute("aria-label")).toBe("Radar chart");
    chart.destroy();
  });
});

describe("radar chart options contract", () => {
  test("formatValue and unit reach the table, the tooltip and the detail", () => {
    const chart = mount({ options: { unit: "points" } });
    expect(chart.element.querySelector("tbody tr td")?.textContent).toBe("4 points");
    chart.element.focus();
    expect(chart.element.querySelector(".mtrl-radar-chart__tooltip")?.textContent).toBe("North, speed, 4 points");
    chart.destroy();

    const formatted = mount({ options: { formatValue: (value) => `$${value}` } });
    expect(formatted.element.querySelector("tbody tr td")?.textContent).toBe("$4");
    formatted.destroy();
  });

  test("explicit bounds clamp geometry without NaN", () => {
    const chart = mount({ options: { min: 0, max: 3 } });
    expect(chart.getOptions().max).toBe(3);
    expect(chart.element.querySelector("svg")?.innerHTML.includes("NaN")).toBe(false);
    chart.destroy();
  });

  test("fluent methods return the same public API", () => {
    const chart = mount();
    expect(chart.setOptions({ max: 10 })).toBe(chart);
    expect(chart.setData(data)).toBe(chart);
    expect(chart.update({ options: { legend: false } })).toBe(chart);
    const handler = () => {};
    expect(chart.on("pointfocus", handler)).toBe(chart);
    expect(chart.off("pointfocus", handler)).toBe(chart);
    chart.destroy();
  });
});

describe("radar chart point identity and focus", () => {
  test("exposes stable ids and the dimension in details", () => {
    const chart = mount();
    const focused: RadarPointDetail[] = [];
    chart.on("pointfocus", (detail) => focused.push(detail));
    chart.element.focus();
    expect(focused[0]).toEqual(expect.objectContaining({
      id: "speed:north", dimension: "speed", value: 4, seriesId: "north",
    }));
    chart.destroy();
  });

  test("keeps focus by point id across update and refreshes the detail silently", () => {
    const chart = mount();
    document.body.appendChild(chart.element);
    const focused: string[] = [];
    chart.on("pointfocus", (detail) => focused.push(detail.id));
    chart.element.focus();
    chart.element.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    expect(focused.at(-1)).toBe("range:north");

    const activated: RadarPointDetail[] = [];
    chart.on("pointactivate", (detail) => activated.push(detail));
    const focusedBefore = focused.length;
    chart.update({
      data: {
        dimensions,
        series: [
          { id: "north", label: "North", values: { speed: 4, range: 9, comfort: 5, cost: 2, safety: 4 } },
          { id: "south", label: "South", values: { speed: 3, range: null, comfort: 4, cost: 3, safety: 5 } },
        ],
      },
    });
    expect(focused.length).toBe(focusedBefore);
    expect(chart.element.querySelector(".mtrl-chart__focus")?.getAttribute("data-active")).toBe("range:north");
    expect(chart.element.querySelector(".mtrl-radar-chart__tooltip")?.textContent).toBe("North, range, 9");
    chart.element.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(activated[0]).toEqual(expect.objectContaining({ id: "range:north", dimension: "range", value: 9 }));
    chart.destroy();
  });

  test("destroy is idempotent and empties the root", () => {
    const chart = mount();
    chart.destroy();
    expect(chart.element.children.length).toBe(0);
    expect(() => chart.destroy()).not.toThrow();
  });
});
