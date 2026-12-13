// src/components/bar-chart/types.ts

import type { BaseConfig } from "material/core/compose";
import type { PointDetail } from "../../core/charts/types";
import type { BAR_CHART_EVENTS } from "./constants";

/** One bar. `category` is the bar's position on the category axis. */
export interface BarChartPoint {
  /**
   * Stable for the lifetime of the chart; the navigation id and the DOM key.
   * When omitted, `category:seriesId` is the deterministic fallback.
   */
  id?: string;
  category: string;
  /** A finite number, or null for a missing measurement. */
  value: number | null;
  /** Display label for the category; defaults to `category`. */
  label?: string;
  unit?: string;
}

export interface BarChartSeries {
  /** Stable for the lifetime of the chart; decides the colour slot and cues. */
  id: string;
  label?: string;
  points: readonly BarChartPoint[];
}

export interface BarChartData {
  series: readonly BarChartSeries[];
  /** Category order. The first-seen order across series when omitted. */
  categories?: readonly string[];
}

export type BarChartOrientation = "vertical" | "horizontal";

/** The detail emitted for a focused or activated bar. */
export interface BarChartPointDetail extends PointDetail {
  /** The bar's position on the category axis. */
  category: string;
}

export interface BarChartEvents {
  pointfocus: (detail: BarChartPointDetail) => void;
  pointactivate: (detail: BarChartPointDetail) => void;
}

export interface BarChartOptions {
  /** `vertical` columns or `horizontal` bars. @default "vertical" */
  orientation?: BarChartOrientation;
  /** Stack the series in each category instead of grouping them. @default false */
  stacked?: boolean;
  /** Visible title, set in title-small. */
  title?: string;
  /** Concise visible summary of what the chart shows. */
  summary?: string;
  /** Accessible name when the title is omitted. @default "Bar chart" */
  ariaLabel?: string;
  /** Unit appended to table cells, the tooltip and point details when no `formatValue` is set. */
  unit?: string;
  /** Formats a value for ticks, the table and the tooltip; the formatter owns any unit text. */
  formatValue?: (value: number) => string;
  /** Show the legend. @default true */
  legend?: boolean;
  /** Offer the native data table. @default true */
  table?: boolean;
  /** Title for the category axis. */
  categoryAxisLabel?: string;
  /** Title for the value axis. */
  valueAxisLabel?: string;
  /** Plot height in pixels; the width follows the container. @default 280 */
  height?: number;
  /** Minimum pixels between value ticks. @default 44 */
  minTickSpacing?: number;
  /** Keep zero in the value domain, as bar value domains must. @default true */
  includeZero?: boolean;
  /** Explicit value domain [min, max]; overrides the computed one. */
  domain?: readonly [number, number];
}

export interface BarChartConfig extends BaseConfig {
  data?: BarChartData;
  options?: BarChartOptions;
  /** Extra classes on the root. A string or a list of class names. */
  class?: string | string[];
  /** Alias of `class`. */
  className?: string | string[];
  onPointFocus?: (detail: BarChartPointDetail) => void;
  onPointActivate?: (detail: BarChartPointDetail) => void;
  on?: Partial<BarChartEvents>;
}

export type BarChartEventName = (typeof BAR_CHART_EVENTS)[keyof typeof BAR_CHART_EVENTS];

export interface BarChartComponent {
  element: HTMLElement;
  /** Replaces supplied data and patches supplied options. Emits no interaction events. */
  update: (next: { data?: BarChartData; options?: BarChartOptions }) => BarChartComponent;
  setData: (data: BarChartData) => BarChartComponent;
  setOptions: (options: BarChartOptions) => BarChartComponent;
  getData: () => BarChartData;
  getOptions: () => BarChartOptions;
  on: <K extends BarChartEventName>(event: K, handler: BarChartEvents[K]) => BarChartComponent;
  off: <K extends BarChartEventName>(event: K, handler: BarChartEvents[K]) => BarChartComponent;
  destroy: () => void;
}
