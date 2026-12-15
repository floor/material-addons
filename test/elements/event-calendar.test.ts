// test/elements/event-calendar.test.ts - the <m-event-calendar> element around the factory

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, setSystemTime, test } from "bun:test";
import { JSDOM } from "jsdom";
import { registerStyles } from "material/elements";
import { defineEventCalendar } from "../../src/elements/event-calendar";
import type {
  EventCalendarComponent,
  EventCalendarData,
  EventCalendarEventActivateEvent,
  EventCalendarOptions,
  EventCalendarRangeChangeEvent,
  EventCalendarVisibleRange,
} from "../../src/components/event-calendar/types";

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
  registerStyles({ ripple: "", "event-calendar": "" });
  defineEventCalendar();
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
  setSystemTime(new Date("2026-12-15T12:00:00.000Z"));
});

afterEach(() => {
  setSystemTime();
});

type EventCalendarHost = HTMLElement & {
  data: EventCalendarData;
  options: EventCalendarOptions;
  component: EventCalendarComponent | null;
  getRange: () => EventCalendarVisibleRange;
};

const data: EventCalendarData = {
  events: [
    { id: "standup", title: "Daily standup", start: "2026-12-15T09:00:00Z", end: "2026-12-15T09:30:00Z" },
    { id: "offsite", title: "Team offsite", allDay: true, start: "2026-12-14", end: "2026-12-17" },
  ],
};

const mount = async (attributes: Record<string, string> = {}): Promise<EventCalendarHost> => {
  document.body.innerHTML = "<m-event-calendar></m-event-calendar>";
  const host = document.querySelector("m-event-calendar") as EventCalendarHost;
  for (const [name, value] of Object.entries(attributes)) host.setAttribute(name, value);
  await Promise.resolve();
  return host;
};

const settle = async (): Promise<void> => {
  await Promise.resolve();
  await Promise.resolve();
};

const root = (host: EventCalendarHost): DocumentFragment => host.shadowRoot as ShadowRoot;
const q = <T extends Element = HTMLElement>(host: EventCalendarHost, selector: string): T | null =>
  root(host).querySelector<T>(selector);
const click = (element: Element, detail = 1): void => {
  element.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true, cancelable: true, detail }));
};

describe("<m-event-calendar>", () => {
  test("renders from attributes and exposes data, options and methods", async () => {
    const host = await mount({
      date: "2026-12-15",
      "time-zone": "UTC",
      locale: "en-US",
      "first-day-of-week": "1",
      "aria-label": "Team schedule",
    });
    expect(root(host)).toBeTruthy();
    expect(q(host, "h2")?.textContent).toBe("December 2026");
    expect(q(host, '[role="columnheader"]')?.textContent).toBe("Mon");
    expect(q(host, '[role="grid"]')?.getAttribute("aria-label")).toBeNull();
    expect(root(host).querySelector(".mtrl-event-calendar")?.getAttribute("aria-label")).toBe("Team schedule");

    host.data = data;
    await Promise.resolve();
    expect(host.getData().events.length).toBe(2);
    expect(q(host, '[data-event-id="standup"]')).not.toBeNull();
    expect(q(host, '[role="gridcell"][data-date="2026-12-14"] [data-event-id="offsite"]')).not.toBeNull();
    expect(host.getOptions()).toEqual({
      view: "month",
      date: "2026-12-15",
      timeZone: "UTC",
      locale: "en-US",
      firstDayOfWeek: 1,
      agendaDays: 30,
      ariaLabel: "Team schedule",
    });
    const options = host.getOptions();
    (options as { locale?: unknown }).locale = "Mutated";
    expect(host.getOptions().locale).toBe("en-US");
    expect(host.getRange().start.toISOString()).toBe("2026-11-30T00:00:00.000Z");

    host.setOptions({ view: "agenda", agendaDays: 2 });
    expect(host.options.view).toBe("agenda");
    expect(q(host, "h2")?.textContent).toBe("Dec 15 – 16, 2026");
    host.component?.update({ options: { date: "2026-12-15" } });
    expect(q(host, '[data-event-id="standup"]')).not.toBeNull();

    host.setAttribute("view", "month");
    await Promise.resolve();
    expect(host.getOptions().view).toBe("month");
    host.removeAttribute("date");
    await Promise.resolve();
    expect(host.getOptions().date).toBe("2026-12-15");
    host.removeAttribute("time-zone");
    await Promise.resolve();
    expect(host.getOptions().timeZone).toBe("UTC");
    host.removeAttribute("locale");
    await Promise.resolve();
    expect(host.getOptions().locale).toBeUndefined();
    host.removeAttribute("first-day-of-week");
    await Promise.resolve();
    expect(host.getOptions().firstDayOfWeek).toBe(0);
    host.removeAttribute("aria-label");
    await Promise.resolve();
    expect(host.getOptions().ariaLabel).toBe("Event calendar");

    host.remove();
    await settle();
  });

  test("forwards rangechange and eventactivate as composed CustomEvents", async () => {
    const host = await mount({ date: "2026-12-15", locale: "en-US", "time-zone": "UTC" });
    host.data = data;
    await Promise.resolve();
    const ranges: EventCalendarRangeChangeEvent[] = [];
    const activations: EventCalendarEventActivateEvent[] = [];
    let bubbled = 0;
    host.addEventListener("rangechange", (event) => {
      ranges.push(event.detail);
      bubbled += 1;
    });
    host.addEventListener("eventactivate", (event) => activations.push(event.detail));

    click(q(host, '[data-action="next"]')!);
    expect(ranges.length).toBe(1);
    expect(ranges[0]).toMatchObject({ view: "month", date: "2027-01-15", reason: "next" });
    expect(ranges[0].start.toISOString()).toBe("2026-12-27T00:00:00.000Z");

    click(q(host, '[data-event-id="standup"]')!, 1);
    expect(activations.length).toBe(1);
    expect(activations[0]).toMatchObject({ id: "standup", source: "pointer" });
    expect(activations[0].event.title).toBe("Daily standup");

    // The element receives no internal state change from the proposals.
    expect(host.getOptions().date).toBe("2026-12-15");
    host.remove();
    await settle();
  });

  test("cleans up on disconnect and rebuilds a working calendar on reconnect", async () => {
    const host = await mount({ date: "2026-12-15", locale: "en-US", "time-zone": "UTC" });
    host.data = data;
    await Promise.resolve();
    const oldComponent = host.component;
    expect(q(host, '[data-event-id="standup"]')).not.toBeNull();

    host.remove();
    await settle();
    expect(host.component).toBeNull();
    expect(q(host, '[data-action="day"]')).toBeNull();
    expect(oldComponent?.element.children.length).toBe(0);

    document.body.append(host);
    await Promise.resolve();
    expect(host.component).not.toBeNull();
    expect(host.component).not.toBe(oldComponent);
    expect(q(host, "h2")?.textContent).toBe("December 2026");
    host.data = data;
    await Promise.resolve();
    expect(q(host, '[data-event-id="standup"]')).not.toBeNull();
    const seen: string[] = [];
    host.addEventListener("rangechange", (event) => seen.push(event.detail.reason));
    click(q(host, '[data-action="previous"]')!);
    expect(seen).toEqual(["previous"]);
    host.remove();
    await settle();
  });

  test("destroy through the component empties the shadow tree", async () => {
    const host = await mount({ date: "2026-12-15" });
    host.component?.destroy();
    expect(root(host).querySelector(".mtrl-event-calendar")?.children.length).toBe(0);
    host.remove();
    await settle();
  });
});
