// test/components/bar-chart.test.ts - the bar chart on the shared core
import { beforeEach, describe, expect, test } from "bun:test";
import { createBarChart } from "../../src/components/bar-chart";
import type { BarChartConfig, BarChartData } from "../../src/components/bar-chart/types";
import { installDom } from "../utils/dom";

installDom();

const data: BarChartData = {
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

const mount = (config: BarChartConfig = {}) => {
  const chart = createBarChart({ data, ...config });
  document.body.appendChild(chart.element);
  return chart;
};

const marks = (chart: ReturnType<typeof mount>) =>
  [...chart.element.querySelectorAll<SVGRectElement>(".mtrl-chart__marks .mtrl-chart__mark")];

beforeEach(() => {
  document.body.replaceChildren();
});

describe("bar chart rendering", () => {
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

describe("bar chart updates", () => {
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
    const chart = mount({ options: { title: "Revenue" } });
    chart.setOptions({ stacked: true });
    expect(chart.getOptions().title).toBe("Revenue");
    expect(chart.getOptions().stacked).toBe(true);
    chart.destroy();
  });
});

describe("bar chart interaction", () => {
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
