// src/components/long-list/constants.ts

export const LONG_LIST_DEFAULTS = {
  ARIA_LABEL: "Long list",
  EMPTY_TEXT: "No items",
  COMPONENT_NAME: "long-list",
  HEADING_LEVEL: 3,
  HEIGHT: 360,
  OVERSCAN: 4,
} as const;

/** Row and heading heights in pixels, matching the M3 list overview. */
export const LONG_LIST_METRICS = {
  ROW: 56,
  ROW_TWO_LINE: 72,
  HEADING: 44,
} as const;

/** vlist's generated class prefix: mtrl-long-list__list, ...-viewport, ...-item. */
export const LONG_LIST_CLASS_PREFIX = "mtrl-long-list__list";
