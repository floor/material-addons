// src/components/gauge/constants.ts

export const GAUGE_PREFIX = "mtrl";

export const GAUGE_DEFAULTS = {
  MIN: 0,
  MAX: 100,
  HEIGHT: 200,
  MARGIN: { top: 8, right: 8, bottom: 8, left: 8 },
  ARIA_LABEL: "Gauge",
  START_ANGLE: 2.356194490192345, // 0.75 pi
  END_ANGLE: 7.0685834705770345, // 2.25 pi
  COMPONENT_NAME: "gauge",
} as const;
