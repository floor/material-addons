// test/elements/pie-chart.test.ts - the <m-pie-chart> element around the factory

import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { registerStyles } from "material/elements";
import { defineChart } from "../../src/elements/chart";
import { chartPie } from "../../src/components/chart";
import type { ChartComponent, PieChartType, PieData as PieChartData, PieDetail as PieChartPointDetail, PieOptions as PieChartOptions } from "../../src/components/chart";
type PieChartComponent = ChartComponent<PieChartType>;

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
  defineChart({ types: [chartPie] });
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

type PieChartHost = HTMLElement & {
  data: PieChartData;
  options: PieChartOptions;
  component: PieChartComponent | null;
};

const data: PieChartData = {
  slices: [
    { id: "north", label: "North", value: 12 },
    { id: "south", label: "South", value: 8 },
  ],
};

const mount = (): PieChartHost => {
  document.body.innerHTML = '<m-chart type="pie"></m-chart>';
  return document.querySelector("m-chart") as PieChartHost;
};

const root = (host: PieChartHost): HTMLElement =>
  host.shadowRoot!.querySelector(".mtrl-chart--pie") as HTMLElement;

describe("<m-pie-chart>", () => {
  test("forwards data, options and the display attributes to one component", async () => {
    const host = mount();
    host.data = data;
    host.options = { title: "Revenue share", unit: "M" };
    await Promise.resolve();
    const chart = root(host);
    expect(chart.querySelector(".mtrl-chart__title")?.textContent).toBe("Revenue share");
    expect(chart.querySelectorAll(".mtrl-chart__mark--slice").length).toBe(2);
    expect(host.options.title).toBe("Revenue share");

    host.setAttribute("doughnut", "");
    await Promise.resolve();
    expect(chart.classList.contains("mtrl-pie-chart--doughnut")).toBe(true);
  });

  test("mirrors pointfocus and pointactivate from the component", async () => {
    const host = mount();
    host.data = data;
    await Promise.resolve();
    const focused: PieChartPointDetail[] = [];
    const activated: PieChartPointDetail[] = [];
    host.addEventListener("pointfocus", (event) => focused.push((event as CustomEvent<PieChartPointDetail>).detail));
    host.addEventListener("pointactivate", (event) => activated.push((event as CustomEvent<PieChartPointDetail>).detail));
    root(host).focus();
    root(host).dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(focused[0]).toEqual(expect.objectContaining({ id: "north", value: 12, share: 0.6 }));
    expect(activated[0]).toEqual(expect.objectContaining({ id: "north", value: 12 }));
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
