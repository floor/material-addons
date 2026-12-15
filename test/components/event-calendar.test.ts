// test/components/event-calendar.test.ts - month grid, agenda and controlled state
import { afterEach, beforeEach, describe, expect, setSystemTime, test } from "bun:test";
import { createEventCalendar } from "../../src/components/event-calendar";
import type {
  EventCalendarConfig,
  EventCalendarEventActivateEvent,
  EventCalendarRangeChangeEvent,
} from "../../src/components/event-calendar/types";
import { installDom } from "../utils/dom";

installDom();

beforeEach(() => {
  setSystemTime(new Date("2026-12-15T12:00:00.000Z"));
});

afterEach(() => {
  setSystemTime();
});

const mount = (config: EventCalendarConfig = {}) => {
  const calendar = createEventCalendar(config);
  document.body.append(calendar.element);
  return calendar;
};

const q = <T extends Element = HTMLElement>(root: ParentNode, selector: string): T | null =>
  root.querySelector<T>(selector);
const qa = <T extends Element = HTMLElement>(root: ParentNode, selector: string): T[] =>
  Array.from(root.querySelectorAll<T>(selector));

const click = (element: Element, detail = 1): void => {
  element.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail }));
};

const key = (element: Element, keyName: string): void => {
  element.dispatchEvent(new KeyboardEvent("keydown", { key: keyName, bubbles: true, cancelable: true }));
};

const baseEvents = {
  events: [
    {
      id: "standup",
      title: "Daily standup",
      start: "2026-12-15T09:00:00Z",
      end: "2026-12-15T09:30:00Z",
      description: "Engineering sync",
    },
    {
      id: "review",
      title: "Design review",
      start: "2026-12-15T09:15:00Z",
      end: "2026-12-15T10:30:00Z",
    },
    {
      id: "offsite",
      title: "Team offsite",
      allDay: true,
      start: "2026-12-14",
      end: "2026-12-17",
    } as const,
    {
      id: "late",
      title: "Late deploy",
      start: "2026-12-15T23:30:00Z",
      end: "2026-12-16T00:30:00Z",
    },
  ],
};

describe("event calendar month view", () => {
  test("renders a read-only month grid with semantic dates and events", () => {
    const calendar = mount({
      data: baseEvents,
      options: { date: "2026-12-15", locale: "en-US", timeZone: "UTC" },
    });
    const root = calendar.element;
    expect(root.getAttribute("role")).toBe("region");
    expect(root.getAttribute("aria-label")).toBe("Event calendar");
    expect(root.getAttribute("data-view")).toBe("month");

    const grid = q(root, '[role="grid"]')!;
    expect(grid).not.toBeNull();
    expect(grid.getAttribute("aria-readonly")).toBe("true");
    expect(grid.getAttribute("aria-labelledby")).toBe(q(root, "h2")!.id);
    expect(q(root, "h2")!.textContent).toBe("December 2026");
    const headers = qa(root, '[role="columnheader"]').map((node) => node.textContent);
    expect(headers[0]).toBe("Sun");
    expect(headers[6]).toBe("Sat");
    const cells = qa(root, '[role="gridcell"]');
    expect(cells.length).toBe(35);
    expect(cells[0].getAttribute("data-date")).toBe("2026-11-29");
    expect(cells[34].getAttribute("data-date")).toBe("2027-01-02");

    // Multi-day all-day event covers Dec 14 through Dec 16 inclusive; Dec 17 is exclusive.
    for (const day of ["2026-12-14", "2026-12-15", "2026-12-16"]) {
      const cell = q(root, `[role="gridcell"][data-date="${day}"]`)!;
      const chip = q(cell, '[data-event-id="offsite"]')!;
      expect(chip.getAttribute("data-event-kind")).toBe("all-day");
      expect(chip.getAttribute("data-start")).toBe("2026-12-14");
      expect(chip.getAttribute("data-end")).toBe("2026-12-17");
      expect(chip.getAttribute("aria-label")).toBe("Team offsite, all day, Monday, December 14, 2026 through Wednesday, December 16, 2026");
    }
    expect(q(root, '[role="gridcell"][data-date="2026-12-17"] [data-event-id="offsite"]')).toBeNull();

    // Timed event crossing midnight appears on both local days; exclusive end excludes the next day if ending at midnight.
    const dec15 = q(root, `[role="gridcell"][data-date="2026-12-15"]`)!;
    expect(q(dec15, '[data-event-id="late"]')).not.toBeNull();
    expect(q(dec15, '[data-event-id="standup"]')!.getAttribute("data-start")).toBe("2026-12-15T09:00:00.000Z");
    expect(q(dec15, '[data-event-id="standup"]')!.getAttribute("aria-label")).toContain("Daily standup");
    const dec16 = q(root, `[role="gridcell"][data-date="2026-12-16"]`)!;
    expect(q(dec16, '[data-event-id="late"]')).not.toBeNull();
    expect(q(root, `[role="gridcell"][data-date="2026-12-17"] [data-event-id="late"]`)).toBeNull();

    const dayButton = q(dec15, '[data-action="day"]') as HTMLButtonElement;
    expect(dayButton.getAttribute("aria-label")).toBe("Tuesday, December 15, 2026, 4 events");
    expect(dayButton.getAttribute("aria-current")).toBe("date");
    // Roving tab stop is exactly one day.
    expect(qa(root, '[data-action="day"]').filter((button) => button.tabIndex === 0).length).toBe(1);
    expect(dayButton.tabIndex).toBe(0);
    calendar.destroy();
  });

  test("uses firstDayOfWeek and marks today", () => {
    const calendar = mount({
      options: { date: "2026-12-15", locale: "en-US", timeZone: "UTC", firstDayOfWeek: 1 },
    });
    const headers = qa(calendar.element, '[role="columnheader"]').map((node) => node.textContent);
    expect(headers[0]).toBe("Mon");
    expect(qa(calendar.element, '[role="gridcell"]')[0].getAttribute("data-date")).toBe("2026-11-30");
    calendar.destroy();
  });
});

describe("event calendar agenda view", () => {
  test("renders chronological grouped events, all-day range and descriptions", () => {
    const calendar = mount({
      data: baseEvents,
      options: { view: "agenda", date: "2026-12-15", locale: "en-US", timeZone: "UTC", agendaDays: 3 },
    });
    const root = calendar.element;
    expect(q(root, "h2")!.textContent).toBe("Dec 15 – 17, 2026");
    const groups = qa(root, ".mtrl-event-calendar__agenda-group");
    expect(groups.map((group) => group.getAttribute("data-date"))).toEqual(["2026-12-15"]);
    const first = groups[0];
    const ids = qa(first, "[data-event-id]").map((node) => node.getAttribute("data-event-id"));
    expect(ids).toEqual(["offsite", "standup", "review", "late"]);
    const offsite = q(first, '[data-event-id="offsite"]')!;
    expect(offsite.textContent).toContain("All day");
    expect(offsite.textContent).toContain("Dec 14 – 16, 2026");
    expect(q(first, '[data-event-id="standup"]')!.textContent).toContain("9:00 AM – 9:30 AM");
    expect(q(first, '[data-event-id="standup"]')!.textContent).toContain("Engineering sync");
    // Multi-day all-day event is listed once in the agenda.
    expect(qa(root, '[data-event-id="offsite"]').length).toBe(1);
    // The timed event ending at 00:30 next day is grouped at Dec 15 and spans dates visibly.
    expect(q(first, '[data-event-id="late"]')!.textContent).toContain("Dec 15, 2026, 11:30 PM");
    expect(q(first, '[data-event-id="late"]')!.textContent).toContain("Dec 16, 2026, 12:30 AM");

    // End-exclusive range: Dec 18 is outside a 3-day window starting Dec 15.
    calendar.setData({ events: [{ id: "after", title: "After range", start: "2026-12-18T09:00:00Z", end: "2026-12-18T10:00:00Z" }] });
    expect(q(root, '[data-event-id="after"]')).toBeNull();
    expect(q(root, ".mtrl-event-calendar__empty")!.textContent).toBe("No events in this range.");
    calendar.destroy();
  });

  test("clamps events that start before the agenda range and groups them at its first day", () => {
    const calendar = mount({
      data: {
        events: [
          { id: "long", title: "Conference", allDay: true, start: "2026-12-13", end: "2026-12-17" },
          { id: "overnight", title: "Night shift", start: "2026-12-14T22:00:00Z", end: "2026-12-15T06:00:00Z" },
        ],
      },
      options: { view: "agenda", date: "2026-12-15", locale: "en-US", timeZone: "UTC", agendaDays: 2 },
    });
    const group = q(calendar.element, ".mtrl-event-calendar__agenda-group")!;
    expect(group.getAttribute("data-date")).toBe("2026-12-15");
    expect(q(group, '[data-event-id="long"]')).not.toBeNull();
    expect(q(group, '[data-event-id="overnight"]')).not.toBeNull();
    calendar.destroy();
  });
});

describe("event calendar controlled navigation and activation", () => {
  test("emits rangechange proposals without changing controlled state until update", () => {
    const calendar = mount({
      data: baseEvents,
      options: { date: "2026-12-15", locale: "en-US", timeZone: "UTC" },
    });
    const events: EventCalendarRangeChangeEvent[] = [];
    calendar.on("rangechange", (event) => events.push(event));

    click(q(calendar.element, '[data-action="next"]')!);
    expect(events.length).toBe(1);
    expect(events[0].view).toBe("month");
    expect(events[0].date).toBe("2027-01-15");
    expect(events[0].reason).toBe("next");
    expect(events[0].start.toISOString()).toBe("2026-12-27T00:00:00.000Z");
    expect(events[0].end.toISOString()).toBe("2027-02-07T00:00:00.000Z");
    expect(calendar.getOptions().date).toBe("2026-12-15");

    // Committing the request updates the calendar.
    calendar.update({ options: { date: events[0].date } });
    expect(q(calendar.element, "h2")!.textContent).toBe("January 2027");
    expect(calendar.getOptions().date).toBe("2027-01-15");
    expect(calendar.getRange().start.toISOString()).toBe("2026-12-27T00:00:00.000Z");

    click(q(calendar.element, '[data-action="previous"]')!);
    expect(events.at(-1)).toMatchObject({ view: "month", date: "2026-12-15", reason: "previous" });
    calendar.setOptions({ date: "2026-12-15" });

    click(q(calendar.element, '[data-action="view"][data-view="agenda"]')!);
    expect(events.at(-1)).toMatchObject({ view: "agenda", date: "2026-12-15", reason: "view" });
    expect(events.at(-1)!.start.toISOString()).toBe("2026-12-15T00:00:00.000Z");
    expect(events.at(-1)!.end.toISOString()).toBe("2027-01-14T00:00:00.000Z");
    calendar.setOptions({ view: "agenda" });
    expect(calendar.getRange().view).toBe("agenda");

    click(q(calendar.element, '[data-action="next"]')!);
    expect(events.at(-1)).toMatchObject({ view: "agenda", date: "2027-01-14", reason: "next" });
    calendar.setOptions({ date: "2026-12-15" });

    // Activating a month day proposes the agenda at that date.
    calendar.setOptions({ view: "month" });
    click(q(calendar.element, '[role="gridcell"][data-date="2026-12-18"] [data-action="day"]')!);
    expect(events.at(-1)).toMatchObject({ view: "agenda", date: "2026-12-18", reason: "date" });
    expect(events.at(-1)!.start.toISOString()).toBe("2026-12-18T00:00:00.000Z");
    calendar.destroy();
  });

  test("emits keyed eventactivate with a snapshot and pointer/keyboard source", () => {
    const calendar = mount({
      data: baseEvents,
      options: { date: "2026-12-15", locale: "en-US", timeZone: "UTC" },
    });
    const activations: EventCalendarEventActivateEvent[] = [];
    const handler = (event: EventCalendarEventActivateEvent) => activations.push(event);
    calendar.on("eventactivate", handler);
    click(q(calendar.element, '[data-event-id="standup"]')!, 1);
    click(q(calendar.element, '[data-event-id="standup"]')!, 0);
    expect(activations.length).toBe(2);
    expect(activations[0]).toMatchObject({ id: "standup", source: "pointer" });
    expect(activations[1].source).toBe("keyboard");
    expect(activations[0].event).toEqual({
      id: "standup",
      title: "Daily standup",
      description: "Engineering sync",
      allDay: false,
      start: "2026-12-15T09:00:00.000Z",
      end: "2026-12-15T09:30:00.000Z",
    });
    // Mutating the event snapshot does not alter the calendar data.
    (activations[0].event as { title: string }).title = "Mutated";
    expect((q(calendar.element, '[data-event-id="standup"]') as HTMLElement).getAttribute("aria-label")).toContain("Daily standup");

    calendar.off("eventactivate", handler);
    click(q(calendar.element, '[data-event-id="standup"]')!);
    expect(activations.length).toBe(2);
    calendar.destroy();
  });

  test("shares one handler registration for config, on and off", () => {
    const seen: string[] = [];
    const handler = (event: EventCalendarRangeChangeEvent) => seen.push(event.reason);
    const calendar = mount({
      options: { date: "2026-12-15" },
      onRangeChange: handler,
      on: { rangechange: handler },
    });
    calendar.on("rangechange", handler);
    click(q(calendar.element, '[data-action="next"]')!);
    expect(seen).toEqual(["next"]);
    calendar.off("rangechange", handler);
    click(q(calendar.element, '[data-action="next"]')!);
    expect(seen).toEqual(["next"]);
    calendar.destroy();
  });

  test("moves focus across the month grid with arrows, Home and End and restores focus after updates", () => {
    const calendar = mount({
      data: baseEvents,
      options: { date: "2026-12-15", locale: "en-US", timeZone: "UTC" },
    });
    const day = (date: string) =>
      q(calendar.element, `[data-action="day"][data-date="${date}"]`) as HTMLButtonElement;
    const initial = day("2026-12-15");
    initial.focus();
    expect(day("2026-12-15").tabIndex).toBe(0);

    key(initial, "ArrowRight");
    expect(document.activeElement?.getAttribute("data-date")).toBe("2026-12-16");
    expect(day("2026-12-16").tabIndex).toBe(0);
    expect(day("2026-12-15").tabIndex).toBe(-1);

    key(document.activeElement!, "ArrowDown");
    expect(document.activeElement?.getAttribute("data-date")).toBe("2026-12-23");
    key(document.activeElement!, "Home");
    expect(document.activeElement?.getAttribute("data-date")).toBe("2026-12-20");
    key(document.activeElement!, "End");
    expect(document.activeElement?.getAttribute("data-date")).toBe("2026-12-26");
    key(document.activeElement!, "ArrowUp");
    expect(document.activeElement?.getAttribute("data-date")).toBe("2026-12-19");
    // Edge of the visible grid does not request navigation.
    const first = day("2026-11-29");
    first.focus();
    key(first, "ArrowLeft");
    expect(document.activeElement?.getAttribute("data-date")).toBe("2026-11-29");

    // Focused event chip survives a data update and stays keyed.
    const chip = q(calendar.element, '[data-event-id="review"]') as HTMLButtonElement;
    chip.focus();
    expect(document.activeElement?.getAttribute("data-event-id")).toBe("review");
    calendar.update({
      data: {
        events: [
          ...baseEvents.events,
          { id: "new", title: "New event", start: "2026-12-15T12:00:00Z", end: "2026-12-15T13:00:00Z" },
        ],
      },
    });
    expect(document.activeElement?.getAttribute("data-event-id")).toBe("review");
    // Removing the focused event falls back to the active view control.
    calendar.update({ data: { events: baseEvents.events.filter((event) => event.id !== "review") } });
    expect(document.activeElement?.getAttribute("data-focus-key")).toBe("view:month");
    calendar.destroy();
  });
});

describe("event calendar time zones and DST", () => {
  test("renders in the explicit IANA zone and resolves the anchor in that zone", () => {
    const calendar = mount({
      data: {
        events: [
          { id: "tokyo", title: "Tokyo call", start: "2026-12-15T00:30:00Z", end: "2026-12-15T01:30:00Z" },
        ],
      },
      options: { date: "2026-12-15T23:30:00Z", locale: "en-GB", timeZone: "Asia/Tokyo" },
    });
    // 23:30Z Dec 15 is already Dec 16 in Tokyo.
    expect(calendar.getOptions().date).toBe("2026-12-16");
    expect(calendar.getRange().start.toISOString()).toBe("2026-11-28T15:00:00.000Z");
    expect(q(calendar.element, '[role="gridcell"][data-date="2026-12-15"] [data-event-id="tokyo"]')!.getAttribute("aria-label"))
      .toContain("09:30");
    expect(q(calendar.element, '[data-event-id="tokyo"]')!.textContent).toContain("9:30");
    calendar.destroy();
  });

  test("handles the missing spring hour and repeated fall hour distinctly", () => {
    // America/New_York spring forward 2026-03-08: 02:00 -> 03:00.
    const spring = mount({
      data: {
        events: [
          {
            id: "gap",
            title: "Across gap",
            start: "2026-03-08T06:30:00Z", // 01:30 EST
            end: "2026-03-08T07:30:00Z", // 03:30 EDT
          },
          {
            id: "after",
            title: "After gap",
            start: "2026-03-08T07:30:00Z", // 03:30 EDT
            end: "2026-03-08T08:00:00Z",
          },
        ],
      },
      options: { date: "2026-03-08", locale: "en-US", timeZone: "America/New_York" },
    });
    expect(spring.getRange().start.toISOString()).toBe("2026-03-01T05:00:00.000Z");
    const gap = q(spring.element, '[data-event-id="gap"]')!;
    expect(gap.textContent).toContain("1:30 AM");
    expect(gap.getAttribute("aria-label")).toBe(
      "Across gap, Sunday, March 8, 2026 at 1:30 AM EST to Sunday, March 8, 2026 at 3:30 AM EDT",
    );
    spring.setOptions({ view: "agenda" });
    expect(q(spring.element, '[data-event-id="gap"]')!.textContent).toContain("1:30 AM – 3:30 AM");
    spring.destroy();

    // America/New_York fall back 2026-11-01: 02:00 -> 01:00; 01:30 occurs twice.
    const fall = mount({
      data: {
        events: [
          {
            id: "first",
            title: "First 1:30",
            start: "2026-11-01T05:30:00Z", // 01:30 EDT
            end: "2026-11-01T06:00:00Z", // 01:00 EST
          },
          {
            id: "second",
            title: "Second 1:30",
            start: "2026-11-01T06:30:00Z", // 01:30 EST
            end: "2026-11-01T07:00:00Z",
          },
        ],
      },
      options: { date: "2026-11-01", locale: "en-US", timeZone: "America/New_York" },
    });
    expect(fall.getRange().start.toISOString()).toBe("2026-11-01T04:00:00.000Z");
    expect(fall.getRange().end.toISOString()).toBe("2026-12-06T05:00:00.000Z");
    const first = q(fall.element, '[data-event-id="first"]')!;
    const second = q(fall.element, '[data-event-id="second"]')!;
    expect(first.textContent).toContain("1:30 AM");
    expect(second.textContent).toContain("1:30 AM");
    expect(first.getAttribute("aria-label")).toContain("1:30 AM EDT");
    expect(second.getAttribute("aria-label")).toContain("1:30 AM EST");
    expect(first.getAttribute("data-start")).toBe("2026-11-01T05:30:00.000Z");
    expect(second.getAttribute("data-start")).toBe("2026-11-01T06:30:00.000Z");
    fall.destroy();
  });

  test("handles a midnight DST gap and the exact exclusive day boundary", () => {
    // America/Santiago 2026-09-06 begins at 01:00 local (00:00 does not exist).
    const calendar = mount({
      data: {
        events: [
          {
            id: "afterGap",
            title: "After gap",
            start: "2026-09-06T04:15:00Z", // 01:15 local on Sep 6
            end: "2026-09-06T05:00:00Z",
          },
          {
            id: "beforeGap",
            title: "Before the day",
            start: "2026-09-06T03:00:00Z", // 23:00 local Sep 5
            end: "2026-09-06T04:00:00Z", // exactly the first instant of Sep 6, exclusive
          },
        ],
      },
      options: { date: "2026-09-06", locale: "en-US", timeZone: "America/Santiago" },
    });
    const sep6 = q(calendar.element, '[role="gridcell"][data-date="2026-09-06"]')!;
    const sep5 = q(calendar.element, '[role="gridcell"][data-date="2026-09-05"]')!;
    expect(q(sep6, '[data-event-id="afterGap"]')).not.toBeNull();
    expect(q(sep6, '[data-event-id="beforeGap"]')).toBeNull();
    expect(q(sep5, '[data-event-id="beforeGap"]')).not.toBeNull();
    calendar.setOptions({ view: "agenda", agendaDays: 1 });
    const range = calendar.getRange();
    expect(range.start.toISOString()).toBe("2026-09-06T04:00:00.000Z");
    expect(range.end.toISOString()).toBe("2026-09-07T03:00:00.000Z");
    expect(q(calendar.element, '[data-event-id="afterGap"]')).not.toBeNull();
    expect(q(calendar.element, '[data-event-id="beforeGap"]')).toBeNull();
    calendar.destroy();
  });

  test("falls back to UTC for an unusable zone and midnight-crossing timed segments", () => {
    const calendar = mount({
      data: {
        events: [
          { id: "cross", title: "Cross midnight", start: "2026-12-15T23:30:00Z", end: "2026-12-16T00:30:00Z" },
          { id: "ends", title: "Ends at midnight", start: "2026-12-16T21:00:00Z", end: "2026-12-17T00:00:00Z" },
        ],
      },
      options: { date: "2026-12-16", timeZone: "Not/A_Zone", locale: "en-US" },
    });
    expect(calendar.getOptions().timeZone).toBe("UTC");
    expect(q(calendar.element, '[role="gridcell"][data-date="2026-12-16"] [data-event-id="cross"]')).not.toBeNull();
    expect(q(calendar.element, '[role="gridcell"][data-date="2026-12-17"] [data-event-id="cross"]')).toBeNull();
    expect(q(calendar.element, '[role="gridcell"][data-date="2026-12-16"] [data-event-id="ends"]')).not.toBeNull();
    expect(q(calendar.element, '[role="gridcell"][data-date="2026-12-17"] [data-event-id="ends"]')).toBeNull();
    calendar.destroy();
  });
});

describe("event calendar data and lifecycle", () => {
  test("requires offset-bearing timestamp strings for timed events and accepts Date and epoch values", () => {
    const calendar = mount({
      data: {
        events: [
          { id: "z", title: "Zulu", start: "2026-12-15T09:00:00Z", end: "2026-12-15T09:30:00Z" },
          { id: "offset", title: "Offset", start: "2026-12-15T18:00:00+09:00", end: "2026-12-15T18:30:00+09:00" },
          { id: "compact", title: "Compact offset", start: "2026-12-15T04:00:00-0500", end: "2026-12-15T04:30:00-0500" },
          { id: "fraction", title: "Fraction", start: "2026-12-15T09:15:30.500Z", end: "2026-12-15T09:30:00Z" },
          { id: "date", title: "Date value", start: new Date("2026-12-15T10:00:00Z"), end: "2026-12-15T11:00:00Z" },
          { id: "epoch", title: "Epoch value", start: Date.parse("2026-12-15T11:00:00Z"), end: Date.parse("2026-12-15T12:00:00Z") },
          { id: "offsetFreeSeconds", title: "Offset free", start: "2026-12-15T09:00:00", end: "2026-12-15T09:30:00" },
          { id: "offsetFreeMinutes", title: "Offset free minutes", start: "2026-12-15T09:00", end: "2026-12-15T09:30" },
          { id: "dateOnly", title: "Date only", start: "2026-12-15", end: "2026-12-16" },
          { id: "badDate", title: "Bad date", start: "2026-02-30T09:00:00Z", end: "2026-02-30T10:00:00Z" },
          { id: "badOffset", title: "Bad offset", start: "2026-12-15T09:00:00+25:00", end: "2026-12-15T10:00:00+25:00" },
        ],
      },
      options: { date: "2026-12-15", locale: "en-US", timeZone: "UTC" },
    });
    const data = calendar.getData();
    expect(data.events.map((event) => event.id)).toEqual(["z", "offset", "compact", "fraction", "date", "epoch"]);
    const timed = data.events as Array<{ id: string; start: string; end: string }>;
    expect(timed.find((event) => event.id === "offset")?.start).toBe("2026-12-15T09:00:00.000Z");
    expect(timed.find((event) => event.id === "compact")?.start).toBe("2026-12-15T09:00:00.000Z");
    expect(timed.find((event) => event.id === "fraction")?.start).toBe("2026-12-15T09:15:30.500Z");
    expect(timed.find((event) => event.id === "date")?.start).toBe("2026-12-15T10:00:00.000Z");
    expect(timed.find((event) => event.id === "epoch")?.start).toBe("2026-12-15T11:00:00.000Z");
    expect(qa(calendar.element, "[data-event-id]").some((node) => node.getAttribute("data-event-id") === "offsetFreeSeconds"))
      .toBe(false);
    calendar.destroy();

    // The anchor date option follows the same offset contract; an offset-free string falls back to today.
    const dated = mount({ options: { date: "2026-01-01T12:00:00", locale: "en-US", timeZone: "UTC" } });
    expect(dated.getOptions().date).toBe("2026-12-15");
    dated.setOptions({ date: "2026-01-01T12:00:00Z" });
    expect(dated.getOptions().date).toBe("2026-01-01");
    dated.destroy();
  });

  test("drops invalid boundaries and duplicate ids, snapshots options and data", () => {
    const calendar = mount({
      data: {
        events: [
          { id: "ok", title: "Valid", start: "2026-12-15T09:00:00Z", end: "2026-12-15T10:00:00Z" },
          { id: "ok", title: "Duplicate", start: "2026-12-15T11:00:00Z", end: "2026-12-15T12:00:00Z" },
          { id: "badTimed", title: "Bad timed", start: "2026-12-15T10:00:00Z", end: "2026-12-15T09:00:00Z" },
          { id: "badAllDay", title: "Bad all day", allDay: true, start: "2026-12-15", end: "2026-12-15" },
          { id: "badDate", title: "Bad date", allDay: true, start: "2026-02-30", end: "2026-03-02" },
          { id: "", title: "No id", start: "2026-12-15T09:00:00Z", end: "2026-12-15T10:00:00Z" },
        ],
      },
      options: { date: "2026-12-15", locale: ["en-US", "fr-FR"], timeZone: "UTC" },
    });
    const data = calendar.getData();
    expect(data.events.length).toBe(1);
    expect(data.events[0].title).toBe("Valid");
    (data.events as Array<{ title: string }>)[0].title = "Mutated";
    expect(calendar.getData().events[0].title).toBe("Valid");

    const options = calendar.getOptions();
    expect(options).toEqual({
      view: "month",
      date: "2026-12-15",
      timeZone: "UTC",
      locale: ["en-US", "fr-FR"],
      firstDayOfWeek: 0,
      agendaDays: 30,
      ariaLabel: "Event calendar",
    });
    (options.locale as string[]).push("de-DE");
    expect(calendar.getOptions().locale).toEqual(["en-US", "fr-FR"]);
    calendar.setOptions({ locale: null, firstDayOfWeek: 9, agendaDays: 0, view: "week" as never });
    expect(calendar.getOptions()).toMatchObject({
      view: "month",
      locale: undefined,
      firstDayOfWeek: 0,
      agendaDays: 30,
    });
    // Changing timeZone preserves the anchored date key.
    calendar.setOptions({ timeZone: "Asia/Tokyo" });
    expect(calendar.getOptions()).toMatchObject({ date: "2026-12-15", timeZone: "Asia/Tokyo" });
    calendar.destroy();
  });

  test("destroy cleans up events, buttons and listeners and is idempotent", () => {
    const seen: string[] = [];
    const calendar = mount({
      data: baseEvents,
      options: { date: "2026-12-15" },
      onRangeChange: (event) => seen.push(event.reason),
      onEventActivate: (event) => seen.push(`activate:${event.id}`),
    });
    const element = calendar.element;
    calendar.destroy();
    expect(element.children.length).toBe(0);
    click(element.querySelector('[data-action="next"]') ?? element);
    click(element);
    expect(seen).toEqual([]);
    calendar.destroy();
    calendar.update({ data: baseEvents });
    expect(element.children.length).toBe(0);
  });
});

