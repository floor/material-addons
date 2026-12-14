// src/components/timeline/constants.ts

export const TIMELINE_DEFAULTS = {
  ORDER: "ascending",
  ARIA_LABEL: "Timeline",
  COMPONENT_NAME: "timeline",
} as const;

export const TIMELINE_DATE_FORMAT: Intl.DateTimeFormatOptions = {
  dateStyle: "medium",
  timeStyle: "short",
};

export const TIMELINE_LIST_CLASS = "mtrl-timeline__list";
