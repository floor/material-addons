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
      types: [chartBar, chartLine, chartScatter, chartPie, chartRadar, chartGauge, chartSparkline],
    });
    expect(tag).toBe("m-chart");

    // Calling again with the exact same type set is idempotent.
    expect(defineChart({
      types: [chartSparkline, chartGauge, chartRadar, chartPie, chartScatter, chartLine, chartBar],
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
    const tag = defineChart({ types: [chartGauge], prefix: "x" });
    expect(tag).toBe("x-chart");

    const ok = document.createElement("x-chart") as ChartElement;
    ok.setAttribute("type", "gauge");
    ok.setAttribute("min", "0");
    ok.setAttribute("max", "100");
    ok.setAttribute("thresholds", "50, 80");
    ok.data = { value: 65 };
    document.body.appendChild(ok);
    expect(ok.shadowRoot?.querySelector(".mtrl-chart--gauge")).toBeTruthy();
    expect(ok.shadowRoot?.querySelectorAll(".mtrl-gauge__threshold").length).toBe(2);

    const bad = document.createElement("x-chart") as ChartElement;
    bad.setAttribute("type", "bar");
    expect(() => document.body.appendChild(bad)).toThrow(/Unknown chart type "bar".*defineChart/);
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
  });
});
