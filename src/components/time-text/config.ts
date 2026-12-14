// src/components/time-text/config.ts

import type { withElement } from "material/core/compose";
import {
  TIME_TEXT_DEFAULTS,
  TIME_TEXT_FORMAT,
  TIME_TEXT_HOUR_CYCLES,
} from "./constants";
import type {
  TimeTextConfig,
  TimeTextHourCycle,
  TimeTextOptions,
} from "./types";

export interface ResolvedTimeTextOptions {
  locale?: string | string[];
  timeZone?: string;
  hourCycle?: TimeTextHourCycle;
}

export interface TimeTextSettings {
  options: ResolvedTimeTextOptions;
  componentName: string;
  className?: string | string[];
}

const text = (value: unknown): string | undefined => {
  if (value === undefined || value === null) return undefined;
  const string = String(value).trim();
  return string === "" ? undefined : string;
};

const normalizeLocale = (value: unknown): string | string[] | undefined => {
  if (value === null || value === undefined) return undefined;
  if (Array.isArray(value)) {
    const list = value.map((entry) => text(entry)).filter((entry): entry is string => entry !== undefined);
    return list.length > 0 ? list : undefined;
  }
  return text(value);
};

const normalizeHourCycle = (value: unknown): TimeTextHourCycle | undefined => {
  if (value === null || value === undefined) return undefined;
  const string = String(value);
  return (TIME_TEXT_HOUR_CYCLES as readonly string[]).includes(string)
    ? (string as TimeTextHourCycle)
    : undefined;
};

export function resolveOptions(
  patched: TimeTextOptions = {},
  base?: ResolvedTimeTextOptions,
): ResolvedTimeTextOptions {
  const previous = base ?? {};
  return {
    locale: patched.locale === undefined ? previous.locale : normalizeLocale(patched.locale),
    timeZone: patched.timeZone === undefined ? previous.timeZone : text(patched.timeZone),
    hourCycle: patched.hourCycle === undefined ? previous.hourCycle : normalizeHourCycle(patched.hourCycle),
  };
}

export function createSettings(config: TimeTextConfig = {}): TimeTextSettings {
  return {
    options: resolveOptions(config.options),
    componentName: TIME_TEXT_DEFAULTS.COMPONENT_NAME,
    className: config.className ?? config.class,
  };
}

/**
 * Builds the formatter. An unusable locale or time zone falls back in order:
 * the locale with no zone, the zone with the runtime locale, then the bare
 * runtime defaults, so a bad tag never breaks the clock.
 */
export function createFormatter(options: ResolvedTimeTextOptions): Intl.DateTimeFormat {
  const locale = Array.isArray(options.locale) ? [...options.locale] : options.locale;
  const timeZone = options.timeZone;
  const hourCycle = options.hourCycle;
  const attempts: Array<{ locale?: string | string[]; timeZone?: string }> = [
    { locale, timeZone },
    { locale, timeZone: undefined },
    { locale: undefined, timeZone },
    { locale: undefined, timeZone: undefined },
  ];
  for (const attempt of attempts) {
    try {
      return new Intl.DateTimeFormat(attempt.locale, {
        ...TIME_TEXT_FORMAT,
        ...(attempt.timeZone ? { timeZone: attempt.timeZone } : {}),
        ...(hourCycle ? { hourCycle } : {}),
      });
    } catch {
      // Try the next fallback.
    }
  }
  return new Intl.DateTimeFormat(undefined, TIME_TEXT_FORMAT);
}

export const getElementConfig = (settings: TimeTextSettings): Parameters<typeof withElement>[0] => ({
  tag: "time",
  componentName: settings.componentName,
  className: [
    "mtrl-time-text",
    settings.className,
  ].flat().filter((name): name is string => typeof name === "string" && name.length > 0),
});
