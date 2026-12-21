// src/components/paginator/constants.ts

export const PAGINATOR_EVENTS = {
  BEFORE_CHANGE: "beforechange",
  CHANGE: "change",
} as const;

/** BEM names without the prefix */
export const PAGINATOR_CLASSES = {
  ROOT: "paginator",
  LOOK_RANGE: "paginator--range",
  LOOK_DOTS: "paginator--dots",
  PAGE_SIZE: "paginator__page-size",
  SELECT: "paginator__select",
  RANGE: "paginator__range",
  BUTTON: "paginator__button",
  BUTTON_PREV: "paginator__button--prev",
  BUTTON_NEXT: "paginator__button--next",
  DOTS: "paginator__dots",
  DOT: "paginator__dot",
  DOT_MARK: "paginator__dot-mark",
  DOT_CURRENT: "paginator__dot--current",
  DOT_SMALL: "paginator__dot--small",
} as const;

export const PAGINATOR_MODIFIERS = {
  DISABLED: "paginator--disabled",
} as const;

export const PAGINATOR_DEFAULTS = {
  LOOK: "range",
  PAGE: 1,
  PAGE_SIZE: 25,
  PAGE_SIZES: [10, 25, 50, 100],
  TOTAL: 0,
  MAX_DOTS: 7,
  DISABLED: false,
  ARIA_LABEL: "Pagination",
  PAGE_SIZE_LABEL: "Items per page",
  PREV_LABEL: "Previous page",
  NEXT_LABEL: "Next page",
  COMPONENT_NAME: "paginator",
  PREFIX: "mtrl",
} as const;

/** Inline fallbacks, used when the icon registry has no entry */
export const PAGINATOR_ICONS = {
  "chevron-left": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z"/></svg>',
  "chevron-right": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.59 16.59 13.17 12 8.59 7.41 10 6l6 6-6 6z"/></svg>',
} as const;

export type PaginatorIconName = keyof typeof PAGINATOR_ICONS;
