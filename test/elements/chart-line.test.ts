// test/elements/line-chart.test.ts - the <m-line-chart> element around the factory

import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { registerStyles } from "material/elements";
import { defineChart } from "../../src/elements/chart";
import { chartLine } from "../../src/components/chart";
import type { ChartComponent, LineChartType, LineData as LineChartData, LineDetail as LineChartPointDetail, LineOptions as LineChartOptions } from "../../src/components/chart";
type LineChartComponent = ChartComponent<LineChartType>;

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
  defineChart({ types: [chartLine] });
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

type LineChartHost = HTMLElement & {
  data: LineChartData;
  options: LineChartOptions;
  component: LineChartComponent | null;
};

const data: LineChartData = {
  categories: ["q1", "q2"],
  series: [{
    id: "north",
    label: "North",
    points: [
      { id: "n1", x: "q1", y: 12 },
      { id: "n2", x: "q2", y: 18 },
    ],
  }],
};

const mount = (): LineChartHost => {
  document.body.innerHTML = '<m-chart type="line"></m-chart>';
  return document.querySelector("m-chart") as LineChartHost;
};

const root = (host: LineChartHost): HTMLElement =>
  host.shadowRoot!.querySelector(".mtrl-chart--line") as HTMLElement;

describe("<m-line-chart>", () => {
  test("forwards data, options and the display attributes to one component", async () => {
    const host = mount();
    host.data = data;
    host.options = { title: "Revenue", unit: "M" };
    await Promise.resolve();
    const chart = root(host);
    expect(chart.querySelector(".mtrl-chart__title")?.textContent).toBe("Revenue");
    expect(chart.querySelectorAll(".mtrl-chart__mark--line").length).toBe(1);
    expect(host.options.title).toBe("Revenue");

    host.setAttribute("area", "");
    host.setAttribute("value-axis-label", "Revenue");
    await Promise.resolve();
    expect(chart.classList.contains("mtrl-line-chart--area")).toBe(true);
    const titles = [...chart.querySelectorAll(".mtrl-chart__axis-title")].map((node) => node.textContent);
    expect(titles).toEqual(["Revenue"]);
  });

  test("mirrors pointfocus and pointactivate from the component", async () => {
    const host = mount();
    host.data = data;
    await Promise.resolve();
    const focused: LineChartPointDetail[] = [];
    const activated: LineChartPointDetail[] = [];
    host.addEventListener("pointfocus", (event) => focused.push((event as CustomEvent<LineChartPointDetail>).detail));
    host.addEventListener("pointactivate", (event) => activated.push((event as CustomEvent<LineChartPointDetail>).detail));
    root(host).focus();
    root(host).dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(focused[0]).toEqual(expect.objectContaining({ id: "n1", x: "q1", value: 12 }));
    expect(activated[0]).toEqual(expect.objectContaining({ id: "n1", x: "q1", value: 12 }));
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
