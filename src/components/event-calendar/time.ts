// src/components/event-calendar/time.ts
//
// Calendar date and time-zone arithmetic on platform Intl only. Date keys are
// plain calendar dates handled in UTC arithmetic, so adding a day never shifts
// with DST. Display time zone math formats instants with Intl.DateTimeFormat
// and resolves local day starts (including missing midnights at DST changes).

import type { EventCalendarInstant } from "./types";

export interface CalendarDateParts {
  year: number;
  month: number;
  day: number;
}

export interface ZonedParts extends CalendarDateParts {
  hour: number;
  minute: number;
  second: number;
}

const pad = (value: number, width: number): string => String(value).padStart(width, "0");
export const makeDateKey = (year: number, month: number, day: number): string =>
  `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;

export function parseDateKey(key: string): CalendarDateParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) return null;
  return { year, month, day };
}

export const isValidDateKey = (value: unknown): value is string =>
  typeof value === "string" && parseDateKey(value) !== null;

const utcMidnightMs = (key: string): number => {
  const parts = parseDateKey(key);
  if (!parts) throw new RangeError(`Invalid date key: ${key}`);
  return Date.UTC(parts.year, parts.month - 1, parts.day);
};

export function addDaysKey(key: string, delta: number): string {
  const date = new Date(utcMidnightMs(key) + Math.trunc(delta) * 86_400_000);
  return makeDateKey(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

export function dayOfWeekKey(key: string): number {
  return new Date(utcMidnightMs(key)).getUTCDay();
}

export function startOfWeekKey(key: string, firstDayOfWeek: number): string {
  const delta = (dayOfWeekKey(key) - firstDayOfWeek + 7) % 7;
  return addDaysKey(key, -delta);
}

export function shiftMonthKey(key: string, delta: number): string {
  const parts = parseDateKey(key);
  if (!parts) throw new RangeError(`Invalid date key: ${key}`);
  const shifted = new Date(Date.UTC(parts.year, parts.month - 1 + Math.trunc(delta), 1));
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return makeDateKey(year, month, Math.min(parts.day, lastDay));
}

export function monthKey(key: string): string {
  const parts = parseDateKey(key);
  if (!parts) throw new RangeError(`Invalid date key: ${key}`);
  return `${pad(parts.year, 4)}-${pad(parts.month, 2)}`;
}

/** All visible day keys of the month grid containing the anchor date. */
export function monthGridKeys(anchorKey: string, firstDayOfWeek: number): string[] {
  const parts = parseDateKey(anchorKey);
  if (!parts) throw new RangeError(`Invalid date key: ${anchorKey}`);
  const first = makeDateKey(parts.year, parts.month, 1);
  const lastDate = new Date(Date.UTC(parts.year, parts.month, 0));
  const last = makeDateKey(lastDate.getUTCFullYear(), lastDate.getUTCMonth() + 1, lastDate.getUTCDate());
  const gridStart = startOfWeekKey(first, firstDayOfWeek);
  const lastWeekday = dayOfWeekKey(last);
  const trailing = (firstDayOfWeek + 6 - lastWeekday + 7) % 7;
  const gridEnd = addDaysKey(last, trailing);
  const keys: string[] = [];
  for (let key = gridStart; key <= gridEnd; key = addDaysKey(key, 1)) keys.push(key);
  return keys;
}

const partsFormatters = new Map<string, Intl.DateTimeFormat>();

const partsFormatter = (timeZone: string): Intl.DateTimeFormat => {
  let formatter = partsFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      calendar: "gregory",
      numberingSystem: "latn",
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    partsFormatters.set(timeZone, formatter);
  }
  return formatter;
};

export function zonedParts(ms: number, timeZone: string): ZonedParts {
  const values: Record<string, number> = {};
  for (const part of partsFormatter(timeZone).formatToParts(new Date(ms))) {
    if (part.type !== "literal") values[part.type] = Number(part.value);
  }
  return {
    year: values.year ?? 0,
    month: values.month ?? 1,
    day: values.day ?? 1,
    hour: values.hour ?? 0,
    minute: values.minute ?? 0,
    second: values.second ?? 0,
  };
}

const wallUtcMs = (parts: ZonedParts): number =>
  Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);

/** The zone offset in milliseconds at an instant (local wall time minus UTC). */
function offsetAt(ms: number, timeZone: string): number {
  const wholeSecond = Math.floor(ms / 1000) * 1000;
  return wallUtcMs(zonedParts(wholeSecond, timeZone)) - wholeSecond;
}

export function localDateKey(ms: number, timeZone: string): string {
  const parts = zonedParts(ms, timeZone);
  return makeDateKey(parts.year, parts.month, parts.day);
}

const dayStartCache = new Map<string, number>();

/**
 * The first instant whose local date in `timeZone` is `dayKey`. Around a
 * midnight DST transition the local 00:00 can be missing (the day starts at
 * 01:00) or repeated; scanning outwards from the nearest UTC-midnight estimate
 * finds the earliest minute carrying the date, so [dayStart, nextDayStart) is
 * exactly the local day even when it is 23 or 25 hours long.
 */
export function startOfDayInZone(dayKey: string, timeZone: string): number {
  const cacheKey = `${timeZone}|${dayKey}`;
  const cached = dayStartCache.get(cacheKey);
  if (cached !== undefined) return cached;
  const parts = parseDateKey(dayKey);
  if (!parts) throw new RangeError(`Invalid date key: ${dayKey}`);
  const wall = Date.UTC(parts.year, parts.month - 1, parts.day);
  const approx = wall - offsetAt(wall, timeZone);
  const from = Math.floor((approx - 4 * 3_600_000) / 60_000) * 60_000;
  const to = approx + 4 * 3_600_000;
  for (let ms = from; ms <= to; ms += 60_000) {
    if (localDateKey(ms, timeZone) === dayKey) {
      dayStartCache.set(cacheKey, ms);
      return ms;
    }
  }
  // Fallback for extreme historical offsets; every modern zone lands above.
  dayStartCache.set(cacheKey, approx);
  return approx;
}

export function resolveTimeZone(value: unknown): string {
  if (value === undefined || value === null) return "UTC";
  const zone = String(value).trim();
  if (zone === "" || zone.toLowerCase() === "utc") return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone }).format(new Date(0));
    return zone;
  } catch {
    return "UTC";
  }
}

export function normalizeLocale(value: unknown): string | string[] | undefined {
  if (value === null || value === undefined) return undefined;
  const entries = (Array.isArray(value) ? value : [value])
    .map((entry) => (entry === null || entry === undefined ? "" : String(entry).trim()))
    .filter((entry) => entry.length > 0);
  if (entries.length === 0) return undefined;
  const candidate = Array.isArray(value) ? entries : entries[0];
  try {
    new Intl.DateTimeFormat(candidate);
    return Array.isArray(value) ? entries : entries[0];
  } catch {
    return undefined;
  }
}

const OFFSET_TIMESTAMP =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}:?\d{2})$/;

/**
 * Parses an ISO 8601 timestamp that carries an explicit offset (`Z` or
 * `±HH:MM`). Offset-free date-time strings are rejected because JavaScript
 * would resolve them in the host time zone instead of the display time zone.
 */
function parseOffsetTimestamp(value: string): number | null {
  const match = OFFSET_TIMESTAMP.exec(value.trim());
  if (!match) return null;
  const [, yearText, monthText, dayText, hourText, minuteText, secondText, fractionText, zone] = match;
  if (!parseDateKey(`${yearText}-${monthText}-${dayText}`)) return null;
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const second = secondText === undefined ? 0 : Number(secondText);
  if (hour > 23 || minute > 59 || second > 59) return null;
  const milliseconds = Number(((fractionText ?? "") + "000").slice(0, 3));
  let offsetMs = 0;
  if (zone !== "Z") {
    const sign = zone[0] === "+" ? 1 : -1;
    const digits = zone.slice(1).replace(":", "");
    const offsetHours = Number(digits.slice(0, 2));
    const offsetMinutes = Number(digits.slice(2, 4));
    if (offsetHours > 23 || offsetMinutes > 59) return null;
    offsetMs = sign * (offsetHours * 60 + offsetMinutes) * 60_000;
  }
  const wall = Date.UTC(
    Number(yearText),
    Number(monthText) - 1,
    Number(dayText),
    hour,
    minute,
    second,
    milliseconds,
  );
  const ms = wall - offsetMs;
  return Number.isFinite(ms) ? ms : null;
}

export function toInstantMs(value: EventCalendarInstant): number | null {
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") return parseOffsetTimestamp(value);
  return null;
}

export function resolveDateInput(
  value: unknown,
  timeZone: string,
  nowMs: number = Date.now(),
): string {
  if (value === undefined || value === null || value === "") return localDateKey(nowMs, timeZone);
  if (typeof value === "string" && isValidDateKey(value)) return value;
  if (typeof value === "string" || typeof value === "number" || value instanceof Date) {
    const ms = toInstantMs(value as EventCalendarInstant);
    if (ms !== null) return localDateKey(ms, timeZone);
  }
  return localDateKey(nowMs, timeZone);
}

export interface CalendarFormatting {
  timeZone: string;
  formatMonthYear: (anchorKey: string) => string;
  formatHeadingRange: (startKey: string, endKey: string) => string;
  formatDateLong: (key: string) => string;
  formatDateShort: (key: string) => string;
  formatWeekdayShort: (key: string) => string;
  formatWeekdayLong: (key: string) => string;
  formatDayNumber: (key: string) => string;
  formatTime: (ms: number) => string;
  formatTimeWithZone: (ms: number) => string;
  formatInstantLong: (ms: number) => string;
  formatShortRangeDates: (startKey: string, endKey: string) => string;
  formatMonthRangeLabel: (startKey: string, endKey: string) => string;
}

const utcDate = (key: string): Date => {
  const parts = parseDateKey(key);
  if (!parts) throw new RangeError(`Invalid date key: ${key}`);
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 12));
};

export function createFormatting(locale: string | string[] | undefined, timeZone: string): CalendarFormatting {
  const make = (options: Intl.DateTimeFormatOptions) => {
    try {
      return new Intl.DateTimeFormat(locale, options);
    } catch {
      return new Intl.DateTimeFormat(undefined, options);
    }
  };
  const monthYear = make({ month: "long", year: "numeric", timeZone: "UTC" });
  const dateLong = make({ weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
  const dateShort = make({ month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const rangeShort = make({ month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const weekdayShort = make({ weekday: "short", timeZone: "UTC" });
  const weekdayLong = make({ weekday: "long", timeZone: "UTC" });
  const dayNumber = make({ day: "numeric", timeZone: "UTC" });
  const time = make({ hour: "numeric", minute: "2-digit", timeZone });
  const timeWithZone = make({ hour: "numeric", minute: "2-digit", timeZone, timeZoneName: "short" });
  const instantLong = make({
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
    timeZoneName: "short",
  });
  const formatRange = (formatter: Intl.DateTimeFormat, start: Date, end: Date): string => {
    try {
      if (typeof formatter.formatRange === "function") return formatter.formatRange(start, end);
    } catch {
      // Fall through to explicit ranges when formatRange rejects the range.
    }
    return `${formatter.format(start)} – ${formatter.format(end)}`;
  };
  return {
    timeZone,
    formatMonthYear: (key) => monthYear.format(utcDate(key)),
    formatHeadingRange: (startKey, endKey) => {
      if (startKey === endKey) return rangeShort.format(utcDate(startKey));
      return formatRange(rangeShort, utcDate(startKey), utcDate(endKey));
    },
    formatDateLong: (key) => dateLong.format(utcDate(key)),
    formatDateShort: (key) => dateShort.format(utcDate(key)),
    formatWeekdayShort: (key) => weekdayShort.format(utcDate(key)),
    formatWeekdayLong: (key) => weekdayLong.format(utcDate(key)),
    formatDayNumber: (key) => dayNumber.format(utcDate(key)),
    formatTime: (ms) => time.format(new Date(ms)),
    formatTimeWithZone: (ms) => timeWithZone.format(new Date(ms)),
    formatInstantLong: (ms) => instantLong.format(new Date(ms)),
    formatShortRangeDates: (startKey, endKey) => {
      if (startKey === endKey) return dateShort.format(utcDate(startKey));
      return formatRange(rangeShort, utcDate(startKey), utcDate(endKey));
    },
    formatMonthRangeLabel: (startKey, endKey) => formatRange(rangeShort, utcDate(startKey), utcDate(endKey)),
  };
}
