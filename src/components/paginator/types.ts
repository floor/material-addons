// src/components/paginator/types.ts

import type { SelectComponent } from "material/components/select";

/** The paginator's two layouts. */
export type PaginatorLook = "range" | "dots";

/** The slice the paginator describes: the rows of one page within a total. */
export interface PaginatorRange {
  start: number;
  end: number;
  total: number;
  page: number;
  pageSize: number;
}

/** The vetoable proposal a user interaction makes, before the model commits. */
export interface PaginatorBeforeChangeEvent {
  page: number;
  pageSize: number;
  previousPage: number;
  previousPageSize: number;
  preventDefault: () => void;
  readonly defaultPrevented: boolean;
}

/** The committed model after a user interaction. */
export interface PaginatorChangeEvent {
  page: number;
  pageSize: number;
  previousPage: number;
  previousPageSize: number;
}

export interface PaginatorEvents {
  beforechange: (event: PaginatorBeforeChangeEvent) => void;
  change: (event: PaginatorChangeEvent) => void;
}

export interface PaginatorConfig {
  /** `"range"` shows the items-per-page select and the range; `"dots"` shows page dots. */
  look?: PaginatorLook;
  /** Current page, 1-based. Clamped into 1..pageCount. */
  page?: number;
  /** Rows in one page. Silent writes clamp the page, they do not reset it. */
  pageSize?: number;
  /** Options in the items-per-page select. */
  pageSizes?: number[];
  /** Full item count, not the count on this page. */
  total?: number;
  /** The most dots the dots look draws before it slides a window around the current page. */
  maxDots?: number;
  disabled?: boolean;
  /** The landmark label. Default `Pagination`. */
  ariaLabel?: string;
  /** The items-per-page label text. Default `Items per page`. */
  pageSizeLabel?: string;
  prevLabel?: string;
  nextLabel?: string;
  /** Accessible name for a page dot. Default `Page ${page}`. */
  pageLabel?: (page: number) => string;
  /** The range text. Default `${start}–${end} of ${total}`. */
  formatRange?: (range: PaginatorRange) => string;
  /** The shared class hook */
  class?: string;
  componentName?: string;
  onBeforeChange?: PaginatorEvents["beforechange"];
  onChange?: PaginatorEvents["change"];
  on?: Partial<PaginatorEvents>;
}

export interface PaginatorComponent {
  element: HTMLElement;
  /** The items-per-page select in the range look; undefined for dots. */
  select?: SelectComponent;
  /** The live range line in the range look; undefined for dots. */
  range?: HTMLElement;
  getPage: () => number;
  setPage: (page: number) => PaginatorComponent;
  getPageSize: () => number;
  setPageSize: (pageSize: number) => PaginatorComponent;
  getPageSizes: () => number[];
  setPageSizes: (pageSizes: number[]) => PaginatorComponent;
  getTotal: () => number;
  setTotal: (total: number) => PaginatorComponent;
  getPageCount: () => number;
  getRange: () => PaginatorRange;
  /** The guarded move: emits beforechange, then change when it commits. */
  goTo: (page: number) => boolean;
  enable: () => PaginatorComponent;
  disable: () => PaginatorComponent;
  isDisabled: () => boolean;
  on: <K extends keyof PaginatorEvents>(event: K, handler: PaginatorEvents[K]) => PaginatorComponent;
  off: <K extends keyof PaginatorEvents>(event: K, handler: PaginatorEvents[K]) => PaginatorComponent;
  destroy: () => void;
}
