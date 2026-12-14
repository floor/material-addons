// src/components/scatter-chart/types.ts

import type { BaseConfig } from "material/core/compose";
import type { PointDetail } from "../../core/charts/types";
import type { SCATTER_CHART_EVENTS } from "./constants";

/** One plotted point: a finite numeric x and a finite numeric y, or null for a gap. */
export interface ScatterPoint {
  /**
   * Stable for the lifetime of the chart; the navigation id and the DOM key.
   * When omitted, `seriesId:index` is the deterministic fallback.
   */
  id?: string;
  /** A finite numeric x coordinate. */
  x: number;
  /** A finite numeric y coordinate, or null for a missing measurement. */
  y: number | null;
  /** Display label for the point; defaults to its x value. */
  label?: string;
  unit?: string;
}

export interface ScatterSeries {
  /** Stable for the lifetime of the chart; decides the colour slot and marker shape. */
  id: string;
  label?: string;
  points: readonly ScatterPoint[];
}

export interface ScatterData {
  series: readonly ScatterSeries[];
}

/** The detail emitted for a focused or activated point. */
export interface ScatterPointDetail extends PointDetail {
  /** The point's x coordinate. */
  x: number;
  /** The point's y coordinate, or null for a missing measurement. */
  y: number | null;
}

export interface ScatterEvents {
  pointfocus: (detail: ScatterPointDetail) => void;
  pointactivate: (detail: ScatterPointDetail) => void;
}

export interface ScatterChartOptions {
  /** Visible title, set in title-small. */
  title?: string;
  /** Concise visible summary of what the chart shows. */
  summary?: string;
  /** Accessible name when the title is omitted. @default "Scatter chart" */
  ariaLabel?: string;
  /** Unit appended to y values in ticks, the table and the tooltip when no `formatValue` is set. */
  unit?: string;
  /** Formats a y value for ticks, the table and the tooltip; the formatter owns any unit text. */
  formatValue?: (value: number) => string;
  /** Formats an x value for ticks, the table and the tooltip label. */
  formatX?: (value: number) => string;
  /** Show the legend. @default true */
  legend?: boolean;
  /** Offer the native data table. @default true */
  table?: boolean;
  /** Title for the x axis. */
  xAxisLabel?: string;
  /** Title for the y axis. */
  valueAxisLabel?: string;
  /** Plot height in pixels; the width follows the container. @default 280 */
  height?: number;
  /** Minimum pixels between value ticks. @default 44 */
  minTickSpacing?: number;
  /** Keep zero in the y domain. @default false */
  includeZero?: boolean;
  /** Explicit y domain [min, max]; overrides the computed one. */
  domain?: readonly [number, number];
  /** Explicit x domain [min, max]; overrides the computed one. */
  xDomain?: readonly [number, number];
}

export interface ScatterChartConfig extends BaseConfig {
  data?: ScatterData;
  options?: ScatterChartOptions;
  /** Extra classes on the root. A string or a list of class names. */
  class?: string | string[];
  /** Alias of `class`. */
  className?: string | string[];
  onPointFocus?: (detail: ScatterPointDetail) => void;
  onPointActivate?: (detail: ScatterPointDetail) => void;
  on?: Partial<ScatterEvents>;
}

export type ScatterChartEventName = (typeof SCATTER_CHART_EVENTS)[keyof typeof SCATTER_CHART_EVENTS];

export interface ScatterChartComponent {
  element: HTMLElement;
  /** Replaces supplied data and patches supplied options. Emits no interaction events. */
  update: (next: { data?: ScatterData; options?: ScatterChartOptions }) => ScatterChartComponent;
  setData: (data: ScatterData) => ScatterChartComponent;
  setOptions: (options: ScatterChartOptions) => ScatterChartComponent;
  getData: () => ScatterData;
  getOptions: () => ScatterChartOptions;
  on: <K extends ScatterChartEventName>(event: K, handler: ScatterEvents[K]) => ScatterChartComponent;
  off: <K extends ScatterChartEventName>(event: K, handler: ScatterEvents[K]) => ScatterChartComponent;
  destroy: () => void;
}
