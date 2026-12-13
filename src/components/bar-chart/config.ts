// src/components/bar-chart/config.ts

import type { withElement } from "material/core/compose";
import { BAR_CHART_CLASSES, BAR_CHART_DEFAULTS, BAR_CHART_PREFIX } from "./constants";
import type { BarChartConfig, BarChartData, BarChartOptions, BarChartOrientation, BarChartSeries } from "./types";

export interface BarChartSettings {
  data: BarChartData;
  options: ResolvedBarChartOptions;
  componentName: string;
  className?: string | string[];
  onPointFocus?: BarChartConfig["onPointFocus"];
  onPointActivate?: BarChartConfig["onPointActivate"];
  on?: BarChartConfig["on"];
}

export interface ResolvedBarChartOptions {
  orientation: BarChartOrientation;
  stacked: boolean;
  title?: string;
  summary?: string;
  ariaLabel: string;
  unit?: string;
  formatValue?: (value: number) => string;
  legend: boolean;
  table: boolean;
  categoryAxisLabel?: string;
  valueAxisLabel?: string;
  height: number;
  minTickSpacing: number;
  includeZero: boolean;
  domain?: readonly [number, number];
}

const orientation = (value: unknown): BarChartOrientation =>
  value === "horizontal" ? "horizontal" : BAR_CHART_DEFAULTS.ORIENTATION;

const positive = (value: unknown, fallback: number): number => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
};

const finiteValue = (value: unknown): number | null => {
  if (value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

/**
 * Keeps the series and points that carry a stable series id and a category,
 * and every finite value or null. A point without an id gets the deterministic
 * `category:seriesId` fallback, so navigation and focus stay addressable.
 */
export function normalizeData(data: BarChartData | undefined): BarChartData {
  const input: readonly BarChartSeries[] = Array.isArray(data?.series) ? data.series : [];
  const series = input
    .filter((entry) => entry && typeof entry.id === "string" && entry.id !== "" && Array.isArray(entry.points))
    .map((entry) => ({
      id: entry.id,
      label: entry.label,
      points: entry.points
        .filter((point) => point && typeof point.category === "string")
        .map((point) => ({
          id: typeof point.id === "string" && point.id !== "" ? point.id : `${point.category}:${entry.id}`,
          category: point.category,
          value: finiteValue(point.value),
          label: point.label,
          unit: typeof point.unit === "string" && point.unit !== "" ? point.unit : undefined,
        })),
    }));
  const categories = Array.isArray(data?.categories)
    ? data!.categories.filter((category): category is string => typeof category === "string")
    : undefined;
  return { series, categories };
}

/** The category order the chart draws: declared first, then first seen. */
export function orderedCategories(data: BarChartData): string[] {
  const order: string[] = [];
  const add = (category: string): void => {
    if (!order.includes(category)) order.push(category);
  };
  if (data.categories) data.categories.forEach(add);
  for (const entry of data.series) for (const point of entry.points) add(point.category);
  return order;
}

export function resolveOptions(patched: BarChartOptions = {}, base?: ResolvedBarChartOptions): ResolvedBarChartOptions {
  const previous = base ?? {
    orientation: BAR_CHART_DEFAULTS.ORIENTATION as BarChartOrientation,
    stacked: BAR_CHART_DEFAULTS.STACKED,
    ariaLabel: BAR_CHART_DEFAULTS.ARIA_LABEL,
    legend: BAR_CHART_DEFAULTS.LEGEND,
    table: BAR_CHART_DEFAULTS.TABLE,
    height: BAR_CHART_DEFAULTS.HEIGHT,
    minTickSpacing: BAR_CHART_DEFAULTS.MIN_TICK_SPACING,
    includeZero: BAR_CHART_DEFAULTS.INCLUDE_ZERO,
  };
  const domain = patched.domain === undefined
    ? previous.domain
    : (Array.isArray(patched.domain) && patched.domain.length === 2 && patched.domain.every((value) => Number.isFinite(value))
      ? [patched.domain[0], patched.domain[1]] as const
      : undefined);
  return {
    orientation: patched.orientation === undefined ? previous.orientation : orientation(patched.orientation),
    stacked: patched.stacked === undefined ? previous.stacked : patched.stacked === true,
    title: patched.title === undefined ? previous.title : patched.title || undefined,
    summary: patched.summary === undefined ? previous.summary : patched.summary || undefined,
    ariaLabel: patched.ariaLabel === undefined ? previous.ariaLabel : String(patched.ariaLabel) || BAR_CHART_DEFAULTS.ARIA_LABEL,
    unit: patched.unit === undefined ? previous.unit : patched.unit || undefined,
    formatValue: patched.formatValue ?? previous.formatValue,
    legend: patched.legend === undefined ? previous.legend : patched.legend !== false,
    table: patched.table === undefined ? previous.table : patched.table !== false,
    categoryAxisLabel: patched.categoryAxisLabel === undefined ? previous.categoryAxisLabel : patched.categoryAxisLabel || undefined,
    valueAxisLabel: patched.valueAxisLabel === undefined ? previous.valueAxisLabel : patched.valueAxisLabel || undefined,
    height: patched.height === undefined ? previous.height : positive(patched.height, previous.height),
    minTickSpacing: patched.minTickSpacing === undefined
      ? previous.minTickSpacing
      : positive(patched.minTickSpacing, previous.minTickSpacing),
    includeZero: patched.includeZero === undefined ? previous.includeZero : patched.includeZero !== false,
    domain,
  };
}

export function createSettings(config: BarChartConfig = {}): BarChartSettings {
  return {
    data: normalizeData(config.data),
    options: resolveOptions(config.options),
    componentName: BAR_CHART_DEFAULTS.COMPONENT_NAME,
    className: config.className ?? config.class,
    onPointFocus: config.onPointFocus,
    onPointActivate: config.onPointActivate,
    on: config.on,
  };
}

export const getElementConfig = (settings: BarChartSettings): Parameters<typeof withElement>[0] => ({
  tag: "div",
  componentName: settings.componentName,
  className: [
    `${BAR_CHART_PREFIX}-chart`,
    `${BAR_CHART_PREFIX}-${BAR_CHART_CLASSES.ROOT}`,
    settings.className,
  ].flat().filter((name): name is string => typeof name === "string" && name.length > 0),
});
