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

  test("removing any observed attribute equals a chart that never had it, across every type", () => {
    const types = [chartBar, chartLine, chartScatter, chartPie, chartRadar, chartSparkline, chartGauge];
    defineChart({ types });
    const Ctor = customElements.get("m-chart") as (CustomElementConstructor & { observedAttributes?: string[] }) | undefined;
    const observed = (Ctor?.observedAttributes ?? []).filter((a) => a !== "type" && a !== "value");
    expect(observed.length).toBeGreaterThan(10);

    const sampleValue: Record<string, string> = {
      title: "Custom title",
      summary: "Custom summary",
      unit: "kg",
      height: "360",
      "aria-label": "Custom label",
      "no-legend": "",
      "no-table": "",
      orientation: "horizontal",
      stacked: "",
      "category-axis-label": "Quarter",
      "value-axis-label": "Value",
      "x-axis-label": "X",
      "min-tick-spacing": "64",
      "include-zero": "",
      area: "",
      "x-scale": "linear",
      doughnut: "",
      "inner-radius": "0.7",
      min: "10",
      max: "200",
      thresholds: "60,80",
    };

    for (const chartType of types) {
      const baseline = document.createElement("m-chart") as ChartElement;
      baseline.setAttribute("type", chartType.name);
      const target = document.createElement("m-chart") as ChartElement;
      target.setAttribute("type", chartType.name);
      document.body.append(baseline, target);

      const expected = baseline.getOptions();
      for (const attr of observed) {
        const val = Object.hasOwn(sampleValue, attr) ? sampleValue[attr] : "custom";
        target.setAttribute(attr, val);
        target.removeAttribute(attr);
        expect(target.getOptions(), `${chartType.name} after removing "${attr}"`).toEqual(expected);
      }
      if (chartType.name === "gauge") {
        target.setAttribute("value", "42");
        expect(target.getData()).toEqual({ value: 42 });
        target.removeAttribute("value");
        expect(target.getData()).toEqual(baseline.getData());
      }
      baseline.remove();
      target.remove();
    }
  });
});
