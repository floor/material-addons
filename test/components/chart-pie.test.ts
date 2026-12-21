// test/components/pie-chart.test.ts - the pie and doughnut chart on the shared core
import { beforeEach, describe, expect, test } from "bun:test";
import { createChart, chartPie } from "../../src/components/chart";
import type { ChartConfig, PieChartType, PieData as PieChartData, PieDetail as PieChartPointDetail } from "../../src/components/chart";
type PieChartConfig = Omit<ChartConfig<PieChartType>, "type">;
const createPieChart = (config: PieChartConfig = {}) => createChart({ type: chartPie, ...config });
import { installDom } from "../utils/dom";

installDom();

const data: PieChartData = {
  slices: [
    { id: "north", label: "North", value: 12 },
    { id: "south", label: "South", value: 9 },
    { id: "east", label: "East", value: 7 },
    // A zero slice stays in the legend and the table but draws no wedge.
    { id: "west", label: "West", value: 0 },
  ],
};

const mount = (config: PieChartConfig = {}) => {
  const chart = createPieChart({ data, ...config });
  document.body.appendChild(chart.element);
  return chart;
};

const slices = (chart: ReturnType<typeof mount>) =>
  [...chart.element.querySelectorAll<SVGPathElement>(".mtrl-chart__mark--slice")];

beforeEach(() => {
  document.body.replaceChildren();
});

describe("pie chart rendering", () => {
  test("draws one wedge per positive slice and skips a zero slice", () => {
    const chart = mount();
    expect(slices(chart).length).toBe(3);
    expect(slices(chart).map((path) => path.getAttribute("data-slice"))).toEqual(["north", "south", "east"]);
    expect(slices(chart).some((path) => path.getAttribute("d")?.includes("NaN"))).toBe(false);
    chart.destroy();
  });

  test("draws a doughnut with an inner radius", () => {
    const chart = mount({ options: { doughnut: true } });
    expect(chart.element.classList.contains("mtrl-pie-chart--doughnut")).toBe(true);
    const doughnut = slices(chart)[0].getAttribute("d") ?? "";
    expect((doughnut.match(/A/g) ?? []).length).toBe(2);
    chart.destroy();
    const pie = mount();
    expect((slices(pie)[0].getAttribute("d") ?? "").match(/A/g)?.length).toBe(1);
    pie.destroy();
  });

  test("draws a single positive slice as a full circle, pie and doughnut", () => {
    const full: PieChartData = {
      slices: [
        { id: "all", label: "All", value: 10 },
        { id: "none", label: "None", value: 0 },
      ],
    };
    const pie = createPieChart({ data: full });
    document.body.appendChild(pie.element);
    const piePath = slices(pie)[0].getAttribute("d") ?? "";
    expect((piePath.match(/A /g) ?? []).length).toBe(2);
    expect(piePath.includes("NaN")).toBe(false);
    pie.destroy();

    const doughnut = createPieChart({ data: full, options: { doughnut: true } });
    document.body.appendChild(doughnut.element);
    const doughnutPath = slices(doughnut)[0].getAttribute("d") ?? "";
    expect((doughnutPath.match(/A /g) ?? []).length).toBe(4);
    expect((doughnutPath.match(/M /g) ?? []).length).toBe(2);
    expect(doughnutPath.includes("NaN")).toBe(false);
    doughnut.destroy();
  });

  test("shows an empty state when the total is zero", () => {
    const chart = createPieChart({
      data: { slices: [{ id: "north", label: "North", value: 0 }] },
    });
    document.body.appendChild(chart.element);
    expect(slices(chart).length).toBe(0);
    const empty = chart.element.querySelector<HTMLElement>(".mtrl-pie-chart__empty");
    expect(empty?.hidden).toBe(false);
    expect(empty?.textContent).toBe("No data to show");
    expect(chart.element.querySelector("tbody tr td")?.textContent).toBe("0");
    chart.destroy();
  });

  test("renders the title, summary, legend and the native table", () => {
    const chart = mount({ options: { title: "Revenue share", summary: "Four regions.", unit: "M" } });
    expect(chart.element.querySelector(".mtrl-chart__title")?.textContent).toBe("Revenue share");
    expect(chart.element.querySelector(".mtrl-chart__summary")?.textContent).toBe("Four regions.");
    expect(chart.element.querySelectorAll(".mtrl-chart__legend-item").length).toBe(4);
    const table = chart.element.querySelector("table");
    expect(table?.tHead?.rows[0].cells[0].textContent).toBe("Slice");
    expect(table?.tHead?.rows[0].cells[1].textContent).toBe("Value");
    expect(table?.tBodies[0].rows.length).toBe(4);
    expect(table?.tBodies[0].rows[3].cells[1].textContent).toBe("0 M");
    chart.destroy();
  });

  test("gives a repeated role the hatch fallback in the legend", () => {
    const chart = mount();
    const samples = [...chart.element.querySelectorAll<SVGRectElement>(".mtrl-chart__legend-item rect[data-hatch]")];
    expect(samples.map((sample) => sample.dataset.hatch)).toEqual(["none", "none", "none", "diagonal"]);
    chart.destroy();
  });

  test("keeps the plot accessible when the table is off", () => {
    const chart = mount({ options: { table: false } });
    const svg = chart.element.querySelector("svg.mtrl-chart__plot");
    expect(chart.element.querySelector("table")).toBeNull();
    expect(svg?.getAttribute("role")).toBe("img");
    expect(svg?.getAttribute("aria-label")).toBe("Pie chart");
    chart.destroy();
  });
});

describe("pie chart options contract", () => {
  test("formatValue reaches table cells and the tooltip", () => {
    const chart = mount({ options: { formatValue: (value) => `$${value}` } });
    expect(chart.element.querySelector("tbody tr td")?.textContent).toBe("$12");
    chart.element.focus();
    expect(chart.element.querySelector(".mtrl-pie-chart__tooltip")?.textContent).toBe("North, $12");
    chart.destroy();
  });

  test("unit formats table cells and the tooltip when no formatter is set", () => {
    const chart = mount({ options: { unit: "kg" } });
    expect(chart.element.querySelector("tbody tr td")?.textContent).toBe("12 kg");
    chart.element.focus();
    expect(chart.element.querySelector(".mtrl-pie-chart__tooltip")?.textContent).toBe("North, 12 kg");
    chart.destroy();
  });

  test("fluent methods return the same public API", () => {
    const chart = mount();
    expect(chart.setOptions({ doughnut: true })).toBe(chart);
    expect(chart.setData(data)).toBe(chart);
    expect(chart.update({ options: { legend: false } })).toBe(chart);
    const handler = () => {};
    expect(chart.on("pointfocus", handler)).toBe(chart);
    expect(chart.off("pointfocus", handler)).toBe(chart);
    chart.destroy();
  });
});

describe("pie chart slice identity and focus", () => {
  test("keeps stable slice ids, units and shares in details", () => {
    const chart = createPieChart({
      data: {
        slices: [
          { id: "custom-slice-1", label: "North", value: 12, unit: "kg" },
          { id: "custom-slice-2", label: "South", value: 8 },
        ],
      },
      options: { unit: "M" },
    });
    document.body.appendChild(chart.element);
    expect(slices(chart).map((path) => path.getAttribute("data-slice"))).toEqual(["custom-slice-1", "custom-slice-2"]);
    const focused: PieChartPointDetail[] = [];
    chart.on("pointfocus", (detail) => focused.push(detail));
    chart.element.focus();
    expect(focused[0]).toEqual(expect.objectContaining({
      id: "custom-slice-1", unit: "kg", value: 12, share: 0.6,
    }));
    expect(chart.element.querySelector(".mtrl-pie-chart__tooltip")?.textContent).toBe("North, 12 kg");
    chart.destroy();
  });

  test("keeps focus by slice id across update and refreshes the detail silently", () => {
    const chart = mount();
    document.body.appendChild(chart.element);
    const focused: string[] = [];
    chart.on("pointfocus", (detail) => focused.push(detail.id));
    chart.element.focus();
    chart.element.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    expect(focused.at(-1)).toBe("south");

    const activated: PieChartPointDetail[] = [];
    chart.on("pointactivate", (detail) => activated.push(detail));
    const focusedBefore = focused.length;
    chart.update({
      data: {
        slices: [
          { id: "north", label: "North", value: 12 },
          { id: "south", label: "South", value: 18 },
          { id: "east", label: "East", value: 6 },
          { id: "west", label: "West", value: 0 },
        ],
      },
    });
    expect(focused.length).toBe(focusedBefore);
    expect(chart.element.querySelector(".mtrl-chart__focus")?.getAttribute("data-active")).toBe("south");
    expect(chart.element.querySelector(".mtrl-pie-chart__tooltip")?.textContent).toBe("South, 18");
    chart.element.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(activated[0]).toEqual(expect.objectContaining({ id: "south", value: 18 }));
    chart.destroy();
  });

  test("destroy is idempotent and empties the root", () => {
    const chart = mount();
    chart.destroy();
    expect(chart.element.children.length).toBe(0);
    expect(() => chart.destroy()).not.toThrow();
  });
});
