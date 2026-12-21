// test/components/scatter-chart.test.ts - numeric x/y points on the shared core
import { beforeEach, describe, expect, test } from "bun:test";
import { createChart, chartScatter } from "../../src/components/chart";
import type { ChartConfig, ScatterChartType, ScatterData, ScatterDetail as ScatterPointDetail } from "../../src/components/chart";
type ScatterChartConfig = Omit<ChartConfig<ScatterChartType>, "type">;
const createScatterChart = (config: ScatterChartConfig = {}) => createChart({ type: chartScatter, ...config });
import { installDom } from "../utils/dom";

installDom();

const data: ScatterData = {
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

const mount = (config: ScatterChartConfig = {}) => {
  const chart = createScatterChart({ data, ...config });
  document.body.appendChild(chart.element);
  return chart;
};

const markers = (chart: ReturnType<typeof mount>) =>
  [...chart.element.querySelectorAll<SVGElement>(".mtrl-scatter-chart__point")];

beforeEach(() => {
  document.body.replaceChildren();
});

describe("scatter chart rendering", () => {
  test("draws one marker per finite point and skips a missing measurement", () => {
    const chart = mount();
    expect(markers(chart).map((marker) => marker.getAttribute("data-point"))).toEqual(["n1", "n2", "s1", "s2"]);
    expect(markers(chart).every((marker) => Number.isFinite(Number(marker.getAttribute("cx"))))).toBe(true);
    chart.destroy();
  });

  test("gives each series its marker-shape fallback", () => {
    const chart = createScatterChart({
      data: {
        series: Array.from({ length: 5 }, (_, index) => ({
          id: `s${index}`,
          points: [{ id: `p${index}`, x: index, y: index + 1 }],
        })),
      },
    });
    document.body.appendChild(chart.element);
    expect(markers(chart).map((marker) => marker.getAttribute("data-marker")))
      .toEqual(["circle", "circle", "circle", "square", "square"]);
    chart.destroy();
  });

  test("draws both axes, their ticks and their titles", () => {
    const chart = mount({ options: { xAxisLabel: "Distance", valueAxisLabel: "Revenue", unit: "M" } });
    expect(chart.element.querySelectorAll(".mtrl-chart__tick-label").length).toBeGreaterThan(2);
    const titles = [...chart.element.querySelectorAll(".mtrl-chart__axis-title")].map((node) => node.textContent).sort();
    expect(titles).toEqual(["Distance", "Revenue"]);
    chart.destroy();
  });

  test("renders the legend and the native table with both coordinates", () => {
    const chart = mount();
    expect(chart.element.querySelectorAll(".mtrl-chart__legend-item").length).toBe(2);
    expect(chart.element.querySelector(".mtrl-chart__sample [data-marker]")).toBeTruthy();
    const table = chart.element.querySelector("table");
    expect(table?.tHead?.rows[0].cells[0].textContent).toBe("Point");
    expect([...(table?.tHead?.rows[0]?.cells ?? [])].map((cell) => cell.textContent)).toEqual(["Point", "X", "Y"]);
    expect(table?.tBodies[0].rows.length).toBe(5);
    expect(table?.tBodies[0].rows[2].cells[2].textContent).toBe("—");
    chart.destroy();
  });

  test("keeps the plot accessible when the table is off", () => {
    const chart = mount({ options: { table: false } });
    const svg = chart.element.querySelector("svg.mtrl-chart__plot");
    expect(chart.element.querySelector("table")).toBeNull();
    expect(svg?.getAttribute("role")).toBe("img");
    expect(svg?.getAttribute("aria-label")).toBe("Scatter chart");
    chart.destroy();
  });

  test("handles empty and flat domains without NaN geometry", () => {
    const empty = createScatterChart({ data: { series: [] } });
    document.body.appendChild(empty.element);
    expect(markers(empty).length).toBe(0);
    expect(empty.element.querySelector("svg")?.innerHTML.includes("NaN")).toBe(false);
    empty.destroy();

    const flat = createScatterChart({
      data: { series: [{ id: "north", points: [{ x: 5, y: 5 }, { x: 5, y: 5 }] }] },
    });
    document.body.appendChild(flat.element);
    expect(markers(flat).length).toBe(2);
    expect(markers(flat).every((marker) => Number.isFinite(Number(marker.getAttribute("cx"))))).toBe(true);
    expect(flat.element.querySelector("svg")?.innerHTML.includes("NaN")).toBe(false);
    flat.destroy();
  });

  test("honours explicit domains", () => {
    const chart = mount({ options: { xDomain: [0, 10], domain: [0, 100] } });
    const ticks = [...chart.element.querySelectorAll(".mtrl-chart__tick-label")].map((node) => node.textContent);
    expect(ticks).toContain("0");
    expect(chart.element.querySelector("svg")?.innerHTML.includes("NaN")).toBe(false);
    chart.destroy();
  });
});

describe("scatter chart options contract", () => {
  test("formatters and units reach both axes, the table and the tooltip", () => {
    const chart = mount({
      options: {
        formatX: (value) => `${value}s`,
        formatValue: (value) => `$${value}`,
      },
    });
    const ticks = [...chart.element.querySelectorAll(".mtrl-chart__tick-label")].map((node) => node.textContent ?? "");
    expect(ticks.some((text) => text.endsWith("s"))).toBe(true);
    expect(ticks.some((text) => text.startsWith("$"))).toBe(true);
    const cells = [...(chart.element.querySelector("tbody tr")?.cells ?? [])].map((cell) => cell.textContent);
    expect(cells).toEqual(["North 1", "1s", "$4"]);
    chart.element.focus();
    expect(chart.element.querySelector(".mtrl-scatter-chart__tooltip")?.textContent).toBe("North, 1s, $4");
    chart.destroy();
  });

  test("unit formats y cells when no value formatter is set", () => {
    const chart = mount({ options: { unit: "kg" } });
    const cells = [...(chart.element.querySelector("tbody tr")?.cells ?? [])].map((cell) => cell.textContent);
    expect(cells).toEqual(["North 1", "1", "4 kg"]);
    chart.destroy();
  });

  test("fluent methods return the same public API", () => {
    const chart = mount();
    expect(chart.setOptions({ height: 320 })).toBe(chart);
    expect(chart.setData(data)).toBe(chart);
    expect(chart.update({ options: { legend: false } })).toBe(chart);
    const handler = () => {};
    expect(chart.on("pointfocus", handler)).toBe(chart);
    expect(chart.off("pointfocus", handler)).toBe(chart);
    chart.destroy();
  });
});

describe("scatter chart point identity and focus", () => {
  test("keeps caller-supplied ids and exposes x and y in details", () => {
    const chart = createScatterChart({
      data: {
        series: [{
          id: "north",
          label: "North",
          points: [
            { id: "custom-pt-1", x: 1, y: 12, unit: "kg" },
            { id: "custom-pt-2", x: 2, y: 18 },
          ],
        }],
      },
      options: { unit: "M" },
    });
    document.body.appendChild(chart.element);
    expect(markers(chart).map((marker) => marker.getAttribute("data-point"))).toEqual(["custom-pt-1", "custom-pt-2"]);
    const focused: ScatterPointDetail[] = [];
    chart.on("pointfocus", (detail) => focused.push(detail));
    chart.element.focus();
    expect(focused[0]).toEqual(expect.objectContaining({
      id: "custom-pt-1", x: 1, y: 12, unit: "kg", value: 12,
    }));
    expect(chart.element.querySelector(".mtrl-scatter-chart__tooltip")?.textContent).toBe("North, 1, 12 kg");
    chart.destroy();
  });

  test("falls back to a deterministic series:index id", () => {
    const chart = createScatterChart({ data: { series: [{ id: "south", points: [{ x: 1, y: 2 }] }] } });
    document.body.appendChild(chart.element);
    expect(markers(chart)[0]?.getAttribute("data-point")).toBe("south:0");
    chart.destroy();
  });

  test("keeps focus by point id across update and refreshes the detail silently", () => {
    const chart = mount();
    document.body.appendChild(chart.element);
    const focused: string[] = [];
    chart.on("pointfocus", (detail) => focused.push(detail.id));
    chart.element.focus();
    chart.element.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    expect(focused.at(-1)).toBe("n2");

    const activated: ScatterPointDetail[] = [];
    chart.on("pointactivate", (detail) => activated.push(detail));
    const focusedBefore = focused.length;
    chart.update({
      data: {
        series: [
          {
            id: "north",
            label: "North",
            points: [
              { id: "n1", x: 1, y: 4 },
              { id: "n2", x: 2, y: 19 },
              { id: "n3", x: 3, y: null },
            ],
          },
          { id: "south", label: "South", points: [{ id: "s1", x: 1, y: 7 }, { id: "s2", x: 2, y: 12 }] },
        ],
      },
    });
    expect(focused.length).toBe(focusedBefore);
    expect(chart.element.querySelector(".mtrl-chart__focus")?.getAttribute("data-active")).toBe("n2");
    expect(chart.element.querySelector(".mtrl-scatter-chart__tooltip")?.textContent).toBe("North, 2, 19");
    chart.element.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(activated[0]).toEqual(expect.objectContaining({ id: "n2", x: 2, y: 19 }));
    chart.destroy();
  });

  test("destroy is idempotent and empties the root", () => {
    const chart = mount();
    chart.destroy();
    expect(chart.element.children.length).toBe(0);
    expect(() => chart.destroy()).not.toThrow();
  });
});
