// src/components/scatter-chart/constants.ts

export const SCATTER_CHART_PREFIX = "mtrl";

export const SCATTER_CHART_EVENTS = {
  POINT_FOCUS: "pointfocus",
  POINT_ACTIVATE: "pointactivate",
} as const;

export const SCATTER_CHART_DEFAULTS = {
  LEGEND: true,
  TABLE: true,
  INCLUDE_ZERO: false,
  HEIGHT: 280,
  MIN_TICK_SPACING: 44,
  MARGIN: { top: 16, right: 12, bottom: 32, left: 48 },
  ARIA_LABEL: "Scatter chart",
  COMPONENT_NAME: "scatter-chart",
} as const;
