// src/components/line-chart/constants.ts

export const LINE_CHART_PREFIX = "mtrl";

export const LINE_CHART_EVENTS = {
  POINT_FOCUS: "pointfocus",
  POINT_ACTIVATE: "pointactivate",
} as const;

export const LINE_CHART_CLASSES = {
  ROOT: "line-chart",
} as const;

export const LINE_CHART_MODIFIERS = {
  AREA: "mtrl-line-chart--area",
} as const;

export const LINE_CHART_DEFAULTS = {
  AREA: false,
  LEGEND: true,
  TABLE: true,
  INCLUDE_ZERO: false,
  HEIGHT: 280,
  MIN_TICK_SPACING: 44,
  MARGIN: { top: 16, right: 12, bottom: 32, left: 48 },
  ARIA_LABEL: "Line chart",
  COMPONENT_NAME: "line-chart",
} as const;
