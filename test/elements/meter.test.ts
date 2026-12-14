// test/elements/meter.test.ts - the <m-meter> element around the factory

import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { registerStyles } from "material/elements";
import { defineMeter } from "../../src/elements/meter";
import type { MeterComponent, MeterData, MeterOptions } from "../../src/components/meter/types";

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
  registerStyles({ ripple: "", meter: "" });
  defineMeter();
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

type MeterHost = HTMLElement & {
  data: MeterData;
  options: MeterOptions;
  component: MeterComponent | null;
};

const mount = (): MeterHost => {
  document.body.innerHTML = "<m-meter></m-meter>";
  return document.querySelector("m-meter") as MeterHost;
};

const root = (host: MeterHost): HTMLElement =>
  host.shadowRoot!.querySelector(".mtrl-meter") as HTMLElement;

describe("<m-meter>", () => {
  test("forwards data, options and the display attributes to one native meter", async () => {
    const host = mount();
    host.data = { value: 42 };
    host.options = { min: 0, max: 100, unit: "kg", low: 20, high: 80, optimum: 90 };
    await Promise.resolve();
    const chart = root(host);
    const control = chart.querySelector<HTMLMeterElement>("meter");
    expect(control?.tagName).toBe("METER");
    expect(control?.getAttribute("value")).toBe("42");
    expect(chart.querySelector(".mtrl-meter__readout")?.textContent).toBe("42 kg of 0–100 kg");

    host.setAttribute("value", "75");
    host.setAttribute("max", "150");
    await Promise.resolve();
    expect(control?.getAttribute("value")).toBe("75");
    expect(control?.getAttribute("max")).toBe("150");
    expect(chart.querySelector(".mtrl-meter__readout")?.textContent).toBe("75 kg of 0–150 kg");
  });

  test("passes low, high and optimum through as native bands", async () => {
    const host = mount();
    host.options = { min: 0, max: 100, low: 20, high: 80, optimum: 90 };
    host.data = { value: 50 };
    await Promise.resolve();
    const control = root(host).querySelector<HTMLMeterElement>("meter");
    expect(control?.low).toBe(20);
    expect(control?.high).toBe(80);
    expect(control?.optimum).toBe(90);
  });

  test("emits no events on programmatic updates", async () => {
    const host = mount();
    host.data = { value: 10 };
    await Promise.resolve();
    const events: string[] = [];
    for (const name of ["change", "input", "pointfocus", "pointactivate"]) {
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
