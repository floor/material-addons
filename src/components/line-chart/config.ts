// src/components/line-chart/config.ts

import type { withElement } from "material/core/compose";
import { LINE_CHART_DEFAULTS, LINE_CHART_PREFIX } from "./constants";
import type {
  LineChartConfig,
  LineChartData,
  LineChartOptions,
  LineChartPoint,
  LineChartSeries,
  LineChartX,
  LineChartXScale,
} from "./types";

export interface LineChartSettings {
  data: LineChartData;
  options: ResolvedLineChartOptions;
  componentName: string;
  className?: string | string[];
  onPointFocus?: LineChartConfig["onPointFocus"];
  onPointActivate?: LineChartConfig["onPointActivate"];
  on?: LineChartConfig["on"];
}

export interface ResolvedLineChartOptions {
  area: boolean;
  xScale?: LineChartXScale;
  title?: string;
  summary?: string;
  ariaLabel: string;
  unit?: string;
  formatValue?: (value: number) => string;
  formatX?: (value: LineChartX) => string;
  legend: boolean;
  table: boolean;
  xAxisLabel?: string;
  valueAxisLabel?: string;
  height: number;
  minTickSpacing: number;
  includeZero: boolean;
  domain?: readonly [number, number];
}

const isDateValue = (value: unknown): value is Date =>
  value instanceof Date || Object.prototype.toString.call(value) === "[object Date]";

const validX = (value: unknown): LineChartX | null => {
  if (typeof value === "string") return value === "" ? null : value;
  if (isDateValue(value)) return Number.isFinite(new Date(value as Date).getTime()) ? value : null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  return null;
};

/** A stable key for an x value: ISO for a Date, the string form otherwise. */
export function xKey(value: LineChartX): string {
  if (isDateValue(value)) return new Date(value as Date).toISOString();
  return String(value);
}

/** The numeric position an x value sorts at: epoch ms for a Date, the number otherwise. */
export function xNumber(value: LineChartX): number {
  if (isDateValue(value)) return new Date(value as Date).getTime();
  if (typeof value === "number") return value;
  return Number.NaN;
}

const finiteValue = (value: unknown): number | null => {
  if (value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

/**
 * Keeps the series and points that carry a stable series id and a valid x,
 * and every finite y or null. A point without an id gets the deterministic
 * `x:seriesId` fallback, so navigation and focus stay addressable.
 */
export function normalizeData(data: LineChartData | undefined): LineChartData {
  const input: readonly LineChartSeries[] = Array.isArray(data?.series) ? data.series : [];
  const series = input
    .filter((entry) => entry && typeof entry.id === "string" && entry.id !== "" && Array.isArray(entry.points))
    .map((entry) => ({
      id: entry.id,
      label: entry.label,
      points: entry.points
        .map((point): LineChartPoint | null => {
          if (!point) return null;
          const x = validX(point.x);
          if (x === null) return null;
          return {
            id: typeof point.id === "string" && point.id !== "" ? point.id : `${xKey(x)}:${entry.id}`,
            x,
            y: finiteValue(point.y),
            label: point.label,
            unit: typeof point.unit === "string" && point.unit !== "" ? point.unit : undefined,
          };
        })
        .filter((point): point is LineChartPoint => point !== null),
    }));
  const categories = Array.isArray(data?.categories)
    ? data!.categories.filter((category): category is string => typeof category === "string")
    : undefined;
  return { series, categories };
}

/** The x scale the chart draws: the declared one, else the first point's kind. */
export function inferXScale(data: LineChartData): LineChartXScale {
  for (const series of data.series) {
    for (const point of series.points) {
      if (isDateValue(point.x)) return "time";
      if (typeof point.x === "number") return "linear";
      return "category";
    }
  }
  return "category";
}

/**
 * The x values the chart draws, in drawing order: category keys in declared
 * or first-seen order, or numeric and time values ascending.
 */
export function xValues(data: LineChartData, scale: LineChartXScale): LineChartX[] {
  if (scale === "category") {
    const values: string[] = [];
    const add = (value: string): void => {
      if (!values.includes(value)) values.push(value);
    };
    if (data.categories) data.categories.forEach(add);
    for (const series of data.series) {
      for (const point of series.points) {
        if (typeof point.x === "string") add(point.x);
      }
    }
    return values;
  }
  const seen = new Map<string, LineChartX>();
  for (const series of data.series) {
    for (const point of series.points) {
      const key = xKey(point.x);
      if (!seen.has(key)) seen.set(key, point.x);
    }
  }
  return [...seen.values()].sort((a, b) => xNumber(a) - xNumber(b));
}

export function resolveOptions(patched: LineChartOptions = {}, base?: ResolvedLineChartOptions): ResolvedLineChartOptions {
  const previous = base ?? {
    area: LINE_CHART_DEFAULTS.AREA,
    ariaLabel: LINE_CHART_DEFAULTS.ARIA_LABEL,
    legend: LINE_CHART_DEFAULTS.LEGEND,
    table: LINE_CHART_DEFAULTS.TABLE,
    height: LINE_CHART_DEFAULTS.HEIGHT,
    minTickSpacing: LINE_CHART_DEFAULTS.MIN_TICK_SPACING,
    includeZero: LINE_CHART_DEFAULTS.INCLUDE_ZERO,
  };
  const domain = patched.domain === undefined
    ? previous.domain
    : (Array.isArray(patched.domain) && patched.domain.length === 2 && patched.domain.every((value) => Number.isFinite(value))
      ? [patched.domain[0], patched.domain[1]] as const
      : undefined);
  const validScale = (value: unknown): LineChartXScale | undefined =>
    value === "category" || value === "linear" || value === "time" ? value : undefined;
  return {
    area: patched.area === undefined ? previous.area : patched.area === true,
    xScale: patched.xScale === undefined ? previous.xScale : validScale(patched.xScale),
    title: patched.title === undefined ? previous.title : patched.title || undefined,
    summary: patched.summary === undefined ? previous.summary : patched.summary || undefined,
    ariaLabel: patched.ariaLabel === undefined ? previous.ariaLabel : String(patched.ariaLabel) || LINE_CHART_DEFAULTS.ARIA_LABEL,
    unit: patched.unit === undefined ? previous.unit : patched.unit || undefined,
    formatValue: patched.formatValue ?? previous.formatValue,
    formatX: patched.formatX ?? previous.formatX,
    legend: patched.legend === undefined ? previous.legend : patched.legend !== false,
    table: patched.table === undefined ? previous.table : patched.table !== false,
    xAxisLabel: patched.xAxisLabel === undefined ? previous.xAxisLabel : patched.xAxisLabel || undefined,
    valueAxisLabel: patched.valueAxisLabel === undefined ? previous.valueAxisLabel : patched.valueAxisLabel || undefined,
    height: patched.height === undefined
      ? previous.height
      : (Number.isFinite(Number(patched.height)) && Number(patched.height) > 0 ? Number(patched.height) : previous.height),
    minTickSpacing: patched.minTickSpacing === undefined
      ? previous.minTickSpacing
      : (Number.isFinite(Number(patched.minTickSpacing)) && Number(patched.minTickSpacing) > 0
        ? Number(patched.minTickSpacing)
        : previous.minTickSpacing),
    includeZero: patched.includeZero === undefined ? previous.includeZero : patched.includeZero !== false,
    domain,
  };
}

export function createSettings(config: LineChartConfig = {}): LineChartSettings {
  return {
    data: normalizeData(config.data),
    options: resolveOptions(config.options),
    componentName: LINE_CHART_DEFAULTS.COMPONENT_NAME,
    className: config.className ?? config.class,
    onPointFocus: config.onPointFocus,
    onPointActivate: config.onPointActivate,
    on: config.on,
  };
}

export const getElementConfig = (settings: LineChartSettings): Parameters<typeof withElement>[0] => ({
  tag: "div",
  componentName: settings.componentName,
  className: [
    `${LINE_CHART_PREFIX}-chart`,
    `${LINE_CHART_PREFIX}-${LINE_CHART_DEFAULTS.COMPONENT_NAME}`,
    settings.className,
  ].flat().filter((name): name is string => typeof name === "string" && name.length > 0),
});
