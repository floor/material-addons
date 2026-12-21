// src/components/chart/configs/gauge.ts
//
// Unchanged data and option normalisers for the gauge chart type.

import type { GaugeData, GaugeOptions, GaugeResolvedOptions } from "../types";

export const GAUGE_DEFAULTS = {
  MIN: 0,
  MAX: 100,
  HEIGHT: 200,
  MARGIN: { top: 8, right: 8, bottom: 8, left: 8 },
  ARIA_LABEL: "Gauge",
  // Numeric literals for 0.75 * Math.PI and 2.25 * Math.PI so esbuild can
  // tree-shake GAUGE_DEFAULTS out of non-gauge chart bundles.
  START_ANGLE: 2.356194490192345,
  END_ANGLE: 7.0685834705770345,
  COMPONENT_NAME: "gauge",
} as const;

const finite = (value: unknown): number | null => {
  if (value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

/** A finite reading, or null for a missing or invalid one. */
export function normalizeData(data: GaugeData | undefined): GaugeData {
  return { value: finite(data?.value) };
}

export function resolveOptions(patched: GaugeOptions = {}, base?: GaugeResolvedOptions): GaugeResolvedOptions {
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
