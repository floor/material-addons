// src/components/chart/configs/sparkline.ts
// Moved unchanged from src/components/sparkline/config.ts.

import type { SparklineData, SparklineOptions, SparklinePoint, SparklineResolvedOptions } from "../types";

const finiteValue = (value: unknown): number | null => {
  if (value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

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

export function resolveOptions(patched: SparklineOptions = {}, base?: SparklineResolvedOptions): SparklineResolvedOptions {
  const previous = base ?? {
    area: false,
    ariaLabel: "Sparkline",
    table: true,
    height: 48,
    includeZero: false,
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
    ariaLabel: patched.ariaLabel === undefined ? previous.ariaLabel : String(patched.ariaLabel) || "Sparkline",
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
