// src/components/long-list/types.ts

import type { BaseConfig } from "material/core/compose";

/** One row in the long list. */
export interface LongListItem {
  /** Stable id for the row; rows without one are dropped. */
  id: string;
  /** The row's primary text (the M3 list headline). */
  headline: string;
  /** Optional supporting text on a second line. */
  supportingText?: string;
  /**
   * Optional section name. A section heading is shown above a row whenever
   * this value starts a new consecutive run of rows with the same section.
   */
  section?: string;
}

export interface LongListData {
  items: LongListItem[];
}

export interface LongListOptions {
  /** Visible title, set in title-small. */
  title?: string;
  /** Concise visible summary of the collection. */
  summary?: string;
  /** Accessible name for the list. @default "Long list" */
  ariaLabel?: string;
  /** Native heading tag level for section headings, clamped to 1–6. @default 3 */
  headingLevel?: number;
  /** Visible height of the scrolling list in pixels. @default 360 */
  height?: number;
}

export interface LongListConfig extends BaseConfig {
  data?: LongListData;
  options?: LongListOptions;
  /** Extra classes on the root. A string or a list of class names. */
  class?: string | string[];
  /** Alias of `class`. */
  className?: string | string[];
}

export interface LongListComponent {
  element: HTMLElement;
  /**
   * Replaces the rows and patches supplied options. Rows are keyed by id, so
   * a focused row stays focused across updates, reorders and scrolling.
   */
  update: (next: { data?: LongListData; options?: LongListOptions }) => LongListComponent;
  setData: (data: LongListData) => LongListComponent;
  setOptions: (options: LongListOptions) => LongListComponent;
  getData: () => LongListData;
  getOptions: () => LongListOptions;
  destroy: () => void;
}
