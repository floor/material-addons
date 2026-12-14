// src/components/gauge/constants.ts

export const GAUGE_PREFIX = "mtrl";

export const GAUGE_DEFAULTS = {
  MIN: 0,
  MAX: 100,
  HEIGHT: 200,
  MARGIN: { top: 8, right: 8, bottom: 8, left: 8 },
  ARIA_LABEL: "Gauge",
  START_ANGLE: Math.PI * 0.75,
  END_ANGLE: Math.PI * 2.25,
  COMPONENT_NAME: "gauge",
} as const;
