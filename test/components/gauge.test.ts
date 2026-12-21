// test/components/gauge.test.ts - the single-reading gauge on createChart
import { beforeEach, describe, expect, test } from "bun:test";
import { chartGauge, createChart } from "../../src/components/chart";
import { GAUGE_DEFAULTS } from "../../src/components/chart/configs/gauge";
import type { GaugeData, GaugeOptions } from "../../src/components/chart/types";
import { installDom } from "../utils/dom";

installDom();

const data: GaugeData = { value: 42 };

const mount = (config: { data?: GaugeData; options?: GaugeOptions } = {}) => {
  const chart = createChart({ type: chartGauge, data, options: { min: 0, max: 100, unit: "kg", thresholds: [60, 80] }, ...config });
  document.body.appendChild(chart.element);
  return chart;
};

const track = (chart: ReturnType<typeof mount>) =>
  chart.element.querySelector<SVGPathElement>(".mtrl-gauge__track");
const valueArc = (chart: ReturnType<typeof mount>) =>
  chart.element.querySelector<SVGPathElement>(".mtrl-gauge__value");
const text = (chart: ReturnType<typeof mount>, className: string) =>
  chart.element.querySelector(`.${className}`)?.textContent;

beforeEach(() => {
  document.body.replaceChildren();
});

describe("gauge rendering", () => {
  test("draws a track, a value arc, thresholds and the printed reading", () => {
    const chart = mount();
    expect(track(chart)?.getAttribute("d")).toBeTruthy();
    expect(valueArc(chart)?.getAttribute("d")).toBeTruthy();
    expect(chart.element.querySelectorAll(".mtrl-gauge__threshold").length).toBe(2);
    expect(text(chart, "mtrl-gauge__value-text")).toBe("42 kg");
    expect(text(chart, "mtrl-gauge__range-text")).toBe("0 – 100 kg");
    expect(text(chart, "mtrl-gauge__threshold-text")).toBe("Thresholds 60, 80 kg");
    const svg = chart.element.querySelector("svg.mtrl-chart__plot");
    expect(svg?.getAttribute("role")).toBe("img");
    expect(svg?.getAttribute("aria-label")).toContain("42 kg");
    expect(svg?.getAttribute("aria-label")).toContain("range 0 – 100 kg");
    chart.destroy();
  });

  test("handles the end values", () => {
    const min = mount({ data: { value: 0 } });
    expect(valueArc(min)).toBeNull();
    expect(text(min, "mtrl-gauge__value-text")).toBe("0 kg");
    min.destroy();
    const max = mount({ data: { value: 100 } });
    // The annulus arc carries an outer and an inner arc command.
    expect((valueArc(max)?.getAttribute("d") ?? "").match(/A/g)?.length).toBe(2);
    expect(text(max, "mtrl-gauge__value-text")).toBe("100 kg");
    max.destroy();
  });

  test("shows no reading for invalid input", () => {
    const chart = mount({ data: { value: Number.NaN } });
    expect(valueArc(chart)).toBeNull();
    expect(text(chart, "mtrl-gauge__value-text")).toBe("—");
    expect(chart.element.querySelector("svg.mtrl-chart__plot")?.getAttribute("aria-label")).toContain("—");
    chart.destroy();
  });

  test("clamps a reading outside the bounds", () => {
    const chart = mount({ data: { value: 150 } });
    expect(text(chart, "mtrl-gauge__value-text")).toBe("100 kg");
    chart.destroy();
    const low = mount({ data: { value: -20 } });
    expect(text(low, "mtrl-gauge__value-text")).toBe("0 kg");
    expect(valueArc(low)).toBeNull();
    low.destroy();
  });

  test("falls back to 0–100 for a degenerate bounds range", () => {
    const chart = createChart({ type: chartGauge, data, options: { min: 100, max: 50 } });
    document.body.appendChild(chart.element);
    expect(text(chart, "mtrl-gauge__range-text")).toBe("0 – 100");
    chart.destroy();
  });

  test("filters thresholds outside the bounds", () => {
    const chart = mount({ options: { min: 0, max: 100, unit: "kg", thresholds: [-5, 50, 120] } });
    expect(chart.element.querySelectorAll(".mtrl-gauge__threshold").length).toBe(1);
    expect(text(chart, "mtrl-gauge__threshold-text")).toBe("Thresholds 50 kg");
    chart.destroy();
  });
});

describe("gauge options contract", () => {
  test("formatValue reaches the value, range and thresholds", () => {
    const chart = mount({ options: { min: 0, max: 100, unit: "kg", thresholds: [60, 80], formatValue: (value) => `$${value}` } });
    expect(text(chart, "mtrl-gauge__value-text")).toBe("$42");
    expect(text(chart, "mtrl-gauge__range-text")).toBe("$0 – $100");
    expect(text(chart, "mtrl-gauge__threshold-text")).toBe("Thresholds $60, $80");
    chart.destroy();
  });

  test("fluent methods return the same public API", () => {
    const chart = mount();
    expect(chart.setOptions({ max: 200 })).toBe(chart);
    expect(chart.setData({ value: 20 })).toBe(chart);
    expect(chart.update({ data: { value: 30 } })).toBe(chart);
    expect(chart.getData()).toEqual({ value: 30 });
    chart.destroy();
  });

  test("patches options without dropping the others", () => {
    const chart = mount({ options: { min: 0, max: 100, unit: "kg", title: "Storage" } });
    chart.setOptions({ max: 200 });
    expect(chart.getOptions().max).toBe(200);
    expect(chart.getOptions().unit).toBe("kg");
    expect(chart.element.querySelector(".mtrl-chart__title")?.textContent).toBe("Storage");
    chart.destroy();
  });

  test("destroy is idempotent and empties the root", () => {
    const chart = mount();
    chart.destroy();
    expect(chart.element.children.length).toBe(0);
    expect(() => chart.destroy()).not.toThrow();
  });

  test("numeric angle literals match 0.75 pi and 2.25 pi exactly", () => {
    expect(GAUGE_DEFAULTS.START_ANGLE).toBe(Math.PI * 0.75);
    expect(GAUGE_DEFAULTS.END_ANGLE).toBe(Math.PI * 2.25);
  });
});
