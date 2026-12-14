// test/components/timeline.test.ts - a read-only chronological event list
import { beforeEach, describe, expect, test } from "bun:test";
import { createTimeline } from "../../src/components/timeline";
import type { TimelineConfig, TimelineData } from "../../src/components/timeline/types";
import { installDom } from "../utils/dom";

installDom();

const data: TimelineData = {
  events: [
    { id: "shipped", date: "2026-03-03T08:05:00Z", content: "Order shipped" },
    { id: "created", date: "2026-03-02T09:30:00Z", content: "Order created" },
    { id: "packed", date: "2026-03-02T14:10:00Z", content: "Order packed" },
  ],
};

const options = {
  locale: "en-US",
  dateTimeFormat: { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" },
};

const mount = (config: TimelineConfig = {}) => {
  const timeline = createTimeline({ data, options, ...config });
  document.body.appendChild(timeline.element);
  return timeline;
};

const list = (timeline: ReturnType<typeof mount>) =>
  timeline.element.querySelector("ol") as HTMLOListElement;
const items = (timeline: ReturnType<typeof mount>) =>
  [...timeline.element.querySelectorAll<HTMLLIElement>(".mtrl-timeline__item")];

beforeEach(() => {
  document.body.replaceChildren();
});

describe("timeline rendering", () => {
  test("renders an ordered list in chronological order with time markup", () => {
    const timeline = mount({ options: { ...options, title: "Order history" } });
    expect(timeline.element.querySelector(".mtrl-timeline__title")?.textContent).toBe("Order history");
    expect(list(timeline).tagName).toBe("OL");
    expect(items(timeline).map((item) => item.getAttribute("data-event"))).toEqual(["created", "packed", "shipped"]);
    const time = items(timeline)[0].querySelector("time");
    expect(time?.tagName).toBe("TIME");
    expect(time?.getAttribute("datetime")).toBe("2026-03-02T09:30:00.000Z");
    expect(items(timeline).map((item) => item.querySelector("time")?.textContent)).toEqual([
      "Mar 2, 2026", "Mar 2, 2026", "Mar 3, 2026",
    ]);
    expect(items(timeline)[0].querySelector(".mtrl-timeline__content")?.textContent).toBe("Order created");
    timeline.destroy();
  });

  test("keeps the caller's order for equal timestamps", () => {
    const timeline = createTimeline({
      data: {
        events: [
          { id: "second", date: "2026-03-02T09:30:00Z", content: "Second" },
          { id: "first", date: "2026-03-02T09:30:00Z", content: "First" },
        ],
      },
      options,
    });
    document.body.appendChild(timeline.element);
    expect(items(timeline).map((item) => item.getAttribute("data-event"))).toEqual(["second", "first"]);
    timeline.destroy();
  });

  test("reverses the chronology when asked", () => {
    const timeline = mount({ options: { ...options, order: "descending" } });
    expect(items(timeline).map((item) => item.getAttribute("data-event"))).toEqual(["shipped", "packed", "created"]);
    timeline.destroy();
  });

  test("drops events without a valid date", () => {
    const timeline = createTimeline({
      data: {
        events: [
          { id: "bad-number", date: Number.NaN, content: "Bad" },
          { id: "bad-string", date: "not a date", content: "Bad" },
          { id: "bad-infinity", date: Number.POSITIVE_INFINITY, content: "Bad" },
          { id: "good", date: new Date("2026-03-02T09:30:00Z"), content: "Good" },
        ],
      },
      options,
    });
    document.body.appendChild(timeline.element);
    expect(items(timeline).map((item) => item.getAttribute("data-event"))).toEqual(["good"]);
    timeline.destroy();
  });

  test("renders an empty list when there are no events", () => {
    const timeline = createTimeline({ data: { events: [] }, options });
    document.body.appendChild(timeline.element);
    expect(list(timeline)).toBeTruthy();
    expect(items(timeline).length).toBe(0);
    timeline.destroy();
  });

  test("renders caller-provided nodes as content", () => {
    const custom = document.createElement("strong");
    custom.textContent = "Custom content";
    const timeline = createTimeline({
      data: { events: [{ id: "one", date: "2026-03-02T09:30:00Z", content: custom }] },
      options,
    });
    document.body.appendChild(timeline.element);
    expect(items(timeline)[0].querySelector("strong")?.textContent).toBe("Custom content");
    timeline.destroy();
  });

  test("falls back to the runtime locale for an unusable locale tag", () => {
    const timeline = createTimeline({ data, options: { locale: "not a locale tag!" } });
    document.body.appendChild(timeline.element);
    expect(items(timeline).length).toBe(3);
    timeline.destroy();
  });
});

describe("timeline lifecycle", () => {
  test("updates events and patches options silently", () => {
    const timeline = mount();
    timeline.setData({ events: [{ id: "only", date: "2026-04-01T10:00:00Z", content: "Only" }] });
    expect(items(timeline).map((item) => item.getAttribute("data-event"))).toEqual(["only"]);
    timeline.setOptions({ order: "descending" });
    expect(items(timeline).length).toBe(1);
    timeline.destroy();
  });

  test("fluent methods return the same public API", () => {
    const timeline = mount();
    expect(timeline.setOptions({ order: "descending" })).toBe(timeline);
    expect(timeline.setData(data)).toBe(timeline);
    expect(timeline.update({ options: { title: "History" } })).toBe(timeline);
    expect(timeline.getOptions().title).toBe("History");
    timeline.destroy();
  });

  test("destroy is idempotent and empties the root", () => {
    const timeline = mount();
    timeline.destroy();
    expect(timeline.element.children.length).toBe(0);
    expect(() => timeline.destroy()).not.toThrow();
  });
});
