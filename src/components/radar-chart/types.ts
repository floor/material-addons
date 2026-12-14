// src/components/radar-chart/types.ts

import type { BaseConfig } from "material/core/compose";
import type { PointDetail } from "../../core/charts/types";
import type { RADAR_CHART_EVENTS } from "./constants";

/** One series: finite values keyed by dimension, or null for a missing measurement. */
export interface RadarSeries {
  /** Stable for the lifetime of the chart; decides the colour slot and hatch. */
  id: string;
  label?: string;
  values: Record<string, number | null>;
}

export interface RadarData {
  /** The dimension order; first-seen order across the series when omitted. */
  dimensions?: readonly string[];
  series: readonly RadarSeries[];
}

/** The detail emitted for a focused or activated vertex. */
export interface RadarPointDetail extends PointDetail {
  /** The dimension key the vertex sits on. */
  dimension: string;
}

export interface RadarEvents {
  pointfocus: (detail: RadarPointDetail) => void;
  pointactivate: (detail: RadarPointDetail) => void;
}

export interface RadarChartOptions {
  /** Visible title, set in title-small. */
  title?: string;
  /** Concise visible summary of what the chart shows. */
  summary?: string;
  /** Accessible name when the title is omitted. @default "Radar chart" */
  ariaLabel?: string;
  /** Unit appended to table cells, the tooltip and vertex details when no `formatValue` is set. */
  unit?: string;
  /** Formats a value for the table and the tooltip; the formatter owns any unit text. */
  formatValue?: (value: number) => string;
  /** Show the legend. @default true */
  legend?: boolean;
  /** Offer the native data table. @default true */
  table?: boolean;
  /** Plot height in pixels; the width follows the container. @default 320 */
  height?: number;
  /** Minimum pixels between rings. @default 44 */
  minTickSpacing?: number;
  /** The lower bound of the radial scale. @default 0 */
  min?: number;
  /** The upper bound of the radial scale; defaults to the largest value. */
  max?: number;
}

export interface RadarChartConfig extends BaseConfig {
  data?: RadarData;
  options?: RadarChartOptions;
  /** Extra classes on the root. A string or a list of class names. */
  class?: string | string[];
  /** Alias of `class`. */
  className?: string | string[];
  onPointFocus?: (detail: RadarPointDetail) => void;
  onPointActivate?: (detail: RadarPointDetail) => void;
  on?: Partial<RadarEvents>;
}

export type RadarChartEventName = (typeof RADAR_CHART_EVENTS)[keyof typeof RADAR_CHART_EVENTS];

export interface RadarChartComponent {
  element: HTMLElement;
  /** Replaces supplied data and patches supplied options. Emits no interaction events. */
  update: (next: { data?: RadarData; options?: RadarChartOptions }) => RadarChartComponent;
  setData: (data: RadarData) => RadarChartComponent;
  setOptions: (options: RadarChartOptions) => RadarChartComponent;
  getData: () => RadarData;
  getOptions: () => RadarChartOptions;
  on: <K extends RadarChartEventName>(event: K, handler: RadarEvents[K]) => RadarChartComponent;
  off: <K extends RadarChartEventName>(event: K, handler: RadarEvents[K]) => RadarChartComponent;
  destroy: () => void;
}
