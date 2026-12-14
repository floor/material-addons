// src/components/timeline/config.ts

import type { withElement } from "material/core/compose";
import { TIMELINE_DEFAULTS } from "./constants";
import type { TimelineConfig, TimelineData, TimelineDate, TimelineEvent, TimelineOptions, TimelineOrder } from "./types";

/** An event whose date has been parsed and validated. */
export type NormalizedTimelineEvent = Omit<TimelineEvent, "date"> & { date: Date };
export type NormalizedTimelineData = { events: NormalizedTimelineEvent[] };

export interface TimelineSettings {
  data: NormalizedTimelineData;
  options: ResolvedTimelineOptions;
  componentName: string;
  className?: string | string[];
}

export interface ResolvedTimelineOptions {
  title?: string;
  summary?: string;
  ariaLabel: string;
  locale?: string;
  dateTimeFormat?: Intl.DateTimeFormatOptions;
  order: TimelineOrder;
}

const isDate = (value: unknown): value is Date =>
  value instanceof Date || Object.prototype.toString.call(value) === "[object Date]";

const toDate = (value: TimelineDate | undefined): Date | null => {
  if (isDate(value)) return Number.isFinite(value.getTime()) ? value : null;
  if (typeof value === "number") {
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? date : null;
  }
  if (typeof value === "string" && value !== "") {
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? date : null;
  }
  return null;
};

const isContent = (value: unknown): value is string | Node =>
  typeof value === "string" || (typeof value === "object" && value !== null && "nodeType" in value);

/**
 * Keeps the events that carry a stable id and a valid date, with the date
 * normalized to a Date and the caller's content preserved. Invalid dates drop
 * the event rather than leaving it unorderable.
 */
export function normalizeData(data: TimelineData | undefined): NormalizedTimelineData {
  const input: readonly TimelineEvent[] = Array.isArray(data?.events) ? data.events : [];
  const events = input
    .filter((event) => event && typeof event.id === "string" && event.id !== "")
    .map((event) => ({ event, date: toDate(event.date) }))
    .filter((entry): entry is { event: TimelineEvent; date: Date } => entry.date !== null)
    .map(({ event, date }) => ({
      id: event.id,
      date,
      content: isContent(event.content) ? event.content : undefined,
    }));
  return { events };
}

export function resolveOptions(patched: TimelineOptions = {}, base?: ResolvedTimelineOptions): ResolvedTimelineOptions {
  const previous = base ?? {
    ariaLabel: TIMELINE_DEFAULTS.ARIA_LABEL,
    order: TIMELINE_DEFAULTS.ORDER as TimelineOrder,
  };
  const order = patched.order === undefined
    ? previous.order
    : (patched.order === "descending" ? "descending" : "ascending");
  return {
    title: patched.title === undefined ? previous.title : patched.title || undefined,
    summary: patched.summary === undefined ? previous.summary : patched.summary || undefined,
    ariaLabel: patched.ariaLabel === undefined ? previous.ariaLabel : String(patched.ariaLabel) || TIMELINE_DEFAULTS.ARIA_LABEL,
    locale: patched.locale === undefined ? previous.locale : patched.locale || undefined,
    dateTimeFormat: patched.dateTimeFormat === undefined
      ? previous.dateTimeFormat
      : (patched.dateTimeFormat && typeof patched.dateTimeFormat === "object" ? { ...patched.dateTimeFormat } : undefined),
    order,
  };
}

export function createSettings(config: TimelineConfig = {}): TimelineSettings {
  return {
    data: normalizeData(config.data),
    options: resolveOptions(config.options),
    componentName: TIMELINE_DEFAULTS.COMPONENT_NAME,
    className: config.className ?? config.class,
  };
}

export const getElementConfig = (settings: TimelineSettings): Parameters<typeof withElement>[0] => ({
  tag: "div",
  componentName: settings.componentName,
  className: [
    "mtrl-timeline",
    settings.className,
  ].flat().filter((name): name is string => typeof name === "string" && name.length > 0),
});
