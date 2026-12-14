// test/elements/timeline.test.ts - the <m-timeline> element around the factory

import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { registerStyles } from "material/elements";
import { defineTimeline } from "../../src/elements/timeline";
import type { TimelineComponent, TimelineData, TimelineOptions } from "../../src/components/timeline/types";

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
  registerStyles({ ripple: "", timeline: "" });
  defineTimeline();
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

type TimelineHost = HTMLElement & {
  data: TimelineData;
  options: TimelineOptions;
  component: TimelineComponent | null;
};

const data: TimelineData = {
  events: [
    { id: "created", date: "2026-03-02T09:30:00Z", content: "Order created" },
    { id: "shipped", date: "2026-03-03T08:05:00Z", content: "Order shipped" },
  ],
};

const mount = (): TimelineHost => {
  document.body.innerHTML = "<m-timeline></m-timeline>";
  return document.querySelector("m-timeline") as TimelineHost;
};

const root = (host: TimelineHost): HTMLElement =>
  host.shadowRoot!.querySelector(".mtrl-timeline") as HTMLElement;

describe("<m-timeline>", () => {
  test("forwards data, options and the display attributes to one component", async () => {
    const host = mount();
    host.data = data;
    host.options = { title: "Order history", locale: "en-US" };
    await Promise.resolve();
    const chart = root(host);
    expect(chart.querySelector(".mtrl-timeline__title")?.textContent).toBe("Order history");
    expect(chart.querySelectorAll(".mtrl-timeline__item").length).toBe(2);
    expect(host.options.locale).toBe("en-US");

    host.setAttribute("order", "descending");
    host.setAttribute("title", "History");
    await Promise.resolve();
    expect([...chart.querySelectorAll(".mtrl-timeline__item")].map((item) => item.getAttribute("data-event")))
      .toEqual(["shipped", "created"]);
    expect(chart.querySelector(".mtrl-timeline__title")?.textContent).toBe("History");
  });

  test("emits no events on programmatic updates", async () => {
    const host = mount();
    host.data = data;
    await Promise.resolve();
    const events: string[] = [];
    for (const name of ["change", "input", "select", "pointfocus"]) {
      host.addEventListener(name, () => events.push(name));
    }
    host.setAttribute("order", "ascending");
    host.options = { title: "Updated" };
    await Promise.resolve();
    expect(events).toEqual([]);
  });

  test("exposes the factory methods and the spec the element was built from", async () => {
    const host = mount();
    await Promise.resolve();
    expect(typeof host.component?.update).toBe("function");
    expect(typeof host.component?.setData).toBe("function");
    expect(typeof host.component?.setOptions).toBe("function");
    expect(host.component?.setOptions({ order: "descending" }).getOptions().order).toBe("descending");
  });
});
