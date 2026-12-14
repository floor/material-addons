// src/components/pie-chart/types.ts

import type { BaseConfig } from "material/core/compose";
import type { PointDetail } from "../../core/charts/types";
import type { PIE_CHART_EVENTS } from "./constants";

/** One slice. `id` is stable for the lifetime of the chart and decides its colour slot. */
export interface PieChartSlice {
  /** Stable for the lifetime of the chart; the navigation id and the colour slot key. */
  id: string;
  /** Display label; defaults to the id. */
  label?: string;
  /** A finite, nonnegative share. A negative or non-finite value reads as 0. */
  value: number;
  unit?: string;
}

export interface PieChartData {
  slices: readonly PieChartSlice[];
}

/** The detail emitted for a focused or activated slice. */
export interface PieChartPointDetail extends PointDetail {
  /** The slice's share of the total, 0–1; 0 when the total is 0. */
  share: number;
}

export interface PieChartEvents {
  pointfocus: (detail: PieChartPointDetail) => void;
  pointactivate: (detail: PieChartPointDetail) => void;
}

export interface PieChartOptions {
  /** Draw a doughnut instead of a pie. @default false */
  doughnut?: boolean;
  /** Doughnut hole as a fraction of the outer radius, 0–0.95. @default 0.55 */
  innerRadius?: number;
  /** Visible title, set in title-small. */
  title?: string;
  /** Concise visible summary of what the chart shows. */
  summary?: string;
  /** Accessible name when the title is omitted. @default "Pie chart" */
  ariaLabel?: string;
  /** Unit appended to table cells, the tooltip and slice details when no `formatValue` is set. */
  unit?: string;
  /** Formats a value for the table and the tooltip; the formatter owns any unit text. */
  formatValue?: (value: number) => string;
  /** Show the legend. @default true */
  legend?: boolean;
  /** Offer the native data table. @default true */
  table?: boolean;
  /** Plot height in pixels; the width follows the container. @default 280 */
  height?: number;
}

export interface PieChartConfig extends BaseConfig {
  data?: PieChartData;
  options?: PieChartOptions;
  /** Extra classes on the root. A string or a list of class names. */
  class?: string | string[];
  /** Alias of `class`. */
  className?: string | string[];
  onPointFocus?: (detail: PieChartPointDetail) => void;
  onPointActivate?: (detail: PieChartPointDetail) => void;
  on?: Partial<PieChartEvents>;
}

export type PieChartEventName = (typeof PIE_CHART_EVENTS)[keyof typeof PIE_CHART_EVENTS];

export interface PieChartComponent {
  element: HTMLElement;
  /** Replaces supplied data and patches supplied options. Emits no interaction events. */
  update: (next: { data?: PieChartData; options?: PieChartOptions }) => PieChartComponent;
  setData: (data: PieChartData) => PieChartComponent;
  setOptions: (options: PieChartOptions) => PieChartComponent;
  getData: () => PieChartData;
  getOptions: () => PieChartOptions;
  on: <K extends PieChartEventName>(event: K, handler: PieChartEvents[K]) => PieChartComponent;
  off: <K extends PieChartEventName>(event: K, handler: PieChartEvents[K]) => PieChartComponent;
  destroy: () => void;
}
