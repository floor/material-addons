// src/components/gauge/config.ts

import type { withElement } from "material/core/compose";
import { GAUGE_DEFAULTS, GAUGE_PREFIX } from "./constants";
import type { GaugeConfig, GaugeData, GaugeOptions } from "./types";

export interface GaugeSettings {
  data: GaugeData;
  options: ResolvedGaugeOptions;
  componentName: string;
  className?: string | string[];
}

export interface ResolvedGaugeOptions {
  min: number;
  max: number;
  unit?: string;
  formatValue?: (value: number) => string;
  title?: string;
  summary?: string;
  ariaLabel: string;
  thresholds: readonly number[];
  height: number;
}

const finite = (value: unknown): number | null => {
  if (value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

/** A finite reading, or null for a missing or invalid one. */
export function normalizeData(data: GaugeData | undefined): GaugeData {
  return { value: finite(data?.value) };
}

export function resolveOptions(patched: GaugeOptions = {}, base?: ResolvedGaugeOptions): ResolvedGaugeOptions {
  const previous = base ?? {
    min: GAUGE_DEFAULTS.MIN,
    max: GAUGE_DEFAULTS.MAX,
    ariaLabel: GAUGE_DEFAULTS.ARIA_LABEL,
    thresholds: [],
    height: GAUGE_DEFAULTS.HEIGHT,
  };
  let min = patched.min === undefined ? previous.min : finite(patched.min);
  let max = patched.max === undefined ? previous.max : finite(patched.max);
  // Explicit bounds: a reversed or degenerate range falls back to 0–100 rather
  // than drawing an inverted or empty scale.
  if (min === null || max === null || max <= min) {
    min = GAUGE_DEFAULTS.MIN;
    max = GAUGE_DEFAULTS.MAX;
  }
  const low = min as number;
  const high = max as number;
  const thresholds = patched.thresholds === undefined
    ? previous.thresholds
    : (Array.isArray(patched.thresholds)
      ? [...new Set(patched.thresholds.map((value) => finite(value)))]
        .filter((value): value is number => value !== null && value >= low && value <= high)
        .sort((a, b) => a - b)
      : []);
  return {
    min: min as number,
    max: max as number,
    unit: patched.unit === undefined ? previous.unit : patched.unit || undefined,
    formatValue: patched.formatValue ?? previous.formatValue,
    title: patched.title === undefined ? previous.title : patched.title || undefined,
    summary: patched.summary === undefined ? previous.summary : patched.summary || undefined,
    ariaLabel: patched.ariaLabel === undefined ? previous.ariaLabel : String(patched.ariaLabel) || GAUGE_DEFAULTS.ARIA_LABEL,
    thresholds,
    height: patched.height === undefined
      ? previous.height
      : (Number.isFinite(Number(patched.height)) && Number(patched.height) > 0 ? Number(patched.height) : previous.height),
  };
}

export function createSettings(config: GaugeConfig = {}): GaugeSettings {
  return {
    data: normalizeData(config.data),
    options: resolveOptions(config.options),
    componentName: GAUGE_DEFAULTS.COMPONENT_NAME,
    className: config.className ?? config.class,
  };
}

export const getElementConfig = (settings: GaugeSettings): Parameters<typeof withElement>[0] => ({
  tag: "div",
  componentName: settings.componentName,
  className: [
    `${GAUGE_PREFIX}-chart`,
    `${GAUGE_PREFIX}-${GAUGE_DEFAULTS.COMPONENT_NAME}`,
    settings.className,
  ].flat().filter((name): name is string => typeof name === "string" && name.length > 0),
});
