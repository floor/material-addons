// src/components/chart/config.ts

import { CHART_COMPONENT, CHART_PREFIX } from "./constants";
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

export const getChartElementConfig = (type: AnyChartType, extraClass?: string | string[]) => ({
  tag: "div",
  prefix: CHART_PREFIX,
  componentName: CHART_COMPONENT,
  className: [type.className, type.legacyClassName, extraClass]
    .flat()
    .filter((name): name is string => typeof name === "string" && name.length > 0),
});
