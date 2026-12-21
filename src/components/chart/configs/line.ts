// src/components/chart/configs/line.ts
// Moved unchanged from src/components/line-chart/config.ts.

import type {
  LineData,
  LineOptions,
  LinePoint,
  LineResolvedOptions,
  LineSeries,
  LineX,
  LineXScale,
} from "../types";

const isDateValue = (value: unknown): value is Date =>
  value instanceof Date || Object.prototype.toString.call(value) === "[object Date]";

const validX = (value: unknown): LineX | null => {
  if (typeof value === "string") return value === "" ? null : value;
  if (isDateValue(value)) return Number.isFinite(new Date(value as Date).getTime()) ? value : null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  return null;
};

export function xKey(value: LineX): string {
  if (isDateValue(value)) return new Date(value as Date).toISOString();
  return String(value);
}

export function xNumber(value: LineX): number {
  if (isDateValue(value)) return new Date(value as Date).getTime();
  if (typeof value === "number") return value;
  return Number.NaN;
}

const finiteValue = (value: unknown): number | null => {
  if (value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

export function normalizeData(data: LineData | undefined): LineData {
  const input: readonly LineSeries[] = Array.isArray(data?.series) ? data.series : [];
  const series = input
    .filter((entry) => entry && typeof entry.id === "string" && entry.id !== "" && Array.isArray(entry.points))
    .map((entry) => ({
      id: entry.id,
      label: entry.label,
      points: entry.points
        .map((point): LinePoint | null => {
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
        .filter((point): point is LinePoint => point !== null),
    }));
  const categories = Array.isArray(data?.categories)
    ? data!.categories.filter((category): category is string => typeof category === "string")
    : undefined;
  return { series, categories };
}

export function inferXScale(data: LineData): LineXScale {
  for (const series of data.series) {
    for (const point of series.points) {
      if (isDateValue(point.x)) return "time";
      if (typeof point.x === "number") return "linear";
      return "category";
    }
  }
  return "category";
}

export function xValues(data: LineData, scale: LineXScale): LineX[] {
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
  const seen = new Map<string, LineX>();
  for (const series of data.series) {
    for (const point of series.points) {
      const key = xKey(point.x);
      if (!seen.has(key)) seen.set(key, point.x);
    }
  }
  return [...seen.values()].sort((a, b) => xNumber(a) - xNumber(b));
}

export function resolveOptions(patched: LineOptions = {}, base?: LineResolvedOptions): LineResolvedOptions {
  const previous = base ?? {
    area: false,
    ariaLabel: "Line chart",
    legend: true,
    table: true,
    height: 280,
    minTickSpacing: 44,
    includeZero: false,
  };
  const domain = patched.domain === undefined
    ? previous.domain
    : (Array.isArray(patched.domain) && patched.domain.length === 2 && patched.domain.every((value) => Number.isFinite(value))
      ? [patched.domain[0], patched.domain[1]] as const
      : undefined);
  const validScale = (value: unknown): LineXScale | undefined =>
    value === "category" || value === "linear" || value === "time" ? value : undefined;
  return {
    area: patched.area === undefined ? previous.area : patched.area === true,
    xScale: patched.xScale === undefined ? previous.xScale : validScale(patched.xScale),
    title: patched.title === undefined ? previous.title : patched.title || undefined,
    summary: patched.summary === undefined ? previous.summary : patched.summary || undefined,
    ariaLabel: patched.ariaLabel === undefined ? previous.ariaLabel : String(patched.ariaLabel) || "Line chart",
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
