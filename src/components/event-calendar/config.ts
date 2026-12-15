// src/components/event-calendar/config.ts

import type { withElement } from "material/core/compose";
import {
  EVENT_CALENDAR_DEFAULTS,
  EVENT_CALENDAR_VIEWS,
} from "./constants";
import {
  addDaysKey,
  createFormatting,
  isValidDateKey,
  localDateKey,
  makeDateKey,
  monthGridKeys,
  normalizeLocale,
  parseDateKey,
  resolveDateInput,
  resolveTimeZone,
  shiftMonthKey,
  startOfDayInZone,
  toInstantMs,
} from "./time";
import type {
  EventCalendarConfig,
  EventCalendarData,
  EventCalendarEvent,
  EventCalendarOptions,
  EventCalendarView,
} from "./types";

export interface ResolvedEventCalendarOptions {
  view: EventCalendarView;
  date: string;
  timeZone: string;
  locale?: string | string[];
  firstDayOfWeek: number;
  agendaDays: number;
  ariaLabel: string;
}

export interface EventCalendarSettings {
  options: ResolvedEventCalendarOptions;
  componentName: string;
  className?: string | string[];
}

export interface NormalizedTimedEvent {
  kind: "timed";
  id: string;
  title: string;
  description?: string;
  startMs: number;
  endMs: number;
  order: number;
}

export interface NormalizedAllDayEvent {
  kind: "all-day";
  id: string;
  title: string;
  description?: string;
  startKey: string;
  endKey: string;
  order: number;
}

export type NormalizedEvent = NormalizedTimedEvent | NormalizedAllDayEvent;

export interface CalendarPlan {
  options: ResolvedEventCalendarOptions;
  gridKeys: string[];
  /** Inclusive first calendar date of the visible range. */
  startKey: string;
  /** Exclusive end calendar date of the visible range. */
  endKey: string;
  /** Inclusive start instant of the visible range. */
  startMs: number;
  endMs: number;
  heading: string;
}

const normalizeFirstDay = (value: unknown): number => {
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 && number <= 6 ? number : EVENT_CALENDAR_DEFAULTS.FIRST_DAY_OF_WEEK;
};

const normalizeAgendaDays = (value: unknown): number => {
  const number = Number(value);
  return Number.isFinite(number) && number >= 1 ? Math.floor(number) : EVENT_CALENDAR_DEFAULTS.AGENDA_DAYS;
};

const normalizeAriaLabel = (value: unknown, fallback: string): string => {
  if (value === undefined || value === null) return fallback;
  const text = String(value).trim();
  return text === "" ? EVENT_CALENDAR_DEFAULTS.ARIA_LABEL : text;
};

const normalizeView = (value: unknown): EventCalendarView =>
  (EVENT_CALENDAR_VIEWS as readonly string[]).includes(String(value))
    ? (String(value) as EventCalendarView)
    : EVENT_CALENDAR_DEFAULTS.VIEW;

export function resolveOptions(
  patched: EventCalendarOptions = {},
  base?: ResolvedEventCalendarOptions,
): ResolvedEventCalendarOptions {
  const previous = base ?? {
    view: EVENT_CALENDAR_DEFAULTS.VIEW,
    date: resolveDateInput(undefined, EVENT_CALENDAR_DEFAULTS.TIME_ZONE),
    timeZone: EVENT_CALENDAR_DEFAULTS.TIME_ZONE,
    locale: undefined,
    firstDayOfWeek: EVENT_CALENDAR_DEFAULTS.FIRST_DAY_OF_WEEK,
    agendaDays: EVENT_CALENDAR_DEFAULTS.AGENDA_DAYS,
    ariaLabel: EVENT_CALENDAR_DEFAULTS.ARIA_LABEL,
  };
  const timeZone = patched.timeZone === undefined ? previous.timeZone : resolveTimeZone(patched.timeZone);
  const date = patched.date === undefined ? previous.date : resolveDateInput(patched.date, timeZone);
  return {
    view: patched.view === undefined ? previous.view : normalizeView(patched.view),
    date,
    timeZone,
    locale: patched.locale === undefined ? copyLocale(previous.locale) : normalizeLocale(patched.locale),
    firstDayOfWeek:
      patched.firstDayOfWeek === undefined ? previous.firstDayOfWeek : normalizeFirstDay(patched.firstDayOfWeek),
    agendaDays: patched.agendaDays === undefined ? previous.agendaDays : normalizeAgendaDays(patched.agendaDays),
    ariaLabel:
      patched.ariaLabel === undefined ? previous.ariaLabel : normalizeAriaLabel(patched.ariaLabel, previous.ariaLabel),
  };
}

export function copyLocale(locale: string | string[] | undefined): string | string[] | undefined {
  return Array.isArray(locale) ? [...locale] : locale;
}

export const snapshotOptions = (options: ResolvedEventCalendarOptions): EventCalendarOptions => ({
  view: options.view,
  date: options.date,
  timeZone: options.timeZone,
  locale: copyLocale(options.locale),
  firstDayOfWeek: options.firstDayOfWeek,
  agendaDays: options.agendaDays,
  ariaLabel: options.ariaLabel,
});

export function createSettings(config: EventCalendarConfig = {}): EventCalendarSettings {
  return {
    options: resolveOptions(config.options),
    componentName: EVENT_CALENDAR_DEFAULTS.COMPONENT_NAME,
    className: config.className ?? config.class,
  };
}

/** Valid keyed events; invalid boundaries and repeated ids (first wins) are dropped. */
export function normalizeData(data: EventCalendarData | undefined): NormalizedEvent[] {
  const raw = Array.isArray(data?.events) ? data.events : [];
  const events: NormalizedEvent[] = [];
  const seen = new Set<string>();
  raw.forEach((input, order) => {
    if (!input || typeof input !== "object") return;
    const id = input.id === undefined || input.id === null ? "" : String(input.id);
    const title = input.title === undefined || input.title === null ? "" : String(input.title).trim();
    if (id.trim() === "" || title === "" || seen.has(id)) return;
    const description =
      input.description === undefined || input.description === null || String(input.description).trim() === ""
        ? undefined
        : String(input.description);
    if (input.allDay === true) {
      if (!isValidDateKey(input.start) || !isValidDateKey(input.end)) return;
      if (input.end <= input.start) return;
      seen.add(id);
      events.push({
        kind: "all-day",
        id,
        title,
        ...(description !== undefined ? { description } : {}),
        startKey: input.start,
        endKey: input.end,
        order,
      });
      return;
    }
    const startMs = toInstantMs(input.start as never);
    const endMs = toInstantMs(input.end as never);
    if (startMs === null || endMs === null || endMs <= startMs) return;
    seen.add(id);
    events.push({
      kind: "timed",
      id,
      title,
      ...(description !== undefined ? { description } : {}),
      startMs,
      endMs,
      order,
    });
  });
  return events;
}

export function publicEvent(event: NormalizedEvent): EventCalendarEvent {
  const base = {
    id: event.id,
    title: event.title,
    ...(event.description !== undefined ? { description: event.description } : {}),
  };
  if (event.kind === "all-day") {
    return { ...base, allDay: true, start: event.startKey, end: event.endKey };
  }
  return {
    ...base,
    allDay: false,
    start: new Date(event.startMs).toISOString(),
    end: new Date(event.endMs).toISOString(),
  };
}

export function snapshotData(events: readonly NormalizedEvent[]): EventCalendarData {
  return { events: events.map(publicEvent) };
}

export const getElementConfig = (settings: EventCalendarSettings): Parameters<typeof withElement>[0] => ({
  tag: "div",
  componentName: settings.componentName,
  className: [
    "mtrl-event-calendar",
    settings.className,
  ].flat().filter((name): name is string => typeof name === "string" && name.length > 0),
});

export function buildPlan(options: ResolvedEventCalendarOptions): CalendarPlan {
  const formatting = createFormatting(options.locale, options.timeZone);
  let gridKeys: string[] = [];
  let startKey: string;
  let endKey: string;
  let heading: string;
  if (options.view === "month") {
    gridKeys = monthGridKeys(options.date, options.firstDayOfWeek);
    startKey = gridKeys[0];
    endKey = addDaysKey(gridKeys[gridKeys.length - 1], 1);
    heading = formatting.formatMonthYear(options.date);
  } else {
    startKey = options.date;
    endKey = addDaysKey(options.date, options.agendaDays);
    const lastIncluded = addDaysKey(endKey, -1);
    heading = formatting.formatHeadingRange(startKey, lastIncluded);
  }
  return {
    options,
    gridKeys,
    startKey,
    endKey,
    startMs: startOfDayInZone(startKey, options.timeZone),
    endMs: startOfDayInZone(endKey, options.timeZone),
    heading,
  };
}

export function proposedOptions(
  options: ResolvedEventCalendarOptions,
  change: { view?: EventCalendarView; date?: string },
): ResolvedEventCalendarOptions {
  return {
    ...options,
    view: change.view ?? options.view,
    date: change.date ?? options.date,
  };
}

export function navigationTarget(
  options: ResolvedEventCalendarOptions,
  reason: "previous" | "next" | "today" | "date",
  dateOverride?: string,
): { view: EventCalendarView; date: string } {
  if (reason === "today") {
    return { view: options.view, date: localDateKey(Date.now(), options.timeZone) };
  }
  if (reason === "date" && dateOverride) {
    return { view: "agenda", date: dateOverride };
  }
  if (options.view === "month") {
    return {
      view: "month",
      date: reason === "previous"
        ? shiftMonthKey(options.date, -1)
        : reason === "next"
          ? shiftMonthKey(options.date, 1)
          : options.date,
    };
  }
  return {
    view: "agenda",
    date: reason === "previous"
      ? addDaysKey(options.date, -options.agendaDays)
      : reason === "next"
        ? addDaysKey(options.date, options.agendaDays)
        : options.date,
  };
}

export function eventsInRange(events: readonly NormalizedEvent[], plan: CalendarPlan): NormalizedEvent[] {
  return events.filter((event) => {
    if (event.kind === "timed") {
      return event.startMs < plan.endMs && event.endMs > plan.startMs;
    }
    return event.startKey < plan.endKey && event.endKey > plan.startKey;
  });
}

export function timedOverlapsDay(event: NormalizedTimedEvent, dayKey: string, timeZone: string): boolean {
  const start = startOfDayInZone(dayKey, timeZone);
  const end = startOfDayInZone(addDaysKey(dayKey, 1), timeZone);
  return event.startMs < end && event.endMs > start;
}

export function allDayCoversDay(event: NormalizedAllDayEvent, dayKey: string): boolean {
  return event.startKey <= dayKey && dayKey < event.endKey;
}

export function dateKeyFromParts(key: string): string {
  const parts = parseDateKey(key);
  if (!parts) throw new RangeError(`Invalid date key: ${key}`);
  return makeDateKey(parts.year, parts.month, parts.day);
}
