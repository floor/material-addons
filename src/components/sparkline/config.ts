// src/components/sparkline/config.ts

import type { withElement } from "material/core/compose";
import { SPARKLINE_DEFAULTS, SPARKLINE_PREFIX } from "./constants";
import type { SparklineConfig, SparklineData, SparklineOptions, SparklinePoint } from "./types";

export interface SparklineSettings {
  data: SparklineData;
  options: ResolvedSparklineOptions;
  componentName: string;
  className?: string | string[];
  onPointFocus?: SparklineConfig["onPointFocus"];
  onPointActivate?: SparklineConfig["onPointActivate"];
  on?: SparklineConfig["on"];
}

export interface ResolvedSparklineOptions {
  area: boolean;
  title?: string;
  summary?: string;
  ariaLabel: string;
  unit?: string;
  formatValue?: (value: number) => string;
  table: boolean;
  height: number;
  includeZero: boolean;
  domain?: readonly [number, number];
}

const finiteValue = (value: unknown): number | null => {
  if (value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

/**
 * Keeps every point, with a finite value or null. A point without an id gets
 * the deterministic `point:index` fallback, so navigation and focus stay
 * addressable.
 */
export function normalizeData(data: SparklineData | undefined): SparklineData {
  const input: readonly SparklinePoint[] = Array.isArray(data?.points) ? data.points : [];
  const points = input
    .filter((point) => point && typeof point === "object")
    .map((point, index) => ({
      id: typeof point.id === "string" && point.id !== "" ? point.id : `point:${index}`,
      value: finiteValue(point.value),
      label: typeof point.label === "string" && point.label !== "" ? point.label : undefined,
    }));
  return { points };
}

export function resolveOptions(patched: SparklineOptions = {}, base?: ResolvedSparklineOptions): ResolvedSparklineOptions {
  const previous = base ?? {
    area: SPARKLINE_DEFAULTS.AREA,
    ariaLabel: SPARKLINE_DEFAULTS.ARIA_LABEL,
    table: SPARKLINE_DEFAULTS.TABLE,
    height: SPARKLINE_DEFAULTS.HEIGHT,
    includeZero: SPARKLINE_DEFAULTS.INCLUDE_ZERO,
  };
  const domain = patched.domain === undefined
    ? previous.domain
    : (Array.isArray(patched.domain) && patched.domain.length === 2 && patched.domain.every((value) => Number.isFinite(value))
      ? [patched.domain[0], patched.domain[1]] as const
      : undefined);
  return {
    area: patched.area === undefined ? previous.area : patched.area === true,
    title: patched.title === undefined ? previous.title : patched.title || undefined,
    summary: patched.summary === undefined ? previous.summary : patched.summary || undefined,
    ariaLabel: patched.ariaLabel === undefined ? previous.ariaLabel : String(patched.ariaLabel) || SPARKLINE_DEFAULTS.ARIA_LABEL,
    unit: patched.unit === undefined ? previous.unit : patched.unit || undefined,
    formatValue: patched.formatValue ?? previous.formatValue,
    table: patched.table === undefined ? previous.table : patched.table !== false,
    height: patched.height === undefined
      ? previous.height
      : (Number.isFinite(Number(patched.height)) && Number(patched.height) > 0 ? Number(patched.height) : previous.height),
    includeZero: patched.includeZero === undefined ? previous.includeZero : patched.includeZero !== false,
    domain,
  };
}

export function createSettings(config: SparklineConfig = {}): SparklineSettings {
  return {
    data: normalizeData(config.data),
    options: resolveOptions(config.options),
    componentName: SPARKLINE_DEFAULTS.COMPONENT_NAME,
    className: config.className ?? config.class,
    onPointFocus: config.onPointFocus,
    onPointActivate: config.onPointActivate,
    on: config.on,
  };
}

export const getElementConfig = (settings: SparklineSettings): Parameters<typeof withElement>[0] => ({
  tag: "div",
  componentName: settings.componentName,
  className: [
    `${SPARKLINE_PREFIX}-chart`,
    `${SPARKLINE_PREFIX}-${SPARKLINE_DEFAULTS.COMPONENT_NAME}`,
    settings.className,
  ].flat().filter((name): name is string => typeof name === "string" && name.length > 0),
});
