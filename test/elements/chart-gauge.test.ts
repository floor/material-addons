// test/elements/gauge.test.ts - the <m-gauge> element around the factory

import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { registerStyles } from "material/elements";
import { defineChart } from "../../src/elements/chart";
import { chartGauge } from "../../src/components/chart";
import type { ChartComponent, GaugeChartType, GaugeData, GaugeOptions } from "../../src/components/chart";
type GaugeComponent = ChartComponent<GaugeChartType>;

let dom: JSDOM;
const originalGlobals = new Map<string, PropertyDescriptor | undefined>();

beforeAll(() => {
  dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/", pretendToBeVisual: true });
  const globals = {
    window: dom.window,
    document: dom.window.document,
    Element: dom.window.Element,
    HTMLElement: dom.window.HTMLElement,
    Node: dom.window.Node,
    Event: dom.window.Event,
    CustomEvent: dom.window.CustomEvent,
    KeyboardEvent: dom.window.KeyboardEvent,
    MouseEvent: dom.window.MouseEvent,
    MutationObserver: dom.window.MutationObserver,
    ShadowRoot: dom.window.ShadowRoot,
    customElements: (dom.window as unknown as { customElements: CustomElementRegistry }).customElements,
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
    requestAnimationFrame: dom.window.requestAnimationFrame.bind(dom.window),
    cancelAnimationFrame: dom.window.cancelAnimationFrame.bind(dom.window),
  };
  for (const [name, value] of Object.entries(globals)) {
    originalGlobals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { value, writable: true, configurable: true });
  }
  registerStyles({ ripple: "", chart: "" });
  defineChart({ types: [chartGauge] });
});

afterAll(() => {
  dom.window.close();
  for (const [name, descriptor] of originalGlobals) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
});

beforeEach(() => {
  document.body.replaceChildren();
});

type GaugeHost = HTMLElement & {
  data: GaugeData;
  options: GaugeOptions;
  component: GaugeComponent | null;
};

const mount = (): GaugeHost => {
  document.body.innerHTML = '<m-chart type="gauge"></m-chart>';
  return document.querySelector("m-chart") as GaugeHost;
};

const root = (host: GaugeHost): HTMLElement =>
  host.shadowRoot!.querySelector(".mtrl-chart--gauge") as HTMLElement;

describe("<m-gauge>", () => {
  test("forwards data, options and the display attributes to one component", async () => {
    const host = mount();
    host.data = { value: 42 };
    host.options = { min: 0, max: 100, unit: "kg", thresholds: [60, 80] };
    await Promise.resolve();
    const chart = root(host);
    expect(chart.querySelector(".mtrl-gauge__value-text")?.textContent).toBe("42 kg");
    expect(chart.querySelector(".mtrl-gauge__range-text")?.textContent).toBe("0 – 100 kg");
    expect(host.options.max).toBe(100);

    host.setAttribute("value", "75");
    host.setAttribute("max", "150");
    host.setAttribute("thresholds", "90,120");
    await Promise.resolve();
    expect(chart.querySelector(".mtrl-gauge__value-text")?.textContent).toBe("75 kg");
    expect(chart.querySelector(".mtrl-gauge__range-text")?.textContent).toBe("0 – 150 kg");
    expect(chart.querySelector(".mtrl-gauge__threshold-text")?.textContent).toBe("Thresholds 90, 120 kg");
  });

  test("emits no events on programmatic updates", async () => {
    const host = mount();
    host.data = { value: 10 };
    await Promise.resolve();
    const events: string[] = [];
    for (const name of ["pointfocus", "pointactivate", "change", "input"]) {
      host.addEventListener(name, () => events.push(name));
    }
    host.setAttribute("value", "20");
    host.options = { min: 0, max: 100, unit: "kg" };
    await Promise.resolve();
    expect(events).toEqual([]);
  });

  test("exposes the factory methods and the spec the element was built from", async () => {
    const host = mount();
    await Promise.resolve();
    expect(typeof host.component?.update).toBe("function");
    expect(typeof host.component?.setData).toBe("function");
    expect(typeof host.component?.setOptions).toBe("function");
    expect(host.component?.setOptions({ max: 200 }).getOptions().max).toBe(200);
  });
});
