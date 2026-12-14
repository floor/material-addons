// src/components/sparkline/constants.ts

export const SPARKLINE_PREFIX = "mtrl";

export const SPARKLINE_EVENTS = {
  POINT_FOCUS: "pointfocus",
  POINT_ACTIVATE: "pointactivate",
} as const;

export const SPARKLINE_DEFAULTS = {
  AREA: false,
  TABLE: true,
  INCLUDE_ZERO: false,
  HEIGHT: 48,
  MARGIN: { top: 6, right: 6, bottom: 6, left: 6 },
  ARIA_LABEL: "Sparkline",
  COMPONENT_NAME: "sparkline",
} as const;
