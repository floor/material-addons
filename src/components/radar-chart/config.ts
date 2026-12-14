// src/components/radar-chart/config.ts

import type { withElement } from "material/core/compose";
import { RADAR_CHART_DEFAULTS, RADAR_CHART_PREFIX } from "./constants";
import type { RadarChartConfig, RadarChartOptions, RadarData, RadarSeries } from "./types";

export interface RadarChartSettings {
  data: RadarData;
  options: ResolvedRadarChartOptions;
  componentName: string;
  className?: string | string[];
  onPointFocus?: RadarChartConfig["onPointFocus"];
  onPointActivate?: RadarChartConfig["onPointActivate"];
  on?: RadarChartConfig["on"];
}

export interface ResolvedRadarChartOptions {
  title?: string;
  summary?: string;
  ariaLabel: string;
  unit?: string;
  formatValue?: (value: number) => string;
  legend: boolean;
  table: boolean;
  height: number;
  minTickSpacing: number;
  min: number;
  max?: number;
}

const finite = (value: unknown): number | null => {
  if (value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

/**
 * Keeps the series that carry a stable id and their values keyed by dimension,
 * with every finite value or null. Dimensions are declared or discovered in
 * first-seen order.
 */
export function normalizeData(data: RadarData | undefined): RadarData {
  const input: readonly RadarSeries[] = Array.isArray(data?.series) ? data.series : [];
  const series = input
    .filter((series) => series && typeof series.id === "string" && series.id !== "" && series.values && typeof series.values === "object")
    .map((series) => {
      const values: Record<string, number | null> = {};
      for (const [dimension, value] of Object.entries(series.values)) {
        if (typeof dimension === "string" && dimension !== "") values[dimension] = finite(value);
      }
      return { id: series.id, label: series.label, values };
    });
  const dimensions = Array.isArray(data?.dimensions)
    ? data!.dimensions.filter((dimension): dimension is string => typeof dimension === "string" && dimension !== "")
    : undefined;
  return { dimensions, series };
}

export function resolveOptions(patched: RadarChartOptions = {}, base?: ResolvedRadarChartOptions): ResolvedRadarChartOptions {
  const previous = base ?? {
    ariaLabel: RADAR_CHART_DEFAULTS.ARIA_LABEL,
    legend: RADAR_CHART_DEFAULTS.LEGEND,
    table: RADAR_CHART_DEFAULTS.TABLE,
    height: RADAR_CHART_DEFAULTS.HEIGHT,
    minTickSpacing: RADAR_CHART_DEFAULTS.MIN_TICK_SPACING,
    min: 0,
  };
  const min = patched.min === undefined ? previous.min : finite(patched.min);
  const max = patched.max === undefined ? previous.max : finite(patched.max);
  return {
    title: patched.title === undefined ? previous.title : patched.title || undefined,
    summary: patched.summary === undefined ? previous.summary : patched.summary || undefined,
    ariaLabel: patched.ariaLabel === undefined ? previous.ariaLabel : String(patched.ariaLabel) || RADAR_CHART_DEFAULTS.ARIA_LABEL,
    unit: patched.unit === undefined ? previous.unit : patched.unit || undefined,
    formatValue: patched.formatValue ?? previous.formatValue,
    legend: patched.legend === undefined ? previous.legend : patched.legend !== false,
    table: patched.table === undefined ? previous.table : patched.table !== false,
    height: patched.height === undefined
      ? previous.height
      : (Number.isFinite(Number(patched.height)) && Number(patched.height) > 0 ? Number(patched.height) : previous.height),
    minTickSpacing: patched.minTickSpacing === undefined
      ? previous.minTickSpacing
      : (Number.isFinite(Number(patched.minTickSpacing)) && Number(patched.minTickSpacing) > 0
        ? Number(patched.minTickSpacing)
        : previous.minTickSpacing),
    min: min ?? previous.min,
    max: max ?? previous.max,
  };
}

export function createSettings(config: RadarChartConfig = {}): RadarChartSettings {
  return {
    data: normalizeData(config.data),
    options: resolveOptions(config.options),
    componentName: RADAR_CHART_DEFAULTS.COMPONENT_NAME,
    className: config.className ?? config.class,
    onPointFocus: config.onPointFocus,
    onPointActivate: config.onPointActivate,
    on: config.on,
  };
}

export const getElementConfig = (settings: RadarChartSettings): Parameters<typeof withElement>[0] => ({
  tag: "div",
  componentName: settings.componentName,
  className: [
    `${RADAR_CHART_PREFIX}-chart`,
    `${RADAR_CHART_PREFIX}-${RADAR_CHART_DEFAULTS.COMPONENT_NAME}`,
    settings.className,
  ].flat().filter((name): name is string => typeof name === "string" && name.length > 0),
});
