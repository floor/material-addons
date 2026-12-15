// src/components/event-calendar/types.ts

import type { BaseConfig } from "material/core/compose";

/** The calendar views in version 1: a month grid and a chronological agenda. */
export type EventCalendarView = "month" | "agenda";

/** A timed event boundary: a Date, epoch milliseconds, or an ISO 8601 timestamp string carrying an explicit offset (`Z` or `±HH:MM`). Offset-free strings are rejected so placement never depends on the host zone. */
export type EventCalendarInstant = Date | number | string;

/** A plain calendar date key in `YYYY-MM-DD` form. */
export type EventCalendarDateKey = string;

/** An anchor date: a `YYYY-MM-DD` date key, a Date or epoch milliseconds, or an offset-bearing ISO 8601 timestamp string resolved in the display time zone. */
export type EventCalendarDateInput = string | Date | number;

interface EventCalendarEventBase {
  /** Stable id used as the key for activation and focus preservation. */
  id: string;
  /** Visible event title. */
  title: string;
  /** Optional supporting text shown in the agenda. */
  description?: string;
}

/** A timed event with inclusive start and exclusive end instants. */
export interface EventCalendarTimedEvent extends EventCalendarEventBase {
  allDay?: false;
  /** Inclusive start instant. Timestamp strings must carry an explicit offset (`Z` or `±HH:MM`). */
  start: EventCalendarInstant;
  /** Exclusive end instant; must be later than `start`. Timestamp strings must carry an explicit offset. */
  end: EventCalendarInstant;
}

/** An all-day event with inclusive start date and exclusive end date keys. */
export interface EventCalendarAllDayEvent extends EventCalendarEventBase {
  allDay: true;
  /** Inclusive start date key (`YYYY-MM-DD`). */
  start: EventCalendarDateKey;
  /** Exclusive end date key (`YYYY-MM-DD`); must be later than `start`. */
  end: EventCalendarDateKey;
}

/** One calendar event: timed instants or an all-day date range. */
export type EventCalendarEvent = EventCalendarTimedEvent | EventCalendarAllDayEvent;

/** The event list the caller supplies. Invalid or duplicate-id events are dropped. */
export interface EventCalendarData {
  events: readonly EventCalendarEvent[];
}

/** A visible range: inclusive start instant and exclusive end instant. */
export interface EventCalendarRange {
  start: Date;
  end: Date;
}

/** The view, anchor date and visible range the calendar currently shows. */
export interface EventCalendarVisibleRange extends EventCalendarRange {
  view: EventCalendarView;
  /** Anchor date key in the display time zone. */
  date: EventCalendarDateKey;
}

/** What prompted a navigation proposal. */
export type EventCalendarNavigationReason = "previous" | "next" | "today" | "view" | "date";

/**
 * A proposal the user made through navigation, a view control or a month
 * day cell. The calendar is controlled: it stays as supplied until the caller
 * commits the proposed view/date with `update` or `setOptions`.
 */
export interface EventCalendarRangeChangeEvent extends EventCalendarVisibleRange {
  reason: EventCalendarNavigationReason;
}

/** A keyed event activation from a click or keyboard activation. */
export interface EventCalendarEventActivateEvent {
  id: string;
  /** A snapshot of the activated event with normalized ISO/date-key boundaries. */
  event: EventCalendarEvent;
  source: "pointer" | "keyboard";
}

/** Event subscriptions for the event calendar. */
export interface EventCalendarEvents {
  rangechange: (event: EventCalendarRangeChangeEvent) => void;
  eventactivate: (event: EventCalendarEventActivateEvent) => void;
}

/** Options for the event calendar. All display and range formatting uses these. */
export interface EventCalendarOptions {
  /** Visible view: `"month"` or `"agenda"`. @default "month" */
  view?: EventCalendarView;
  /** Anchor date for the visible range. A string date key, Date or timestamp; resolved in the display time zone. @default today in the display time zone */
  date?: EventCalendarDateInput;
  /** Explicit IANA display time zone for timed events, day boundaries and "today". An unusable zone falls back to `"UTC"`. @default "UTC" */
  timeZone?: string;
  /** BCP 47 locale tag or fallback list. `null` or omission uses the runtime locale. @default runtime locale */
  locale?: string | readonly string[] | null;
  /** First column of the week: 0 Sunday through 6 Saturday. @default 0 */
  firstDayOfWeek?: number;
  /** Number of days in the agenda range starting at the anchor date; a positive integer. @default 30 */
  agendaDays?: number;
  /** Accessible name for the calendar region. @default "Event calendar" */
  ariaLabel?: string;
}

/** Configuration for `createEventCalendar`. Every field is optional. */
export interface EventCalendarConfig extends BaseConfig {
  /** Events to display. The caller owns the data and commits updates with `setData`/`update`. @default { events: [] } */
  data?: EventCalendarData;
  /** Initial view, anchor date, display time zone, locale, week start and region label. @default all EventCalendarOptions defaults */
  options?: EventCalendarOptions;
  /** Extra classes on the calendar root. A string or a list of class names. @default none */
  class?: string | string[];
  /** Alias of `class`. @default none */
  className?: string | string[];
  /** Shorthand for `on("rangechange", handler)`: a proposed controlled navigation or range request. @default none */
  onRangeChange?: EventCalendarEvents["rangechange"];
  /** Shorthand for `on("eventactivate", handler)`: a keyed event activation. @default none */
  onEventActivate?: EventCalendarEvents["eventactivate"];
  /** Shorthand map for the same event subscriptions; handlers share one registration with the single-event options. @default none */
  on?: Partial<EventCalendarEvents>;
}

/** The public event calendar API. */
export interface EventCalendarComponent {
  /** The calendar's root element. */
  element: HTMLElement;
  /** Replaces supplied data and patches supplied options; emits no events. */
  update: (next: { data?: EventCalendarData; options?: EventCalendarOptions }) => EventCalendarComponent;
  setData: (data: EventCalendarData) => EventCalendarComponent;
  setOptions: (options: EventCalendarOptions) => EventCalendarComponent;
  /** A snapshot of the current normalized event data. */
  getData: () => EventCalendarData;
  /** A snapshot of the resolved options, including defaults and the normalized date key. */
  getOptions: () => EventCalendarOptions;
  /** The visible range and anchor for the current controlled view/date. */
  getRange: () => EventCalendarVisibleRange;
  on: <K extends keyof EventCalendarEvents>(event: K, handler: EventCalendarEvents[K]) => EventCalendarComponent;
  off: <K extends keyof EventCalendarEvents>(event: K, handler: EventCalendarEvents[K]) => EventCalendarComponent;
  destroy: () => void;
}
