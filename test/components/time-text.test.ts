// test/components/time-text.test.ts - a live semantic time with fake timers
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createTimeText } from "../../src/components/time-text";
import type { TimeTextConfig, TimeTextOptions } from "../../src/components/time-text/types";
import { installDom } from "../utils/dom";
import { installFakeTimers, type FakeTimers } from "../utils/fake-timers";

installDom();

let timers: FakeTimers;

beforeEach(() => {
  timers = installFakeTimers("2026-12-14T10:21:30.000Z");
});

afterEach(() => {
  timers?.uninstall();
});

const mount = (config: TimeTextConfig = {}) => {
  const clock = createTimeText(config);
  document.body.append(clock.element);
  return clock;
};

const expected = (date: Date, options: TimeTextOptions = {}): string =>
  new Intl.DateTimeFormat(options.locale ?? undefined, {
    hour: "numeric",
    minute: "2-digit",
    ...(options.timeZone ? { timeZone: options.timeZone } : {}),
    ...(options.hourCycle ? { hourCycle: options.hourCycle } : {}),
  }).format(date);

const setHidden = (hidden: boolean): void => {
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (hidden ? "hidden" : "visible") });
  document.dispatchEvent(new Event("visibilitychange"));
};

describe("time text rendering", () => {
  test("renders a semantic time element with datetime and locale options", () => {
    const clock = mount({ options: { locale: "en-GB", timeZone: "UTC", hourCycle: "h23" } });
    expect(clock.element.tagName).toBe("TIME");
    expect(clock.element.className).toBe("mtrl-time-text");
    expect(clock.element.textContent).toBe("10:21");
    expect(clock.element.getAttribute("datetime")).toBe("2026-12-14T10:21:30.000Z");
    expect(new Date(clock.element.getAttribute("datetime") ?? "").toISOString()).toBe("2026-12-14T10:21:30.000Z");
    expect(timers.pending()).toBe(1);
    clock.destroy();

    const tokyo = mount({ options: { locale: "en-US", timeZone: "Asia/Tokyo", hourCycle: "h12" } });
    expect(tokyo.element.textContent).toBe(expected(new Date(), { locale: "en-US", timeZone: "Asia/Tokyo", hourCycle: "h12" }));
    expect(tokyo.element.getAttribute("datetime")).toBe("2026-12-14T10:21:30.000Z");
    expect(tokyo.element.textContent).toContain("7:21");
    tokyo.destroy();

    const h23 = mount({ options: { locale: "en-US", timeZone: "UTC", hourCycle: "h23" } });
    expect(h23.element.textContent).toBe("10:21");
    h23.destroy();

    timers.advance(44 * 60_000);
    expect(new Date().toISOString()).toBe("2026-12-14T11:05:30.000Z");
    const defaultClock = mount();
    expect(defaultClock.element.textContent).toBe(expected(new Date()));
    expect(defaultClock.getOptions()).toEqual({ locale: undefined, timeZone: undefined, hourCycle: undefined });
    defaultClock.destroy();
  });

  test("updates on minute boundaries and realigns each time", () => {
    const clock = mount({ options: { locale: "en-GB", timeZone: "UTC", hourCycle: "h23" } });
    const when = () => ({
      text: clock.element.textContent,
      datetime: clock.element.getAttribute("datetime"),
      pending: timers.pending(),
    });
    expect(when()).toEqual({ text: "10:21", datetime: "2026-12-14T10:21:30.000Z", pending: 1 });
    timers.advance(29_999);
    expect(when()).toEqual({ text: "10:21", datetime: "2026-12-14T10:21:30.000Z", pending: 1 });
    timers.advance(1);
    expect(when()).toEqual({ text: "10:22", datetime: "2026-12-14T10:22:00.000Z", pending: 1 });
    timers.advance(60_000);
    expect(when()).toEqual({ text: "10:23", datetime: "2026-12-14T10:23:00.000Z", pending: 1 });
    clock.destroy();
    expect(timers.pending()).toBe(0);
  });

  test("falls back safely for an unusable locale or time zone", () => {
    const badZone = mount({ options: { locale: "en-GB", timeZone: "Not/A_Zone", hourCycle: "h23" } });
    expect(badZone.element.textContent).toBe(expected(new Date(), { locale: "en-GB", hourCycle: "h23" }));
    expect(badZone.element.textContent).toBe("10:21");
    badZone.destroy();

    const badLocale = mount({ options: { locale: "not a locale!!", timeZone: "UTC", hourCycle: "h23" } });
    expect(badLocale.element.textContent).toBe("10:21");
    expect(badLocale.element.getAttribute("datetime")).toBe("2026-12-14T10:21:30.000Z");
    badLocale.destroy();

    const bothBad = mount({ options: { locale: "not a locale!!", timeZone: "Not/A_Zone" } });
    expect(bothBad.element.textContent).toBe(expected(new Date()));
    bothBad.destroy();
  });
});

describe("time text options", () => {
  test("setOptions and update reformat immediately, reset on null and return snapshots", () => {
    const clock = mount({ options: { locale: "en-GB", timeZone: "UTC", hourCycle: "h23" } });
    timers.advance(60_000);
    expect(clock.element.textContent).toBe("10:22");
    expect(clock.setOptions({ locale: "en-US", timeZone: "Asia/Tokyo", hourCycle: "h12" })).toBe(clock);
    expect(clock.element.textContent).toBe(expected(new Date(), { locale: "en-US", timeZone: "Asia/Tokyo", hourCycle: "h12" }));
    expect(clock.element.getAttribute("datetime")).toBe("2026-12-14T10:22:30.000Z");
    expect(clock.getOptions()).toEqual({ locale: "en-US", timeZone: "Asia/Tokyo", hourCycle: "h12" });
    expect(timers.pending()).toBe(1);

    const snapshot = clock.getOptions();
    snapshot.locale = "Mutated";
    snapshot.timeZone = "Mutated/Zone";
    expect(clock.getOptions()).toEqual({ locale: "en-US", timeZone: "Asia/Tokyo", hourCycle: "h12" });

    clock.update({ options: { locale: null, timeZone: null } });
    expect(clock.getOptions()).toEqual({ locale: undefined, timeZone: undefined, hourCycle: "h12" });
    expect(clock.element.textContent).toBe(expected(new Date(), { hourCycle: "h12" }));
    clock.update({ options: { hourCycle: "h23" } });
    expect(clock.getOptions().hourCycle).toBe("h23");
    clock.update({});
    expect(clock.getOptions().hourCycle).toBe("h23");
    clock.update({ options: { hourCycle: "bad" as never } });
    expect(clock.getOptions().hourCycle).toBeUndefined();
    clock.destroy();
  });

  test("locale lists are copied in the options snapshot", () => {
    const clock = mount({ options: { locale: ["fr-FR", "en-US"], timeZone: "UTC", hourCycle: "h23" } });
    const options = clock.getOptions();
    expect(Array.isArray(options.locale)).toBe(true);
    (options.locale as string[]).push("mutated");
    expect(clock.getOptions().locale).toEqual(["fr-FR", "en-US"]);
    clock.destroy();
  });
});

describe("time text scheduling and visibility", () => {
  test("pauses while hidden and reads the current time immediately on return", () => {
    const clock = mount({ options: { locale: "en-GB", timeZone: "UTC", hourCycle: "h23" } });
    expect(timers.pending()).toBe(1);
    setHidden(true);
    expect(timers.pending()).toBe(0);
    timers.advance(120_000);
    expect(clock.element.textContent).toBe("10:21");
    expect(clock.element.getAttribute("datetime")).toBe("2026-12-14T10:21:30.000Z");
    expect(timers.pending()).toBe(0);

    setHidden(false);
    expect(clock.element.textContent).toBe("10:23");
    expect(clock.element.getAttribute("datetime")).toBe("2026-12-14T10:23:30.000Z");
    expect(timers.pending()).toBe(1);
    timers.advance(29_999);
    expect(clock.element.textContent).toBe("10:23");
    timers.advance(1);
    expect(clock.element.textContent).toBe("10:24");
    expect(clock.element.getAttribute("datetime")).toBe("2026-12-14T10:24:00.000Z");
    clock.destroy();
  });

  test("does not schedule while created in a hidden document and starts on showing", () => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    const clock = mount({ options: { locale: "en-GB", timeZone: "UTC", hourCycle: "h23" } });
    expect(clock.element.textContent).toBe("10:21");
    expect(timers.pending()).toBe(0);
    timers.advance(90_000);
    expect(clock.element.textContent).toBe("10:21");
    setHidden(false);
    expect(clock.element.textContent).toBe("10:23");
    expect(clock.element.getAttribute("datetime")).toBe("2026-12-14T10:23:00.000Z");
    expect(timers.pending()).toBe(1);
    clock.destroy();
  });

  test("destroy clears the timer and the visibility listener", () => {
    const clock = mount({ options: { locale: "en-GB", timeZone: "UTC", hourCycle: "h23" } });
    expect(timers.pending()).toBe(1);
    clock.destroy();
    expect(timers.pending()).toBe(0);
    expect(clock.element.textContent).toBe("");
    expect(clock.element.hasAttribute("datetime")).toBe(false);
    timers.advance(180_000);
    expect(clock.element.textContent).toBe("");
    expect(timers.pending()).toBe(0);
    setHidden(true);
    setHidden(false);
    expect(clock.element.textContent).toBe("");
    expect(timers.pending()).toBe(0);
    expect(() => clock.destroy()).not.toThrow();
  });

  test("destroying one instance leaves another ticking", () => {
    const first = mount({ options: { locale: "en-GB", timeZone: "UTC", hourCycle: "h23" } });
    const second = mount({ options: { locale: "en-GB", timeZone: "UTC", hourCycle: "h23" } });
    expect(timers.pending()).toBe(2);
    first.destroy();
    expect(timers.pending()).toBe(1);
    timers.advance(60_000);
    expect(second.element.textContent).toBe("10:22");
    second.destroy();
    expect(timers.pending()).toBe(0);
  });
});

describe("time text silence", () => {
  test("routine ticks emit no events and add no live region", () => {
    const clock = mount({ options: { locale: "en-GB", timeZone: "UTC", hourCycle: "h23" } });
    const events: string[] = [];
    for (const name of ["change", "input", "update", "tick", "timeupdate"]) {
      clock.element.addEventListener(name, () => events.push(name));
    }
    timers.advance(180_000);
    expect(clock.element.textContent).toBe("10:24");
    expect(events).toEqual([]);
    expect(clock.element.hasAttribute("role")).toBe(false);
    expect(clock.element.hasAttribute("aria-live")).toBe(false);
    expect(document.querySelectorAll("[aria-live]").length).toBe(0);
    clock.destroy();
  });
});
