// src/components/line-chart/types.ts

import type { BaseConfig } from "material/core/compose";
import type { PointDetail } from "../../core/charts/types";
import type { LINE_CHART_EVENTS } from "./constants";

/** A position on the x axis: a category key, a number, or a Date. */
export type LineChartX = string | number | Date;

/** Which scale carries the x axis. Inferred from the first point when omitted. */
export type LineChartXScale = "category" | "linear" | "time";

/** One rendered point. `y` is null for a missing measurement, which breaks the line. */
export interface LineChartPoint {
  /**
   * Stable for the lifetime of the chart; the navigation id and the DOM key.
   * When omitted, `x:seriesId` (the Date in ISO form) is the deterministic fallback.
   */
  id?: string;
  x: LineChartX;
  /** A finite number, or null for a missing measurement. */
  y: number | null;
  /** Display label for the x position; defaults to the x value. */
  label?: string;
  unit?: string;
}

export interface LineChartSeries {
  /** Stable for the lifetime of the chart; decides the colour slot and cues. */
  id: string;
  label?: string;
  points: readonly LineChartPoint[];
}

export interface LineChartData {
  series: readonly LineChartSeries[];
  /** Category order on a category x scale. First-seen order when omitted. */
  categories?: readonly string[];
}

/** The detail emitted for a focused or activated point. */
export interface LineChartPointDetail extends PointDetail {
  /** The point's x position. */
  x: LineChartX;
}

export interface LineChartEvents {
  pointfocus: (detail: LineChartPointDetail) => void;
  pointactivate: (detail: LineChartPointDetail) => void;
}

export interface LineChartOptions {
  /** Fill the region under each line, drawing an area chart. @default false */
  area?: boolean;
  /**
   * The x scale. Inferred from the first point's x when omitted:
   * a string is a category, a number is linear, a Date is time.
   */
  xScale?: LineChartXScale;
  /** Visible title, set in title-small. */
  title?: string;
  /** Concise visible summary of what the chart shows. */
  summary?: string;
  /** Accessible name when the title is omitted. @default "Line chart" */
  ariaLabel?: string;
  /** Unit appended to table cells, the tooltip and point details when no `formatValue` is set. */
  unit?: string;
  /** Formats a value for value ticks, the table and the tooltip; the formatter owns any unit text. */
  formatValue?: (value: number) => string;
  /** Formats an x value for its tick, the table's row headers and the tooltip label. */
  formatX?: (value: LineChartX) => string;
  /** Show the legend. @default true */
  legend?: boolean;
  /** Offer the native data table. @default true */
  table?: boolean;
  /** Title for the x axis. */
  xAxisLabel?: string;
  /** Title for the value axis. */
  valueAxisLabel?: string;
  /** Plot height in pixels; the width follows the container. @default 280 */
  height?: number;
  /** Minimum pixels between value ticks. @default 44 */
  minTickSpacing?: number;
  /** Keep zero in the value domain. @default false */
  includeZero?: boolean;
  /** Explicit value domain [min, max]; overrides the computed one. */
  domain?: readonly [number, number];
}

export interface LineChartConfig extends BaseConfig {
  data?: LineChartData;
  options?: LineChartOptions;
  /** Extra classes on the root. A string or a list of class names. */
  class?: string | string[];
  /** Alias of `class`. */
  className?: string | string[];
  onPointFocus?: (detail: LineChartPointDetail) => void;
  onPointActivate?: (detail: LineChartPointDetail) => void;
  on?: Partial<LineChartEvents>;
}

export type LineChartEventName = (typeof LINE_CHART_EVENTS)[keyof typeof LINE_CHART_EVENTS];

export interface LineChartComponent {
  element: HTMLElement;
  /** Replaces supplied data and patches supplied options. Emits no interaction events. */
  update: (next: { data?: LineChartData; options?: LineChartOptions }) => LineChartComponent;
  setData: (data: LineChartData) => LineChartComponent;
  setOptions: (options: LineChartOptions) => LineChartComponent;
  getData: () => LineChartData;
  getOptions: () => LineChartOptions;
  on: <K extends LineChartEventName>(event: K, handler: LineChartEvents[K]) => LineChartComponent;
  off: <K extends LineChartEventName>(event: K, handler: LineChartEvents[K]) => LineChartComponent;
  destroy: () => void;
}
