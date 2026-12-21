// test/components/sparkline.test.ts - the compact chart on the shared core
import { beforeEach, describe, expect, test } from "bun:test";
import { createChart, chartSparkline } from "../../src/components/chart";
import type { ChartConfig, SparklineChartType, SparklineData, SparklineDetail as SparklinePointDetail } from "../../src/components/chart";
type SparklineConfig = Omit<ChartConfig<SparklineChartType>, "type">;
const createSparkline = (config: SparklineConfig = {}) => createChart({ type: chartSparkline, ...config });
import { installDom } from "../utils/dom";

installDom();

const data: SparklineData = {
  points: [
    { id: "a", value: 4 },
    { id: "b", value: 9 },
    { id: "c", value: null },
    { id: "d", value: 12 },
    { id: "e", value: 7 },
  ],
};

const mount = (config: SparklineConfig = {}) => {
  const chart = createSparkline({ data, ...config });
  document.body.appendChild(chart.element);
  return chart;
};

const line = (chart: ReturnType<typeof mount>) =>
  chart.element.querySelector<SVGPathElement>(".mtrl-chart__mark--line");
const dots = (chart: ReturnType<typeof mount>) =>
  [...chart.element.querySelectorAll<SVGCircleElement>(".mtrl-chart__dot")];

beforeEach(() => {
  document.body.replaceChildren();
});

describe("sparkline rendering", () => {
  test("draws one line with a gap and a dot per finite point", () => {
    const chart = mount();
    expect(line(chart)?.getAttribute("data-segments")).toBe("2");
    expect((line(chart)?.getAttribute("d") ?? "").match(/M/g)?.length).toBe(2);
    expect(dots(chart).map((dot) => dot.getAttribute("data-point"))).toEqual(["a", "b", "d", "e"]);
    expect(line(chart)?.getAttribute("d")?.includes("NaN")).toBe(false);
    chart.destroy();
  });

  test("draws filled areas when asked", () => {
    const chart = mount({ options: { area: true } });
    expect(chart.element.querySelectorAll(".mtrl-chart__mark--area").length).toBe(2);
    expect(line(chart)).toBeTruthy();
    chart.destroy();
  });

  test("keeps a flat domain visible and finite", () => {
    const flat = createSparkline({ data: { points: [{ value: 5 }, { value: 5 }, { value: 5 }] } });
    document.body.appendChild(flat.element);
    expect((line(flat)?.getAttribute("d") ?? "").includes("NaN")).toBe(false);
    expect(dots(flat).length).toBe(3);
    flat.destroy();

    const zero = createSparkline({ data: { points: [{ value: 0 }, { value: 0 }, { value: 0 }] } });
    document.body.appendChild(zero.element);
    expect((line(zero)?.getAttribute("d") ?? "").includes("NaN")).toBe(false);
    expect(dots(zero).length).toBe(3);
    zero.destroy();
  });

  test("renders the table with units and a missing measurement", () => {
    const chart = mount({ options: { unit: "M" } });
    const table = chart.element.querySelector("table");
    expect(table?.tHead?.rows[0].cells[0].textContent).toBe("Point");
    expect(table?.tHead?.rows[0].cells[1].textContent).toBe("Value");
    expect(table?.tBodies[0].rows.length).toBe(5);
    expect(table?.tBodies[0].rows[0].cells[1].textContent).toBe("4 M");
    expect(table?.tBodies[0].rows[2].cells[1].textContent).toBe("—");
    chart.destroy();
  });

  test("keeps the plot accessible when the table is off", () => {
    const chart = mount({ options: { table: false } });
    const svg = chart.element.querySelector("svg.mtrl-chart__plot");
    expect(chart.element.querySelector("table")).toBeNull();
    expect(svg?.getAttribute("role")).toBe("img");
    expect(svg?.getAttribute("aria-label")).toBe("Sparkline");
    chart.destroy();
  });

  test("uses the deterministic point:index fallback for points without ids", () => {
    const chart = createSparkline({ data: { points: [{ value: 1 }, { value: 2 }] } });
    document.body.appendChild(chart.element);
    expect(dots(chart).map((dot) => dot.getAttribute("data-point"))).toEqual(["point:0", "point:1"]);
    chart.destroy();
  });
});

describe("sparkline options contract", () => {
  test("formatValue reaches table cells and the tooltip", () => {
    const chart = mount({ options: { formatValue: (value) => `$${value}` } });
    expect(chart.element.querySelector("tbody tr td")?.textContent).toBe("$4");
    chart.element.focus();
    expect(chart.element.querySelector(".mtrl-sparkline__tooltip")?.textContent).toBe("1, $4");
    chart.destroy();
  });

  test("fluent methods return the same public API", () => {
    const chart = mount();
    expect(chart.setOptions({ area: true })).toBe(chart);
    expect(chart.setData(data)).toBe(chart);
    expect(chart.update({ options: { table: false } })).toBe(chart);
    const handler = () => {};
    expect(chart.on("pointfocus", handler)).toBe(chart);
    expect(chart.off("pointfocus", handler)).toBe(chart);
    chart.destroy();
  });
});

describe("sparkline point identity and focus", () => {
  test("keeps focus by point id across update and refreshes the detail silently", () => {
    const chart = mount();
    document.body.appendChild(chart.element);
    const focused: string[] = [];
    chart.on("pointfocus", (detail) => focused.push(detail.id));
    chart.element.focus();
    chart.element.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    expect(focused.at(-1)).toBe("b");

    const activated: SparklinePointDetail[] = [];
    chart.on("pointactivate", (detail) => activated.push(detail));
    const focusedBefore = focused.length;
    chart.update({
      data: {
        points: [
          { id: "a", value: 4 },
          { id: "b", value: 18 },
          { id: "c", value: null },
          { id: "d", value: 12 },
          { id: "e", value: 7 },
        ],
      },
    });
    expect(focused.length).toBe(focusedBefore);
    expect(chart.element.querySelector(".mtrl-chart__focus")?.getAttribute("data-active")).toBe("b");
    expect(chart.element.querySelector(".mtrl-sparkline__tooltip")?.textContent).toBe("2, 18");
    chart.element.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(activated[0]).toEqual(expect.objectContaining({ id: "b", value: 18 }));
    chart.destroy();
  });

  test("destroy is idempotent and empties the root", () => {
    const chart = mount();
    chart.destroy();
    expect(chart.element.children.length).toBe(0);
    expect(() => chart.destroy()).not.toThrow();
  });
});
