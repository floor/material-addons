// test/elements/scatter-chart.test.ts - the <m-scatter-chart> element around the factory

import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { registerStyles } from "material/elements";
import { defineChart } from "../../src/elements/chart";
import { chartScatter } from "../../src/components/chart";
import type { ChartComponent, ScatterChartType, ScatterData, ScatterDetail as ScatterPointDetail, ScatterOptions as ScatterChartOptions } from "../../src/components/chart";
type ScatterChartComponent = ChartComponent<ScatterChartType>;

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
  defineChart({ types: [chartScatter] });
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

type ScatterHost = HTMLElement & {
  data: ScatterData;
  options: ScatterChartOptions;
  component: ScatterChartComponent | null;
};

const data: ScatterData = {
  series: [{
    id: "north",
    label: "North",
    points: [
      { id: "n1", x: 1, y: 4 },
      { id: "n2", x: 2, y: 9 },
    ],
  }],
};

const mount = (): ScatterHost => {
  document.body.innerHTML = '<m-chart type="scatter"></m-chart>';
  return document.querySelector("m-chart") as ScatterHost;
};

const root = (host: ScatterHost): HTMLElement =>
  host.shadowRoot!.querySelector(".mtrl-chart--scatter") as HTMLElement;

describe("<m-scatter-chart>", () => {
  test("forwards data, options and the display attributes to one component", async () => {
    const host = mount();
    host.data = data;
    host.options = { unit: "M", title: "Revenue" };
    await Promise.resolve();
    const chart = root(host);
    expect(chart.querySelector(".mtrl-chart__title")?.textContent).toBe("Revenue");
    expect(chart.querySelectorAll(".mtrl-scatter-chart__point").length).toBe(2);
    expect(host.options.unit).toBe("M");

    host.setAttribute("x-axis-label", "Distance");
    host.setAttribute("value-axis-label", "Revenue");
    await Promise.resolve();
    const titles = [...chart.querySelectorAll(".mtrl-chart__axis-title")].map((node) => node.textContent).sort();
    expect(titles).toEqual(["Distance", "Revenue"]);
  });

  test("mirrors pointfocus and pointactivate from the component", async () => {
    const host = mount();
    host.data = data;
    await Promise.resolve();
    const focused: ScatterPointDetail[] = [];
    const activated: ScatterPointDetail[] = [];
    host.addEventListener("pointfocus", (event) => focused.push((event as CustomEvent<ScatterPointDetail>).detail));
    host.addEventListener("pointactivate", (event) => activated.push((event as CustomEvent<ScatterPointDetail>).detail));
    root(host).focus();
    root(host).dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(focused[0]).toEqual(expect.objectContaining({ id: "n1", x: 1, y: 4, value: 4 }));
    expect(activated[0]).toEqual(expect.objectContaining({ id: "n1", x: 1, y: 4 }));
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
