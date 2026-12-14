// src/components/pie-chart/constants.ts

export const PIE_CHART_PREFIX = "mtrl";

export const PIE_CHART_EVENTS = {
  POINT_FOCUS: "pointfocus",
  POINT_ACTIVATE: "pointactivate",
} as const;

export const PIE_CHART_MODIFIERS = {
  DOUGHNUT: "mtrl-pie-chart--doughnut",
} as const;

export const PIE_CHART_DEFAULTS = {
  DOUGHNUT: false,
  INNER_RADIUS: 0.55,
  LEGEND: true,
  TABLE: true,
  HEIGHT: 280,
  MARGIN: { top: 8, right: 8, bottom: 8, left: 8 },
  ARIA_LABEL: "Pie chart",
  COMPONENT_NAME: "pie-chart",
} as const;
