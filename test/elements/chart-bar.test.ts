// test/elements/bar-chart.test.ts - the <m-bar-chart> element around the factory

import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { registerStyles } from "material/elements";
import { defineChart } from "../../src/elements/chart";
import { chartBar } from "../../src/components/chart";
import type { BarChartType, BarData as BarChartData, BarDetail as BarChartPointDetail, BarOptions as BarChartOptions, ChartComponent } from "../../src/components/chart";
type BarChartComponent = ChartComponent<BarChartType>;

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
  defineChart({ types: [chartBar] });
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

type BarChartHost = HTMLElement & {
  data: BarChartData;
  options: BarChartOptions;
  component: BarChartComponent | null;
};

const data: BarChartData = {
  categories: ["q1", "q2"],
  series: [{
    id: "north",
    label: "North",
    points: [
      { id: "n1", category: "q1", value: 12 },
      { id: "n2", category: "q2", value: 18 },
    ],
  }],
};

const mount = (): BarChartHost => {
  document.body.innerHTML = '<m-chart type="bar"></m-chart>';
  return document.querySelector("m-chart") as BarChartHost;
};

const root = (host: BarChartHost): HTMLElement =>
  host.shadowRoot!.querySelector(".mtrl-chart--bar") as HTMLElement;

describe("<m-bar-chart>", () => {
  test("forwards data, options and the display attributes to one component", async () => {
    const host = mount();
    host.data = data;
    host.options = { title: "Revenue", unit: "M" };
    await Promise.resolve();
    const chart = root(host);
    expect(chart.querySelector(".mtrl-chart__title")?.textContent).toBe("Revenue");
    expect(chart.querySelectorAll(".mtrl-chart__marks .mtrl-chart__mark").length).toBe(2);
    expect(host.options.title).toBe("Revenue");
    expect(host.options.unit).toBe("M");

    host.setAttribute("stacked", "");
    host.setAttribute("value-axis-label", "Revenue");
    await Promise.resolve();
    expect(chart.classList.contains("mtrl-bar-chart--stacked")).toBe(true);
    const titles = [...chart.querySelectorAll(".mtrl-chart__axis-title")].map((node) => node.textContent);
    expect(titles).toEqual(["Revenue"]);
  });

  test("mirrors pointfocus and pointactivate from the component", async () => {
    const host = mount();
    host.data = data;
    await Promise.resolve();
    const focused: BarChartPointDetail[] = [];
    const activated: BarChartPointDetail[] = [];
    host.addEventListener("pointfocus", (event) => focused.push((event as CustomEvent<BarChartPointDetail>).detail));
    host.addEventListener("pointactivate", (event) => activated.push((event as CustomEvent<BarChartPointDetail>).detail));
    root(host).focus();
    root(host).dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(focused[0]).toEqual(expect.objectContaining({ id: "n1", category: "q1", value: 12 }));
    expect(activated[0]).toEqual(expect.objectContaining({ id: "n1", category: "q1", value: 12 }));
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
