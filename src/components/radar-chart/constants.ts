// src/components/radar-chart/constants.ts

export const RADAR_CHART_PREFIX = "mtrl";

export const RADAR_CHART_EVENTS = {
  POINT_FOCUS: "pointfocus",
  POINT_ACTIVATE: "pointactivate",
} as const;

export const RADAR_CHART_DEFAULTS = {
  LEGEND: true,
  TABLE: true,
  HEIGHT: 320,
  MIN_TICK_SPACING: 44,
  MARGIN: { top: 32, right: 32, bottom: 32, left: 32 },
  RINGS: 4,
  ARIA_LABEL: "Radar chart",
  COMPONENT_NAME: "radar-chart",
} as const;
