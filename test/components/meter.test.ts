// test/components/meter.test.ts - a static measured reading on the native meter
import { beforeEach, describe, expect, test } from "bun:test";
import { createMeter } from "../../src/components/meter";
import type { MeterConfig, MeterData } from "../../src/components/meter/types";
import { installDom } from "../utils/dom";

installDom();

const data: MeterData = { value: 42 };

const mount = (config: MeterConfig = {}) => {
  const meter = createMeter({
    data,
    options: { min: 0, max: 100, low: 20, high: 80, optimum: 90, unit: "kg", title: "Storage" },
    ...config,
  });
  document.body.appendChild(meter.element);
  return meter;
};

const control = (meter: ReturnType<typeof mount>) =>
  meter.element.querySelector<HTMLMeterElement>("meter") as HTMLMeterElement;

beforeEach(() => {
  document.body.replaceChildren();
});

describe("meter rendering", () => {
  test("renders a native meter with its range, reading and bands", () => {
    const meter = mount();
    const node = control(meter);
    expect(node.tagName).toBe("METER");
    expect(node.getAttribute("min")).toBe("0");
    expect(node.getAttribute("max")).toBe("100");
    expect(node.getAttribute("value")).toBe("42");
    expect(node.getAttribute("low")).toBe("20");
    expect(node.getAttribute("high")).toBe("80");
    expect(node.getAttribute("optimum")).toBe("90");
    expect(node.getAttribute("aria-label")).toBe("Meter");
    expect(meter.element.querySelector(".mtrl-meter__title")?.textContent).toBe("Storage");
    expect(meter.element.querySelector(".mtrl-meter__readout")?.textContent).toBe("42 kg of 0–100 kg");
    expect(meter.element.querySelector(".mtrl-meter__bands")?.textContent).toBe("Bands: low 20 kg, high 80 kg, optimal 90 kg");
    expect(node.getAttribute("aria-valuetext")).toBe("42 kg of 0–100 kg");
    meter.destroy();
  });

  test("falls back to 0–100 for a degenerate or reversed range", () => {
    const meter = mount({ options: { min: 100, max: 50, unit: "kg" } });
    expect(control(meter).getAttribute("min")).toBe("0");
    expect(control(meter).getAttribute("max")).toBe("100");
    expect(meter.element.querySelector(".mtrl-meter__readout")?.textContent).toBe("42 kg of 0–100 kg");
    meter.destroy();
  });

  test("clamps an out-of-range reading and thresholds into the range", () => {
    const high = mount({ data: { value: 150 } });
    expect(control(high).getAttribute("value")).toBe("100");
    expect(high.element.querySelector(".mtrl-meter__readout")?.textContent).toBe("100 kg of 0–100 kg");
    high.destroy();

    const low = mount({ data: { value: -20 } });
    expect(control(low).getAttribute("value")).toBe("0");
    low.destroy();

    const bands = mount({ options: { min: 0, max: 100, low: 120, high: -5, optimum: 200 } });
    expect(control(bands).getAttribute("low")).toBe("0");
    expect(control(bands).getAttribute("high")).toBe("100");
    expect(control(bands).getAttribute("optimum")).toBe("100");
    bands.destroy();
  });

  test("swaps a reversed low/high pair", () => {
    const meter = mount({ options: { min: 0, max: 100, low: 80, high: 20 } });
    expect(control(meter).getAttribute("low")).toBe("20");
    expect(control(meter).getAttribute("high")).toBe("80");
    meter.destroy();
  });

  test("shows no reading for invalid input", () => {
    const meter = mount({ data: { value: Number.NaN } });
    expect(control(meter).hasAttribute("value")).toBe(false);
    expect(meter.element.querySelector(".mtrl-meter__readout")?.textContent).toBe("No reading of 0–100 kg");
    meter.destroy();
  });

  test("formatValue reaches the reading, range and bands", () => {
    const meter = mount({ options: { min: 0, max: 100, low: 20, high: 80, optimum: 90, formatValue: (value) => `$${value}` } });
    expect(meter.element.querySelector(".mtrl-meter__readout")?.textContent).toBe("$42 of $0–$100");
    expect(meter.element.querySelector(".mtrl-meter__bands")?.textContent).toBe("Bands: low $20, high $80, optimal $90");
    meter.destroy();
  });
});

describe("meter lifecycle", () => {
  test("updates the reading and patches options", () => {
    const meter = mount();
    meter.setData({ value: 55 });
    expect(control(meter).getAttribute("value")).toBe("55");
    expect(meter.element.querySelector(".mtrl-meter__readout")?.textContent).toBe("55 kg of 0–100 kg");
    meter.setOptions({ unit: "MB" });
    expect(meter.element.querySelector(".mtrl-meter__readout")?.textContent).toBe("55 MB of 0–100 MB");
    meter.destroy();
  });

  test("fluent methods return the same public API", () => {
    const meter = mount();
    expect(meter.setOptions({ max: 200 })).toBe(meter);
    expect(meter.setData({ value: 20 })).toBe(meter);
    expect(meter.update({ data: { value: 30 } })).toBe(meter);
    expect(meter.getData()).toEqual({ value: 30 });
    meter.destroy();
  });

  test("destroy is idempotent and empties the root", () => {
    const meter = mount();
    meter.destroy();
    expect(meter.element.children.length).toBe(0);
    expect(() => meter.destroy()).not.toThrow();
  });
});
