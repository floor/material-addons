import { defineElement, type DefineOptions, type ElementInstance, type ElementSpec } from "material/elements";
import { createEventCalendar } from "../components/event-calendar";
import type {
  EventCalendarComponent,
  EventCalendarConfig,
  EventCalendarData,
  EventCalendarEventActivateEvent,
  EventCalendarOptions,
  EventCalendarRangeChangeEvent,
  EventCalendarView,
  EventCalendarVisibleRange,
} from "../components/event-calendar/types";

const spec = {
  name: "event-calendar",
  ssr: false,
  create: (config: Record<string, unknown>) => createEventCalendar(config as EventCalendarConfig),
  styles: ["event-calendar"],
  hostStyles: ":host{display:block}",
  config: (host: HTMLElement) => {
    const options: EventCalendarOptions = {};
    const view = host.getAttribute("view");
    if (view === "month" || view === "agenda") options.view = view;
    const date = host.getAttribute("date");
    if (date) options.date = date;
    const timeZone = host.getAttribute("time-zone");
    if (timeZone) options.timeZone = timeZone;
    const locale = host.getAttribute("locale");
    if (locale) options.locale = locale;
    const firstDayOfWeek = host.getAttribute("first-day-of-week");
    if (firstDayOfWeek !== null && firstDayOfWeek.trim() !== "") options.firstDayOfWeek = Number(firstDayOfWeek);
    const agendaDays = host.getAttribute("agenda-days");
    if (agendaDays !== null && agendaDays.trim() !== "") options.agendaDays = Number(agendaDays);
    const ariaLabel = host.getAttribute("aria-label");
    if (ariaLabel) options.ariaLabel = ariaLabel;
    return { data: { events: [] }, options };
  },
  attributes: {
    view: {
      type: "string",
      update: (c: EventCalendarComponent, value: unknown) =>
        c.setOptions({ view: value === null ? "month" : (String(value) as EventCalendarView) }),
    },
    date: {
      type: "string",
      update: (c: EventCalendarComponent, value: unknown) =>
        c.setOptions({ date: value === null ? new Date() : String(value) }),
    },
    "time-zone": {
      type: "string",
      update: (c: EventCalendarComponent, value: unknown) =>
        c.setOptions({ timeZone: value === null ? "UTC" : String(value) }),
    },
    locale: {
      type: "string",
      update: (c: EventCalendarComponent, value: unknown) =>
        c.setOptions({ locale: value === null ? null : String(value) }),
    },
    "first-day-of-week": {
      type: "number",
      update: (c: EventCalendarComponent, value: unknown) =>
        c.setOptions({ firstDayOfWeek: typeof value === "number" ? value : 0 }),
    },
    "agenda-days": {
      type: "number",
      update: (c: EventCalendarComponent, value: unknown) =>
        c.setOptions({ agendaDays: typeof value === "number" ? value : 30 }),
    },
    "aria-label": {
      type: "string",
      update: (c: EventCalendarComponent, value: unknown) =>
        c.setOptions({ ariaLabel: value === null ? "Event calendar" : String(value) }),
    },
  },
  properties: {
    data: {
      get: (c: EventCalendarComponent) => c.getData(),
      set: (c: EventCalendarComponent, value: unknown) => c.setData(value as EventCalendarData),
      config: "data",
    },
    options: {
      get: (c: EventCalendarComponent) => c.getOptions(),
      set: (c: EventCalendarComponent, value: unknown) => c.setOptions(value as EventCalendarOptions),
      config: "options",
    },
  },
  methods: ["update", "setData", "setOptions", "getData", "getOptions", "getRange"] as const,
  events: {
    rangechange: {},
    eventactivate: {},
  },
} satisfies ElementSpec<EventCalendarComponent>;

export type EventCalendarSpec = typeof spec;
export type EventCalendarElementEventMap = {
  rangechange: CustomEvent<EventCalendarRangeChangeEvent>;
  eventactivate: CustomEvent<EventCalendarEventActivateEvent>;
};
export const eventCalendarElementEventNames = Object.keys(spec.events) as (keyof EventCalendarElementEventMap)[];

export interface EventCalendarElement extends ElementInstance<EventCalendarSpec, EventCalendarComponent> {
  data: EventCalendarData;
  options: EventCalendarOptions;
  getRange: () => EventCalendarVisibleRange;
  addEventListener<K extends keyof EventCalendarElementEventMap>(
    type: K,
    listener: (this: EventCalendarElement, event: EventCalendarElementEventMap[K]) => void,
    options?: boolean | AddEventListenerOptions,
  ): void;
  addEventListener<K extends keyof HTMLElementEventMap>(
    type: K,
    listener: (this: EventCalendarElement, event: HTMLElementEventMap[K]) => void,
    options?: boolean | AddEventListenerOptions,
  ): void;
  addEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ): void;
  removeEventListener<K extends keyof EventCalendarElementEventMap>(
    type: K,
    listener: (this: EventCalendarElement, event: EventCalendarElementEventMap[K]) => void,
    options?: boolean | EventListenerOptions,
  ): void;
  removeEventListener<K extends keyof HTMLElementEventMap>(
    type: K,
    listener: (this: EventCalendarElement, event: HTMLElementEventMap[K]) => void,
    options?: boolean | EventListenerOptions,
  ): void;
  removeEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | EventListenerOptions,
  ): void;
}

declare global {
  interface HTMLElementTagNameMap { "m-event-calendar": EventCalendarElement }
}

export const eventCalendarElement = defineElement<EventCalendarComponent>(spec);

export function defineEventCalendar(options: DefineOptions = {}): string {
  return eventCalendarElement.define(options);
}
