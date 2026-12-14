// src/components/time-text/constants.ts

export const TIME_TEXT_DEFAULTS = {
  COMPONENT_NAME: "time-text",
} as const;

export const TIME_TEXT_FORMAT = {
  hour: "numeric",
  minute: "2-digit",
} as const;

export const TIME_TEXT_HOUR_CYCLES = ["h11", "h12", "h23", "h24"] as const;

export const MINUTE_MS = 60_000;
