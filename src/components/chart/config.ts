// src/components/chart/config.ts

import { CHART_COMPONENT, CHART_PREFIX } from "./constants";
import type { AnyChartType } from "./types";

export const positive = (value: unknown, fallback: number): number =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? value : fallback;

export const finiteValue = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

export const getChartElementConfig = (type: AnyChartType, extraClass?: string) => ({
  tag: "section",
  prefix: CHART_PREFIX,
  componentName: CHART_COMPONENT,
  className: [type.className, type.legacyClassName, extraClass].filter(Boolean).join(" ") || undefined,
  attributes: {
    role: "region",
    "aria-label": type.defaults.ariaLabel ?? "Chart",
  },
});
