// test/elements/radar-chart.test.ts - the <m-radar-chart> element around the factory

import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { registerStyles } from "material/elements";
import { defineChart } from "../../src/elements/chart";
import { chartRadar } from "../../src/components/chart";
import type { ChartComponent, RadarChartType, RadarData, RadarDetail as RadarPointDetail, RadarOptions as RadarChartOptions } from "../../src/components/chart";
type RadarChartComponent = ChartComponent<RadarChartType>;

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
  defineChart({ types: [chartRadar] });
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

type RadarHost = HTMLElement & {
  data: RadarData;
  options: RadarChartOptions;
  component: RadarChartComponent | null;
};

const data: RadarData = {
  dimensions: ["speed", "range", "comfort"],
  series: [{
    id: "north",
    label: "North",
    values: { speed: 4, range: 3, comfort: 5 },
  }],
};

const mount = (): RadarHost => {
  document.body.innerHTML = '<m-chart type="radar"></m-chart>';
  return document.querySelector("m-chart") as RadarHost;
};

const root = (host: RadarHost): HTMLElement =>
  host.shadowRoot!.querySelector(".mtrl-chart--radar") as HTMLElement;

describe("<m-radar-chart>", () => {
  test("forwards data, options and the display attributes to one component", async () => {
    const host = mount();
    host.data = data;
    host.options = { unit: "points", title: "Comparison" };
    await Promise.resolve();
    const chart = root(host);
    expect(chart.querySelector(".mtrl-chart__title")?.textContent).toBe("Comparison");
    expect(chart.querySelectorAll(".mtrl-chart__mark--radar").length).toBe(1);
    expect(host.options.unit).toBe("points");

    host.setAttribute("title", "Service comparison");
    await Promise.resolve();
    expect(chart.querySelector(".mtrl-chart__title")?.textContent).toBe("Service comparison");
  });

  test("mirrors pointfocus and pointactivate from the component", async () => {
    const host = mount();
    host.data = data;
    await Promise.resolve();
    const focused: RadarPointDetail[] = [];
    const activated: RadarPointDetail[] = [];
    host.addEventListener("pointfocus", (event) => focused.push((event as CustomEvent<RadarPointDetail>).detail));
    host.addEventListener("pointactivate", (event) => activated.push((event as CustomEvent<RadarPointDetail>).detail));
    root(host).focus();
    root(host).dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(focused[0]).toEqual(expect.objectContaining({ id: "speed:north", dimension: "speed", value: 4 }));
    expect(activated[0]).toEqual(expect.objectContaining({ id: "speed:north", dimension: "speed" }));
  });

  test("exposes the factory methods and the spec the element was built from", async () => {
    const host = mount();
    await Promise.resolve();
    expect(typeof host.component?.update).toBe("function");
    expect(typeof host.component?.setData).toBe("function");
    expect(typeof host.component?.setOptions).toBe("function");
    expect(host.component?.setOptions({ legend: false }).getOptions().legend).toBe(false);
  });
});
