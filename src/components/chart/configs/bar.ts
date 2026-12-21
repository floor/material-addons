// src/components/chart/configs/bar.ts
// Moved unchanged from src/components/bar-chart/config.ts.

import type { BarData, BarOptions, BarOrientation, BarResolvedOptions, BarSeries } from "../types";

const orientation = (value: unknown): BarOrientation =>
  value === "horizontal" ? "horizontal" : "vertical";

const positive = (value: unknown, fallback: number): number => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
};

const finiteValue = (value: unknown): number | null => {
  if (value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

export function normalizeData(data: BarData | undefined): BarData {
  const input: readonly BarSeries[] = Array.isArray(data?.series) ? data.series : [];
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

export function orderedCategories(data: BarData): string[] {
  const order: string[] = [];
  const add = (category: string): void => {
    if (!order.includes(category)) order.push(category);
  };
  if (data.categories) data.categories.forEach(add);
  for (const entry of data.series) for (const point of entry.points) add(point.category);
  return order;
}

export function resolveOptions(patched: BarOptions = {}, base?: BarResolvedOptions): BarResolvedOptions {
  const previous = base ?? {
    orientation: "vertical" as BarOrientation,
    stacked: false,
    ariaLabel: "Bar chart",
    legend: true,
    table: true,
    height: 280,
    minTickSpacing: 44,
    includeZero: true,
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
    ariaLabel: patched.ariaLabel === undefined ? previous.ariaLabel : String(patched.ariaLabel) || "Bar chart",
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
