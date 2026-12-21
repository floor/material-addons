// src/components/chart/configs/scatter.ts
// Moved unchanged from src/components/scatter-chart/config.ts.

import type { ScatterData, ScatterOptions, ScatterPoint, ScatterResolvedOptions, ScatterSeries } from "../types";

const finite = (value: unknown): number | null => {
  if (value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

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
          const x = finite(point.x);
          if (x === null) return null;
          return {
            id: typeof point.id === "string" && point.id !== "" ? point.id : `${series.id}:${index}`,
            x,
            y: finite(point.y),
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

export function resolveOptions(patched: ScatterOptions = {}, base?: ScatterResolvedOptions): ScatterResolvedOptions {
  const previous = base ?? {
    ariaLabel: "Scatter chart",
    legend: true,
    table: true,
    height: 280,
    minTickSpacing: 44,
    includeZero: false,
  };
  return {
    title: patched.title === undefined ? previous.title : patched.title || undefined,
    summary: patched.summary === undefined ? previous.summary : patched.summary || undefined,
    ariaLabel: patched.ariaLabel === undefined ? previous.ariaLabel : String(patched.ariaLabel) || "Scatter chart",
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
