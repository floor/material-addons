// src/components/chart/constants.ts

export const CHART_PREFIX = "mtrl";

export const CHART_COMPONENT = "chart";

export const CHART_EVENTS = {
  POINT_FOCUS: "pointfocus",
  POINT_ACTIVATE: "pointactivate",
} as const;

export const CHART_CLASSES = {
  ROOT: "mtrl-chart",
  TITLE: "mtrl-chart__title",
  SUMMARY: "mtrl-chart__summary",
  FIGURE: "mtrl-chart__figure",
  PLOT: "mtrl-chart__plot",
  MARKS: "mtrl-chart__marks",
  FOCUS: "mtrl-chart__focus",
} as const;

export const BAR_DEFAULTS = {
  ORIENTATION: "vertical" as const,
  STACKED: false,
  INCLUDE_ZERO: true,
  HEIGHT: 280,
  MIN_TICK_SPACING: 48,
  LEGEND: true,
  TABLE: true,
  ARIA_LABEL: "Bar chart",
  MARGIN: { top: 16, right: 12, bottom: 32, left: 48 },
} as const;

export const BAR_MODIFIERS = {
  HORIZONTAL: "mtrl-bar-chart--horizontal",
  STACKED: "mtrl-bar-chart--stacked",
} as const;
