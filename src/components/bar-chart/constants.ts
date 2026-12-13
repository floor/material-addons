// src/components/bar-chart/constants.ts

export const BAR_CHART_PREFIX = "mtrl";

export const BAR_CHART_EVENTS = {
  POINT_FOCUS: "pointfocus",
  POINT_ACTIVATE: "pointactivate",
} as const;

export const BAR_CHART_CLASSES = {
  ROOT: "bar-chart",
  TITLE: "mtrl-chart__title",
  SUMMARY: "mtrl-chart__summary",
  LEGEND: "mtrl-chart__legend",
  FIGURE: "mtrl-chart__figure",
  TOOLTIP: "bar-chart__tooltip",
} as const;

export const BAR_CHART_MODIFIERS = {
  HORIZONTAL: "mtrl-bar-chart--horizontal",
  STACKED: "mtrl-bar-chart--stacked",
} as const;

export const BAR_CHART_DEFAULTS = {
  ORIENTATION: "vertical",
  STACKED: false,
  LEGEND: true,
  TABLE: true,
  INCLUDE_ZERO: true,
  HEIGHT: 280,
  MIN_TICK_SPACING: 44,
  MARGIN: { top: 16, right: 12, bottom: 32, left: 48 },
  ARIA_LABEL: "Bar chart",
  COMPONENT_NAME: "bar-chart",
} as const;
