// src/components/pie-chart/config.ts

import type { withElement } from "material/core/compose";
import { PIE_CHART_DEFAULTS, PIE_CHART_PREFIX } from "./constants";
import type { PieChartConfig, PieChartData, PieChartOptions, PieChartSlice } from "./types";

export interface PieChartSettings {
  data: PieChartData;
  options: ResolvedPieChartOptions;
  componentName: string;
  className?: string | string[];
  onPointFocus?: PieChartConfig["onPointFocus"];
  onPointActivate?: PieChartConfig["onPointActivate"];
  on?: PieChartConfig["on"];
}

export interface ResolvedPieChartOptions {
  doughnut: boolean;
  innerRadius: number;
  title?: string;
  summary?: string;
  ariaLabel: string;
  unit?: string;
  formatValue?: (value: number) => string;
  legend: boolean;
  table: boolean;
  height: number;
}

/** A finite, nonnegative value; anything else reads as 0 and stays in the data. */
const shareValue = (value: unknown): number => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
};

/** Keeps the slices that carry a stable id, with every value finite and nonnegative. */
export function normalizeData(data: PieChartData | undefined): PieChartData {
  const input: readonly PieChartSlice[] = Array.isArray(data?.slices) ? data.slices : [];
  const slices = input
    .filter((slice) => slice && typeof slice.id === "string" && slice.id !== "")
    .map((slice) => ({
      id: slice.id,
      label: typeof slice.label === "string" && slice.label !== "" ? slice.label : undefined,
      value: shareValue(slice.value),
      unit: typeof slice.unit === "string" && slice.unit !== "" ? slice.unit : undefined,
    }));
  return { slices };
}

/** The sum the slices share; 0 when there is nothing to draw. */
export function totalOf(data: PieChartData): number {
  return data.slices.reduce((sum, slice) => sum + slice.value, 0);
}

export function resolveOptions(patched: PieChartOptions = {}, base?: ResolvedPieChartOptions): ResolvedPieChartOptions {
  const previous = base ?? {
    doughnut: PIE_CHART_DEFAULTS.DOUGHNUT,
    innerRadius: PIE_CHART_DEFAULTS.INNER_RADIUS,
    ariaLabel: PIE_CHART_DEFAULTS.ARIA_LABEL,
    legend: PIE_CHART_DEFAULTS.LEGEND,
    table: PIE_CHART_DEFAULTS.TABLE,
    height: PIE_CHART_DEFAULTS.HEIGHT,
  };
  const fraction = (value: unknown, fallback: number): number => {
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 ? Math.min(0.95, number) : fallback;
  };
  return {
    doughnut: patched.doughnut === undefined ? previous.doughnut : patched.doughnut === true,
    innerRadius: patched.innerRadius === undefined ? previous.innerRadius : fraction(patched.innerRadius, previous.innerRadius),
    title: patched.title === undefined ? previous.title : patched.title || undefined,
    summary: patched.summary === undefined ? previous.summary : patched.summary || undefined,
    ariaLabel: patched.ariaLabel === undefined ? previous.ariaLabel : String(patched.ariaLabel) || PIE_CHART_DEFAULTS.ARIA_LABEL,
    unit: patched.unit === undefined ? previous.unit : patched.unit || undefined,
    formatValue: patched.formatValue ?? previous.formatValue,
    legend: patched.legend === undefined ? previous.legend : patched.legend !== false,
    table: patched.table === undefined ? previous.table : patched.table !== false,
    height: patched.height === undefined
      ? previous.height
      : (Number.isFinite(Number(patched.height)) && Number(patched.height) > 0 ? Number(patched.height) : previous.height),
  };
}

export function createSettings(config: PieChartConfig = {}): PieChartSettings {
  return {
    data: normalizeData(config.data),
    options: resolveOptions(config.options),
    componentName: PIE_CHART_DEFAULTS.COMPONENT_NAME,
    className: config.className ?? config.class,
    onPointFocus: config.onPointFocus,
    onPointActivate: config.onPointActivate,
    on: config.on,
  };
}

export const getElementConfig = (settings: PieChartSettings): Parameters<typeof withElement>[0] => ({
  tag: "div",
  componentName: settings.componentName,
  className: [
    `${PIE_CHART_PREFIX}-chart`,
    `${PIE_CHART_PREFIX}-${PIE_CHART_DEFAULTS.COMPONENT_NAME}`,
    settings.className,
  ].flat().filter((name): name is string => typeof name === "string" && name.length > 0),
});
