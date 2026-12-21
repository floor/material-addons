// test/elements/sparkline.test.ts - the <m-sparkline> element around the factory

import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { registerStyles } from "material/elements";
import { defineChart } from "../../src/elements/chart";
import { chartSparkline } from "../../src/components/chart";
import type { ChartComponent, SparklineChartType, SparklineData, SparklineDetail as SparklinePointDetail, SparklineOptions } from "../../src/components/chart";
type SparklineComponent = ChartComponent<SparklineChartType>;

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
  defineChart({ types: [chartSparkline] });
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

type SparklineHost = HTMLElement & {
  data: SparklineData;
  options: SparklineOptions;
  component: SparklineComponent | null;
};

const data: SparklineData = {
  points: [
    { id: "a", value: 4 },
    { id: "b", value: 9 },
  ],
};

const mount = (): SparklineHost => {
  document.body.innerHTML = '<m-chart type="sparkline"></m-chart>';
  return document.querySelector("m-chart") as SparklineHost;
};

const root = (host: SparklineHost): HTMLElement =>
  host.shadowRoot!.querySelector(".mtrl-chart--sparkline") as HTMLElement;

describe("<m-sparkline>", () => {
  test("forwards data, options and the display attributes to one component", async () => {
    const host = mount();
    host.data = data;
    host.options = { unit: "M", height: 64 };
    await Promise.resolve();
    const chart = root(host);
    expect(chart.querySelectorAll(".mtrl-chart__dot").length).toBe(2);
    expect(chart.querySelector("tbody tr td")?.textContent).toBe("4 M");
    expect(host.options.unit).toBe("M");

    host.setAttribute("area", "");
    host.setAttribute("aria-label", "Revenue trend");
    await Promise.resolve();
    expect(chart.querySelectorAll(".mtrl-chart__mark--area").length).toBe(1);
    expect(host.getAttribute("aria-label")).toBe("Revenue trend");
  });

  test("mirrors pointfocus and pointactivate from the component", async () => {
    const host = mount();
    host.data = data;
    await Promise.resolve();
    const focused: SparklinePointDetail[] = [];
    const activated: SparklinePointDetail[] = [];
    host.addEventListener("pointfocus", (event) => focused.push((event as CustomEvent<SparklinePointDetail>).detail));
    host.addEventListener("pointactivate", (event) => activated.push((event as CustomEvent<SparklinePointDetail>).detail));
    root(host).focus();
    root(host).dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(focused[0]).toEqual(expect.objectContaining({ id: "a", value: 4 }));
    expect(activated[0]).toEqual(expect.objectContaining({ id: "a", value: 4 }));
  });

  test("exposes the factory methods and the spec the element was built from", async () => {
    const host = mount();
    await Promise.resolve();
    expect(typeof host.component?.update).toBe("function");
    expect(typeof host.component?.setData).toBe("function");
    expect(typeof host.component?.setOptions).toBe("function");
    expect(host.component?.setOptions({ table: false }).getOptions().table).toBe(false);
  });
});
