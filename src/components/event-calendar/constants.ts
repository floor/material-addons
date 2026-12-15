// src/components/event-calendar/constants.ts

import type { EventCalendarView } from "./types";

export const EVENT_CALENDAR_DEFAULTS = {
  COMPONENT_NAME: "event-calendar",
  VIEW: "month" as EventCalendarView,
  TIME_ZONE: "UTC",
  FIRST_DAY_OF_WEEK: 0,
  AGENDA_DAYS: 30,
  ARIA_LABEL: "Event calendar",
} as const;

export const EVENT_CALENDAR_VIEWS: readonly EventCalendarView[] = ["month", "agenda"];

export const EVENT_CALENDAR_EVENTS = {
  RANGE_CHANGE: "rangechange",
  EVENT_ACTIVATE: "eventactivate",
} as const;
