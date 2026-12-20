// src/components/paginator/index.ts

/**
 * Paginator module: a small standalone pager with a range look and a dots
 * look. The barrel exports the factory and its public types; the constants
 * live on `material-addons/components/paginator/constants`.
 *
 * @module components/paginator
 */

export { default as createPaginator } from "./paginator";
export type {
  PaginatorBeforeChangeEvent,
  PaginatorChangeEvent,
  PaginatorComponent,
  PaginatorConfig,
  PaginatorEvents,
  PaginatorLook,
  PaginatorRange,
} from "./types";
