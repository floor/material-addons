// src/components/meter/config.ts

import type { withElement } from "material/core/compose";
import { METER_DEFAULTS } from "./constants";
import type { MeterConfig, MeterData, MeterOptions } from "./types";

export interface MeterSettings {
  data: MeterData;
  options: ResolvedMeterOptions;
  componentName: string;
  className?: string | string[];
}

export interface ResolvedMeterOptions {
  min: number;
  max: number;
  low?: number;
  high?: number;
  optimum?: number;
  unit?: string;
  formatValue?: (value: number) => string;
  title?: string;
  summary?: string;
  ariaLabel: string;
}

const finite = (value: unknown): number | null => {
  if (value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/** A finite reading, or null for a missing or invalid one. */
export function normalizeData(data: MeterData | undefined): MeterData {
  return { value: finite(data?.value) };
}

export function resolveOptions(patched: MeterOptions = {}, base?: ResolvedMeterOptions): ResolvedMeterOptions {
  const previous = base ?? {
    min: METER_DEFAULTS.MIN,
    max: METER_DEFAULTS.MAX,
    ariaLabel: METER_DEFAULTS.ARIA_LABEL,
  };
  let min = patched.min === undefined ? previous.min : finite(patched.min);
  let max = patched.max === undefined ? previous.max : finite(patched.max);
  // A degenerate or reversed range falls back to 0–100 rather than an
  // inverted or empty native meter.
  if (min === null || max === null || max <= min) {
    min = METER_DEFAULTS.MIN;
    max = METER_DEFAULTS.MAX;
  }
  const lowBound = min as number;
  const highBound = max as number;
  const low = patched.low === undefined ? previous.low : finite(patched.low);
  const high = patched.high === undefined ? previous.high : finite(patched.high);
  const optimum = patched.optimum === undefined ? previous.optimum : finite(patched.optimum);
  let bandLow = low == null ? undefined : clamp(low, lowBound, highBound);
  let bandHigh = high == null ? undefined : clamp(high, lowBound, highBound);
  // The native meter expects low at or below high; swap a reversed pair.
  if (bandLow !== undefined && bandHigh !== undefined && bandLow > bandHigh) {
    [bandLow, bandHigh] = [bandHigh, bandLow];
  }
  return {
    min,
    max,
    low: bandLow,
    high: bandHigh,
    optimum: optimum == null ? undefined : clamp(optimum, lowBound, highBound),
    unit: patched.unit === undefined ? previous.unit : patched.unit || undefined,
    formatValue: patched.formatValue ?? previous.formatValue,
    title: patched.title === undefined ? previous.title : patched.title || undefined,
    summary: patched.summary === undefined ? previous.summary : patched.summary || undefined,
    ariaLabel: patched.ariaLabel === undefined ? previous.ariaLabel : String(patched.ariaLabel) || METER_DEFAULTS.ARIA_LABEL,
  };
}

export function createSettings(config: MeterConfig = {}): MeterSettings {
  return {
    data: normalizeData(config.data),
    options: resolveOptions(config.options),
    componentName: METER_DEFAULTS.COMPONENT_NAME,
    className: config.className ?? config.class,
  };
}

export const getElementConfig = (settings: MeterSettings): Parameters<typeof withElement>[0] => ({
  tag: "div",
  componentName: settings.componentName,
  className: [
    "mtrl-meter",
    settings.className,
  ].flat().filter((name): name is string => typeof name === "string" && name.length > 0),
});
