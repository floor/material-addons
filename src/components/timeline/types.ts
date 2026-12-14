// src/components/timeline/types.ts

import type { BaseConfig } from "material/core/compose";

/** A date the timeline can order: a Date, epoch milliseconds, or a parseable string. */
export type TimelineDate = Date | number | string;

/** One event in the list. `content` is rendered as provided. */
export interface TimelineEvent {
  /** Stable for the lifetime of the list; the DOM key and the visible order key. */
  id: string;
  /** The event time; an invalid date drops the event. */
  date: TimelineDate;
  /** Caller-provided content: a string is text, a Node is appended as-is. */
  content?: string | Node;
}

export interface TimelineData {
  events: readonly TimelineEvent[];
}

export type TimelineOrder = "ascending" | "descending";

export interface TimelineOptions {
  /** Visible title, set in title-small. */
  title?: string;
  /** Concise visible summary of what the list shows. */
  summary?: string;
  /** Accessible name for the list. @default "Timeline" */
  ariaLabel?: string;
  /** Locale for the visible date text; the runtime locale when omitted. */
  locale?: string;
  /** Intl.DateTimeFormat options for the visible date text. */
  dateTimeFormat?: Intl.DateTimeFormatOptions;
  /** Chronological direction of the list. @default "ascending" */
  order?: TimelineOrder;
}

export interface TimelineConfig extends BaseConfig {
  data?: TimelineData;
  options?: TimelineOptions;
  /** Extra classes on the root. A string or a list of class names. */
  class?: string | string[];
  /** Alias of `class`. */
  className?: string | string[];
}

export interface TimelineComponent {
  element: HTMLElement;
  /** Replaces supplied data and patches supplied options. Emits no interaction events. */
  update: (next: { data?: TimelineData; options?: TimelineOptions }) => TimelineComponent;
  setData: (data: TimelineData) => TimelineComponent;
  setOptions: (options: TimelineOptions) => TimelineComponent;
  getData: () => TimelineData;
  getOptions: () => TimelineOptions;
  destroy: () => void;
}
