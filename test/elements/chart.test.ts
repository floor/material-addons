// test/elements/chart.test.ts - the unified <m-chart> custom element
import { beforeEach, describe, expect, test } from "bun:test";
import { installDom } from "../utils/dom";
import {
  chartBar,
  chartGauge,
  chartLine,
  chartPie,
  chartRadar,
  chartScatter,
  chartSparkline,
} from "../../src/components/chart";
import { defineChart, type ChartElement } from "../../src/elements/chart";

installDom();

beforeEach(() => {
  document.body.replaceChildren();
});

describe("<m-chart> custom element", () => {
  test("requires a non-empty types array", () => {
    expect(() => defineChart({ types: [] })).toThrow(TypeError);
  });

  test("renders registered types, reflects shared and type attributes, and dispatches events", () => {
    const tag = defineChart({
      types: [chartBar, chartLine, chartScatter, chartPie, chartRadar, chartSparkline],
    });
    expect(tag).toBe("m-chart");

    // Calling again with the exact same type set is idempotent.
    expect(defineChart({
      types: [chartSparkline, chartRadar, chartPie, chartScatter, chartLine, chartBar],
    })).toBe("m-chart");

    // Calling again on the same tag with a different type set throws.
    expect(() => defineChart({ types: [chartBar] })).toThrow(/already defined/i);

    const el = document.createElement("m-chart") as ChartElement;
    el.setAttribute("type", "bar");
    el.setAttribute("title", "Revenue");
    el.setAttribute("unit", "M");
    el.setAttribute("stacked", "");
    el.data = {
      categories: ["q1", "q2"],
      series: [{ id: "n", label: "North", points: [{ id: "q1:n", category: "q1", value: 12 }, { id: "q2:n", category: "q2", value: 18 }] }],
    };
    document.body.appendChild(el);

    const root = el.shadowRoot?.querySelector(".mtrl-chart") as HTMLElement | null;
    expect(root).toBeTruthy();
    expect(root?.classList.contains("mtrl-chart--bar")).toBe(true);
    expect(root?.classList.contains("mtrl-bar-chart--stacked")).toBe(true);
    expect(el.shadowRoot?.querySelector(".mtrl-chart__title")?.textContent).toBe("Revenue");
    expect(el.shadowRoot?.querySelectorAll(".mtrl-chart__mark").length).toBe(2);

    const focused: unknown[] = [];
    el.addEventListener("pointfocus", (ev) => focused.push(ev.detail));
    root?.focus();
    expect(focused.length).toBe(1);
  });

  test("supports a second tag with a different prefix and throws on an unregistered type", () => {
    const tag = defineChart({ types: [chartPie], prefix: "x" });
    expect(tag).toBe("x-chart");

    const ok = document.createElement("x-chart") as ChartElement;
    ok.setAttribute("type", "pie");
    ok.setAttribute("doughnut", "");
    ok.data = { slices: [{ id: "a", label: "Alpha", value: 30 }, { id: "b", label: "Beta", value: 70 }] };
    document.body.appendChild(ok);
    expect(ok.shadowRoot?.querySelector(".mtrl-chart--pie")).toBeTruthy();
    expect(ok.shadowRoot?.querySelectorAll(".mtrl-chart__mark--slice").length).toBe(2);

    expect(() => { ok.type = "bar"; }).toThrow(/Unknown chart type "bar".*defineChart/);
  });

  test("changing the type attribute rebuilds the inner chart from current data and options", () => {
    defineChart({ types: [chartBar, chartLine], prefix: "switch" });
    const el = document.createElement("switch-chart") as ChartElement;
    el.setAttribute("type", "bar");
    el.setAttribute("title", "Quarterly");
    el.data = {
      categories: ["q1", "q2"],
      series: [{ id: "a", points: [{ category: "q1", value: 5 }, { category: "q2", value: 10 }] }],
    };
    document.body.appendChild(el);
    expect(el.shadowRoot?.querySelector(".mtrl-chart--bar")).toBeTruthy();

    el.data = {
      categories: ["q1", "q2"],
      series: [{ id: "a", points: [{ x: "q1", y: 5 }, { x: "q2", y: 10 }] }],
    };
    el.setAttribute("type", "line");
    expect(el.shadowRoot?.querySelector(".mtrl-chart--line")).toBeTruthy();
    expect(el.shadowRoot?.querySelector(".mtrl-chart__title")?.textContent).toBe("Quarterly");
    expect(el.shadowRoot?.querySelectorAll(".mtrl-chart__mark--line").length).toBe(1);
    const comp = (el as ChartElement & { component: { element: HTMLElement } }).component;
    expect(comp.element).toBe(el.shadowRoot?.querySelector(".mtrl-chart--line"));
  });

  test("host.component.element is the chart root itself, not a wrapper", () => {
    defineChart({ types: [chartBar, chartLine, chartScatter, chartPie, chartRadar, chartSparkline] });
    const el = document.createElement("m-chart") as ChartElement & { component: { element: HTMLElement } };
    el.setAttribute("type", "bar");
    document.body.appendChild(el);
    expect(el.component.element.classList.contains("mtrl-chart")).toBe(true);
    expect(el.component.element.classList.contains("mtrl-chart--bar")).toBe(true);
    expect(el.shadowRoot?.querySelector(".mtrl-chart-host")).toBeNull();
  });

  test("removing an attribute restores the chart type's default for every type and attribute", () => {
    defineChart({ types: [chartBar, chartLine, chartScatter, chartPie, chartRadar, chartSparkline, chartGauge] });
    const cases: Array<{
      type: string;
      attrs: Array<[attr: string, setVal: string, optionKey: string, expectedSet: unknown, expectedDefault: unknown]>;
    }> = [
      {
        type: "bar",
        attrs: [
          ["title", "Revenue", "title", "Revenue", undefined],
          ["summary", "Quarterly", "summary", "Quarterly", undefined],
          ["unit", "M", "unit", "M", undefined],
          ["height", "360", "height", 360, 280],
          ["aria-label", "Custom bar", "ariaLabel", "Custom bar", "Bar chart"],
          ["no-legend", "", "legend", false, true],
          ["no-table", "", "table", false, true],
          ["orientation", "horizontal", "orientation", "horizontal", "vertical"],
          ["stacked", "", "stacked", true, false],
          ["category-axis-label", "Quarter", "categoryAxisLabel", "Quarter", undefined],
          ["value-axis-label", "Sales", "valueAxisLabel", "Sales", undefined],
        ],
      },
      {
        type: "line",
        attrs: [
          ["title", "Trend", "title", "Trend", undefined],
          ["summary", "Monthly", "summary", "Monthly", undefined],
          ["unit", "ms", "unit", "ms", undefined],
          ["height", "340", "height", 340, 280],
          ["aria-label", "Custom line", "ariaLabel", "Custom line", "Line chart"],
          ["no-legend", "", "legend", false, true],
          ["no-table", "", "table", false, true],
          ["area", "", "area", true, false],
          ["x-scale", "linear", "xScale", "linear", undefined],
          ["x-axis-label", "Time", "xAxisLabel", "Time", undefined],
          ["value-axis-label", "Latency", "valueAxisLabel", "Latency", undefined],
        ],
      },
      {
        type: "scatter",
        attrs: [
          ["title", "Correlation", "title", "Correlation", undefined],
          ["summary", "Pairs", "summary", "Pairs", undefined],
          ["unit", "kg", "unit", "kg", undefined],
          ["height", "350", "height", 350, 280],
          ["aria-label", "Custom scatter", "ariaLabel", "Custom scatter", "Scatter chart"],
          ["no-legend", "", "legend", false, true],
          ["no-table", "", "table", false, true],
          ["x-axis-label", "Height", "xAxisLabel", "Height", undefined],
          ["value-axis-label", "Weight", "valueAxisLabel", "Weight", undefined],
        ],
      },
      {
        type: "pie",
        attrs: [
          ["title", "Share", "title", "Share", undefined],
          ["summary", "Split", "summary", "Split", undefined],
          ["unit", "%", "unit", "%", undefined],
          ["height", "310", "height", 310, 280],
          ["aria-label", "Custom pie", "ariaLabel", "Custom pie", "Pie chart"],
          ["no-legend", "", "legend", false, true],
          ["no-table", "", "table", false, true],
          ["doughnut", "", "doughnut", true, false],
          ["inner-radius", "0.7", "innerRadius", 0.7, 0.55],
        ],
      },
      {
        type: "radar",
        attrs: [
          ["title", "Profile", "title", "Profile", undefined],
          ["summary", "Scores", "summary", "Scores", undefined],
          ["unit", "pts", "unit", "pts", undefined],
          ["height", "400", "height", 400, 320],
          ["aria-label", "Custom radar", "ariaLabel", "Custom radar", "Radar chart"],
          ["no-legend", "", "legend", false, true],
          ["no-table", "", "table", false, true],
        ],
      },
      {
        type: "sparkline",
        attrs: [
          ["title", "Pulse", "title", "Pulse", undefined],
          ["summary", "24h", "summary", "24h", undefined],
          ["unit", "ms", "unit", "ms", undefined],
          ["height", "72", "height", 72, 48],
          ["aria-label", "Custom sparkline", "ariaLabel", "Custom sparkline", "Sparkline"],
          ["no-table", "", "table", false, true],
          ["area", "", "area", true, false],
          ["include-zero", "", "includeZero", true, false],
        ],
      },
      {
        type: "gauge",
        attrs: [
          ["title", "Storage", "title", "Storage", undefined],
          ["summary", "Disk", "summary", "Disk", undefined],
          ["unit", "kg", "unit", "kg", undefined],
          ["height", "260", "height", 260, 200],
          ["aria-label", "Custom gauge", "ariaLabel", "Custom gauge", "Gauge"],
          ["min", "10", "min", 10, 0],
          ["max", "200", "max", 200, 100],
          ["thresholds", "60,80", "thresholds", [60, 80], []],
        ],
      },
    ];

    for (const { type, attrs } of cases) {
      const el = document.createElement("m-chart") as ChartElement;
      el.setAttribute("type", type);
      document.body.appendChild(el);
      for (const [attr, setVal, optionKey, expectedSet, expectedDefault] of attrs) {
        el.setAttribute(attr, setVal);
        expect(el.getOptions()[optionKey], `${type} set ${attr}`).toEqual(expectedSet);
        el.removeAttribute(attr);
        expect(el.getOptions()[optionKey], `${type} remove ${attr}`).toEqual(expectedDefault);
      }
      if (type === "gauge") {
        el.setAttribute("value", "42");
        expect(el.getData()).toEqual({ value: 42 });
        el.removeAttribute("value");
        expect(el.getData()).toEqual({ value: null });
      }
      el.remove();
    }
  });
});
