// src/components/chart/configs/radar.ts
// Moved unchanged from src/components/radar-chart/config.ts.

import type { RadarData, RadarOptions, RadarResolvedOptions, RadarSeries } from "../types";

const finite = (value: unknown): number | null => {
  if (value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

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

export function resolveOptions(patched: RadarOptions = {}, base?: RadarResolvedOptions): RadarResolvedOptions {
  const previous = base ?? {
    ariaLabel: "Radar chart",
    legend: true,
    table: true,
    height: 320,
    minTickSpacing: 44,
    min: 0,
  };
  const min = patched.min === undefined ? previous.min : finite(patched.min);
  const max = patched.max === undefined ? previous.max : finite(patched.max);
  return {
    title: patched.title === undefined ? previous.title : patched.title || undefined,
    summary: patched.summary === undefined ? previous.summary : patched.summary || undefined,
    ariaLabel: patched.ariaLabel === undefined ? previous.ariaLabel : String(patched.ariaLabel) || "Radar chart",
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
