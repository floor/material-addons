// src/components/sparkline/types.ts

import type { BaseConfig } from "material/core/compose";
import type { PointDetail } from "../../core/charts/types";
import type { SPARKLINE_EVENTS } from "./constants";

/** One measurement in the sparkline. `value` null is a gap. */
export interface SparklinePoint {
  /**
   * Stable for the lifetime of the chart; the navigation id and the DOM key.
   * When omitted, `point:index` is the deterministic fallback.
   */
  id?: string;
  /** A finite number, or null for a missing measurement. */
  value: number | null;
  /** Display label for the point; defaults to its one-based position. */
  label?: string;
}

export interface SparklineData {
  points: readonly SparklinePoint[];
}

/** The detail emitted for a focused or activated point. */
export interface SparklinePointDetail extends PointDetail {}

export interface SparklineEvents {
  pointfocus: (detail: SparklinePointDetail) => void;
  pointactivate: (detail: SparklinePointDetail) => void;
}

export interface SparklineOptions {
  /** Fill the region under the line. @default false */
  area?: boolean;
  /** Visible title, set in title-small. */
  title?: string;
  /** Concise visible summary of what the chart shows. */
  summary?: string;
  /** Accessible name when the title is omitted. @default "Sparkline" */
  ariaLabel?: string;
  /** Unit appended to table cells, the tooltip and point details when no `formatValue` is set. */
  unit?: string;
  /** Formats a value for the table and the tooltip; the formatter owns any unit text. */
  formatValue?: (value: number) => string;
  /** Offer the native data table. @default true */
  table?: boolean;
  /** Plot height in pixels; the width follows the container. @default 48 */
  height?: number;
  /** Keep zero in the value domain. @default false */
  includeZero?: boolean;
  /** Explicit value domain [min, max]; overrides the computed one. */
  domain?: readonly [number, number];
}

export interface SparklineConfig extends BaseConfig {
  data?: SparklineData;
  options?: SparklineOptions;
  /** Extra classes on the root. A string or a list of class names. */
  class?: string | string[];
  /** Alias of `class`. */
  className?: string | string[];
  onPointFocus?: (detail: SparklinePointDetail) => void;
  onPointActivate?: (detail: SparklinePointDetail) => void;
  on?: Partial<SparklineEvents>;
}

export type SparklineEventName = (typeof SPARKLINE_EVENTS)[keyof typeof SPARKLINE_EVENTS];

export interface SparklineComponent {
  element: HTMLElement;
  /** Replaces supplied data and patches supplied options. Emits no interaction events. */
  update: (next: { data?: SparklineData; options?: SparklineOptions }) => SparklineComponent;
  setData: (data: SparklineData) => SparklineComponent;
  setOptions: (options: SparklineOptions) => SparklineComponent;
  getData: () => SparklineData;
  getOptions: () => SparklineOptions;
  on: <K extends SparklineEventName>(event: K, handler: SparklineEvents[K]) => SparklineComponent;
  off: <K extends SparklineEventName>(event: K, handler: SparklineEvents[K]) => SparklineComponent;
  destroy: () => void;
}
