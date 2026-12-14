// src/components/scatter-chart/config.ts

import type { withElement } from "material/core/compose";
import { SCATTER_CHART_DEFAULTS, SCATTER_CHART_PREFIX } from "./constants";
import type { ScatterChartConfig, ScatterChartOptions, ScatterData, ScatterPoint, ScatterSeries } from "./types";

export interface ScatterChartSettings {
  data: ScatterData;
  options: ResolvedScatterChartOptions;
  componentName: string;
  className?: string | string[];
  onPointFocus?: ScatterChartConfig["onPointFocus"];
  onPointActivate?: ScatterChartConfig["onPointActivate"];
  on?: ScatterChartConfig["on"];
}

export interface ResolvedScatterChartOptions {
  title?: string;
  summary?: string;
  ariaLabel: string;
  unit?: string;
  formatValue?: (value: number) => string;
  formatX?: (value: number) => string;
  legend: boolean;
  table: boolean;
  xAxisLabel?: string;
  valueAxisLabel?: string;
  height: number;
  minTickSpacing: number;
  includeZero: boolean;
  domain?: readonly [number, number];
  xDomain?: readonly [number, number];
}

const finiteY = (value: unknown): number | null => {
  if (value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

const finiteX = (value: unknown): number | null => {
  if (value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

/**
 * Keeps the series and points that carry a stable series id and a finite x,
 * with every finite y or null. A point without an id gets the deterministic
 * `seriesId:index` fallback, so navigation and focus stay addressable.
 */
export function normalizeData(data: ScatterData | undefined): ScatterData {
  const input: readonly ScatterSeries[] = Array.isArray(data?.series) ? data.series : [];
  const series = input
    .filter((series) => series && typeof series.id === "string" && series.id !== "" && Array.isArray(series.points))
    .map((series) => ({
      id: series.id,
      label: series.label,
      points: series.points
        .map((point, index): ScatterPoint | null => {
          if (!point) return null;
          const x = finiteX(point.x);
          if (x === null) return null;
          return {
            id: typeof point.id === "string" && point.id !== "" ? point.id : `${series.id}:${index}`,
            x,
            y: finiteY(point.y),
            label: typeof point.label === "string" && point.label !== "" ? point.label : undefined,
            unit: typeof point.unit === "string" && point.unit !== "" ? point.unit : undefined,
          };
        })
        .filter((point): point is ScatterPoint => point !== null),
    }));
  return { series };
}

const domainPair = (value: unknown): readonly [number, number] | undefined => {
  if (!Array.isArray(value) || value.length !== 2 || !value.every((entry) => Number.isFinite(Number(entry)))) {
    return undefined;
  }
  return [Number(value[0]), Number(value[1])] as const;
};

export function resolveOptions(patched: ScatterChartOptions = {}, base?: ResolvedScatterChartOptions): ResolvedScatterChartOptions {
  const previous = base ?? {
    ariaLabel: SCATTER_CHART_DEFAULTS.ARIA_LABEL,
    legend: SCATTER_CHART_DEFAULTS.LEGEND,
    table: SCATTER_CHART_DEFAULTS.TABLE,
    height: SCATTER_CHART_DEFAULTS.HEIGHT,
    minTickSpacing: SCATTER_CHART_DEFAULTS.MIN_TICK_SPACING,
    includeZero: SCATTER_CHART_DEFAULTS.INCLUDE_ZERO,
  };
  return {
    title: patched.title === undefined ? previous.title : patched.title || undefined,
    summary: patched.summary === undefined ? previous.summary : patched.summary || undefined,
    ariaLabel: patched.ariaLabel === undefined ? previous.ariaLabel : String(patched.ariaLabel) || SCATTER_CHART_DEFAULTS.ARIA_LABEL,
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
    domain: patched.domain === undefined ? previous.domain : domainPair(patched.domain),
    xDomain: patched.xDomain === undefined ? previous.xDomain : domainPair(patched.xDomain),
  };
}

export function createSettings(config: ScatterChartConfig = {}): ScatterChartSettings {
  return {
    data: normalizeData(config.data),
    options: resolveOptions(config.options),
    componentName: SCATTER_CHART_DEFAULTS.COMPONENT_NAME,
    className: config.className ?? config.class,
    onPointFocus: config.onPointFocus,
    onPointActivate: config.onPointActivate,
    on: config.on,
  };
}

export const getElementConfig = (settings: ScatterChartSettings): Parameters<typeof withElement>[0] => ({
  tag: "div",
  componentName: settings.componentName,
  className: [
    `${SCATTER_CHART_PREFIX}-chart`,
    `${SCATTER_CHART_PREFIX}-${SCATTER_CHART_DEFAULTS.COMPONENT_NAME}`,
    settings.className,
  ].flat().filter((name): name is string => typeof name === "string" && name.length > 0),
});
