// test/elements/time-text.test.ts - the <m-time-text> element around the factory

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { registerStyles } from "material/elements";
import { defineTimeText } from "../../src/elements/time-text";
import type { TimeTextComponent, TimeTextOptions } from "../../src/components/time-text/types";
import { installFakeTimers, type FakeTimers } from "../utils/fake-timers";

let dom: JSDOM;
const originalGlobals = new Map<string, PropertyDescriptor | undefined>();
let timers: FakeTimers;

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
    FocusEvent: dom.window.FocusEvent,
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
  registerStyles({ ripple: "", "time-text": "" });
  defineTimeText();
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
  timers = installFakeTimers("2026-12-14T10:21:30.000Z");
});

afterEach(() => {
  timers?.uninstall();
});

type TimeTextHost = HTMLElement & {
  options: TimeTextOptions;
  component: TimeTextComponent | null;
  getOptions: () => TimeTextOptions;
  setOptions: (options: TimeTextOptions) => TimeTextComponent;
};

const mount = async (attributes: Record<string, string> = {
  locale: "en-GB",
  "time-zone": "UTC",
  "hour-cycle": "h23",
}): Promise<TimeTextHost> => {
  document.body.innerHTML = "<m-time-text></m-time-text>";
  const host = document.querySelector("m-time-text") as TimeTextHost;
  for (const [name, value] of Object.entries(attributes)) host.setAttribute(name, value);
  await Promise.resolve();
  return host;
};

const time = (host: TimeTextHost): HTMLTimeElement | null =>
  host.shadowRoot?.querySelector("time") ?? null;

const settle = async (): Promise<void> => {
  await Promise.resolve();
  await Promise.resolve();
};

describe("<m-time-text>", () => {
  test("renders a semantic time in its shadow root from the display attributes", async () => {
    const host = await mount();
    const node = time(host);
    expect(node).not.toBeNull();
    expect(node?.tagName).toBe("TIME");
    expect(node?.className).toBe("mtrl-time-text");
    expect(node?.textContent).toBe("10:21");
    expect(node?.getAttribute("datetime")).toBe("2026-12-14T10:21:30.000Z");
    expect(timers.pending()).toBe(1);

    host.setAttribute("locale", "en-US");
    host.setAttribute("time-zone", "Asia/Tokyo");
    host.setAttribute("hour-cycle", "h12");
    await Promise.resolve();
    expect(host.getOptions()).toEqual({ locale: "en-US", timeZone: "Asia/Tokyo", hourCycle: "h12" });
    expect(node?.textContent).toBe(new Intl.DateTimeFormat("en-US", {
      hour: "numeric", minute: "2-digit", timeZone: "Asia/Tokyo", hourCycle: "h12",
    }).format(new Date()));
    expect(node?.textContent).toContain("7:21");

    host.removeAttribute("locale");
    host.removeAttribute("time-zone");
    host.removeAttribute("hour-cycle");
    await Promise.resolve();
    expect(host.getOptions()).toEqual({ locale: undefined, timeZone: undefined, hourCycle: undefined });
    expect(node?.textContent).toBe(new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date()));
    host.remove();
    await settle();
  });

  test("forwards options, snapshots and the methods without events", async () => {
    const host = await mount({});
    const events: string[] = [];
    for (const name of ["change", "input", "update", "tick"]) {
      host.addEventListener(name, () => events.push(name));
    }
    host.options = { locale: "en-US", timeZone: "UTC", hourCycle: "h23" };
    await Promise.resolve();
    expect(time(host)?.textContent).toBe("10:21");
    expect(host.getOptions()).toEqual({ locale: "en-US", timeZone: "UTC", hourCycle: "h23" });
    const snapshot = host.getOptions();
    snapshot.locale = "Mutated";
    expect(host.getOptions().locale).toBe("en-US");
    host.setOptions({ hourCycle: "h12" });
    expect(host.getOptions().hourCycle).toBe("h12");
    host.component?.update({ options: { timeZone: "Asia/Tokyo" } });
    expect(host.getOptions().timeZone).toBe("Asia/Tokyo");
    timers.advance(60_000);
    expect(time(host)?.textContent).toBe(new Intl.DateTimeFormat("en-US", {
      hour: "numeric", minute: "2-digit", timeZone: "Asia/Tokyo", hourCycle: "h12",
    }).format(new Date("2026-12-14T10:22:00.000Z")));
    expect(events).toEqual([]);
    expect(time(host)?.hasAttribute("aria-live")).toBe(false);
    expect(time(host)?.hasAttribute("role")).toBe(false);
    host.remove();
    await settle();
  });

  test("cleans the timer and listener on disconnect and rebuilds on reconnect", async () => {
    const host = await mount();
    expect(time(host)?.textContent).toBe("10:21");
    expect(timers.pending()).toBe(1);
    host.remove();
    await settle();
    expect(timers.pending()).toBe(0);
    expect(host.shadowRoot?.querySelector("time")).toBeNull();
    timers.advance(60_000);
    expect(host.shadowRoot?.querySelector("time")).toBeNull();
    expect(timers.pending()).toBe(0);

    document.body.append(host);
    await Promise.resolve();
    const rebuilt = time(host);
    expect(rebuilt).not.toBeNull();
    // The clock is at 10:22:30 now; the rebuilt instance reads it at once.
    expect(rebuilt?.textContent).toBe("10:22");
    expect(rebuilt?.getAttribute("datetime")).toBe("2026-12-14T10:22:30.000Z");
    expect(timers.pending()).toBe(1);
    timers.advance(30_000);
    expect(time(host)?.textContent).toBe("10:23");
    expect(time(host)?.getAttribute("datetime")).toBe("2026-12-14T10:23:00.000Z");
    host.remove();
    await settle();
    expect(timers.pending()).toBe(0);
    expect(host.shadowRoot?.querySelector("time")).toBeNull();
  });

  test("a disconnected element does not resume scheduling on visibility changes", async () => {
    const host = await mount();
    host.remove();
    await settle();
    expect(timers.pending()).toBe(0);
    const setHidden = (hidden: boolean) => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (hidden ? "hidden" : "visible") });
      document.dispatchEvent(new Event("visibilitychange"));
    };
    setHidden(true);
    setHidden(false);
    expect(timers.pending()).toBe(0);
    expect(host.shadowRoot?.querySelector("time")).toBeNull();
  });

  test("destroy through the component clears the time content and timer", async () => {
    const host = await mount();
    host.component?.destroy();
    expect(timers.pending()).toBe(0);
    const node = time(host);
    expect(node?.textContent).toBe("");
    expect(node?.hasAttribute("datetime")).toBe(false);
    host.remove();
    await settle();
  });
});
