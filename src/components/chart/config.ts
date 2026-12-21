// src/components/chart/config.ts

import type { AnyChartType } from "./types";

export const positive = (value: unknown, fallback: number): number => {
  const n = value === undefined || value === null ? Number.NaN : Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export const finiteValue = (value: unknown): number | null => {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

export const getChartElementConfig = (type: AnyChartType, extraClass?: string) => ({
  tag: "section",
  prefix: "mtrl",
  componentName: "chart",
  className: extraClass ? `${type.className} ${extraClass}` : type.className,
  attributes: { role: "region" },
});
