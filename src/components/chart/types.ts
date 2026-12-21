// src/components/chart/types.ts

import type { PlotSurface } from "./shared/svg";
import type { PointDetail } from "./shared/types";

/** Attribute descriptor for the future custom element wrapper. */
export interface ChartAttributeSpec {
  name: string;
  option: string;
  kind: "string" | "boolean" | "number";
}

/** Frame-level options understood by every chart type. */
export interface ChartBaseOptions {
  title?: string;
  summary?: string;
  ariaLabel?: string;
  height?: number;
  table?: boolean;
}

/** Shared frame passed from createChart into a chart type's feature. */
export interface ChartFrame<
  TData,
  TOptions extends ChartBaseOptions,
  TEvents extends Record<string, unknown>,
> {
  readonly element: HTMLElement;
  readonly figure: HTMLDivElement;
  readonly surface: PlotSurface;
  getData: () => TData;
  getOptions: () => TOptions;
  emit: <K extends keyof TEvents & string>(event: K, detail: TEvents[K]) => void;
  /** Measures the figure and updates the SVG viewBox to match. */
  sizeSurface: (minWidth?: number) => void;
}

/** The type-owned renderer created inside the shared chart frame. */
export interface ChartRenderer {
  render: () => void;
  destroy: () => void;
}

/**
 * Contract implemented by each chart type object (chartBar, chartLine, …).
 * Each type lives in its own module so unused types tree-shake out cleanly.
 */
export interface ChartType<
  TData,
  TOptions extends ChartBaseOptions,
  TDetail,
  TEvents extends Record<string, unknown>,
  TResolvedOptions extends ChartBaseOptions = TOptions,
> {
  readonly name: string;
  readonly className: string;
  /** Legacy class kept while the seven old stylesheets migrate to _chart.scss. */
  readonly legacyClassName?: string;
  readonly defaults?: Readonly<Partial<TResolvedOptions>>;
  readonly attributes?: string;
  readonly normalizeData: (data?: TData) => TData;
  readonly resolveOptions: (options?: TOptions, previous?: TResolvedOptions) => TResolvedOptions;
  readonly feature: (frame: ChartFrame<TData, TResolvedOptions, TEvents>) => ChartRenderer;
  /** Phantom carrier for inferring the primary detail type. */
  readonly _detail?: TDetail;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyChartType = ChartType<any, any, any, any, any>;

export type ChartDataOf<T extends AnyChartType> =
  T extends ChartType<infer TData, ChartBaseOptions, unknown, Record<string, unknown>, ChartBaseOptions>
    ? TData
    : never;

export type ChartOptionsOf<T extends AnyChartType> =
  T extends ChartType<unknown, infer TOptions, unknown, Record<string, unknown>, ChartBaseOptions>
    ? TOptions
    : never;

export type ChartResolvedOptionsOf<T extends AnyChartType> =
  T extends ChartType<unknown, ChartBaseOptions, unknown, Record<string, unknown>, infer TResolved>
    ? TResolved
    : never;

export type ChartDetailOf<T extends AnyChartType> =
  T extends ChartType<unknown, ChartBaseOptions, infer TDetail, Record<string, unknown>, ChartBaseOptions>
    ? TDetail
    : never;

export type ChartEventsOf<T extends AnyChartType> =
  T extends ChartType<unknown, ChartBaseOptions, unknown, infer TEvents, ChartBaseOptions>
    ? TEvents
    : never;

export interface ChartConfig<T extends AnyChartType> {
  /** The chart type renderer. Fixed at creation; a chart cannot change type. */
  type: T;
  data?: ChartDataOf<T>;
  options?: ChartOptionsOf<T>;
  class?: string | string[];
  className?: string | string[];
  on?: Partial<{ [K in keyof ChartEventsOf<T>]: (detail: ChartEventsOf<T>[K]) => void }>;
  onPointFocus?: "pointfocus" extends keyof ChartEventsOf<T>
    ? (detail: ChartEventsOf<T>["pointfocus"]) => void
    : never;
  onPointActivate?: "pointactivate" extends keyof ChartEventsOf<T>
    ? (detail: ChartEventsOf<T>["pointactivate"]) => void
    : never;
}

export interface ChartComponent<T extends AnyChartType> {
  readonly element: HTMLElement;
  /** Replaces data, options or both in one render. */
  update: (next: { data?: ChartDataOf<T>; options?: ChartOptionsOf<T> }) => ChartComponent<T>;
  setData: (data: ChartDataOf<T>) => ChartComponent<T>;
  setOptions: (options: ChartOptionsOf<T>) => ChartComponent<T>;
  getData: () => ChartDataOf<T>;
  getOptions: () => ChartResolvedOptionsOf<T>;
  on: <K extends keyof ChartEventsOf<T> & string>(
    event: K,
    handler: (detail: ChartEventsOf<T>[K]) => void,
  ) => ChartComponent<T>;
  off: <K extends keyof ChartEventsOf<T> & string>(
    event: K,
    handler: (detail: ChartEventsOf<T>[K]) => void,
  ) => ChartComponent<T>;
  destroy: () => void;
}

// ---------------------------------------------------------------------------
// Bar chart types
// ---------------------------------------------------------------------------

export type BarOrientation = "vertical" | "horizontal";

export interface BarPoint {
  /** Stable identifier for this bar; defaults to `${category}:${seriesId}`. */
  id?: string;
  /** The category key this bar sits in. */
  category: string;
  /** The measured value; null is a missing measurement (omitted bar, dash in table). */
  value: number | null;
  /** Optional readable label for the category; falls back to `category`. */
  label?: string;
  /** Optional per-point unit override. */
  unit?: string;
}

export interface BarSeries {
  id: string;
  label?: string;
  points: readonly BarPoint[];
}

export interface BarData {
  /** Ordered categories; any category referenced by a point is appended if missing. */
  categories?: readonly string[];
  series: readonly BarSeries[];
}

export interface BarOptions extends ChartBaseOptions {
  /** Column bars ("vertical", default) or horizontal bars ("horizontal"). */
  orientation?: BarOrientation;
  /** Stack series values inside each category instead of grouping them side by side. */
  stacked?: boolean;
  /** Include zero in the value domain; defaults to true. */
  includeZero?: boolean;
  /** Explicit value domain [min, max]; skips nice rounding when supplied. */
  domain?: readonly [number, number];
  /** Unit appended to every value in the table and live announcements. */
  unit?: string;
  /** Custom value formatter; owns its own unit text when supplied. */
  formatValue?: (value: number) => string;
  /** Minimum spacing in pixels between value ticks. */
  minTickSpacing?: number;
  /** Show the legend above the plot. Defaults to true. */
  legend?: boolean;
  /** Category axis label, also used as the data table's first column heading. */
  categoryAxisLabel?: string;
  /** Value axis label. */
  valueAxisLabel?: string;
}

export interface BarResolvedOptions extends BarOptions {
  orientation: BarOrientation;
  stacked: boolean;
  includeZero: boolean;
  height: number;
  minTickSpacing: number;
  legend: boolean;
  table: boolean;
  ariaLabel: string;
}

export interface BarDetail extends PointDetail {
  category: string;
}

export interface BarEvents extends Record<string, unknown> {
  pointfocus: BarDetail;
  pointactivate: BarDetail;
}

export type BarChartType = ChartType<BarData, BarOptions, BarDetail, BarEvents, BarResolvedOptions>;

// ---------------------------------------------------------------------------
// Line & area chart types
// ---------------------------------------------------------------------------

export type LineX = string | number | Date;

export type LineXScale = "category" | "linear" | "time";

export interface LinePoint {
  id?: string;
  x: LineX;
  y: number | null;
  label?: string;
  unit?: string;
}

export interface LineSeries {
  id: string;
  label?: string;
  points: readonly LinePoint[];
}

export interface LineData {
  series: readonly LineSeries[];
  categories?: readonly string[];
}

export interface LineOptions extends ChartBaseOptions {
  area?: boolean;
  xScale?: LineXScale;
  unit?: string;
  formatValue?: (value: number) => string;
  formatX?: (value: LineX) => string;
  legend?: boolean;
  xAxisLabel?: string;
  valueAxisLabel?: string;
  minTickSpacing?: number;
  includeZero?: boolean;
  domain?: readonly [number, number];
}

export interface LineResolvedOptions extends LineOptions {
  area: boolean;
  ariaLabel: string;
  legend: boolean;
  table: boolean;
  height: number;
  minTickSpacing: number;
  includeZero: boolean;
}

export interface LineDetail extends PointDetail {
  x: LineX;
}

export interface LineEvents extends Record<string, unknown> {
  pointfocus: LineDetail;
  pointactivate: LineDetail;
}

export type LineChartType = ChartType<LineData, LineOptions, LineDetail, LineEvents, LineResolvedOptions>;

// ---------------------------------------------------------------------------
// Scatter chart types
// ---------------------------------------------------------------------------

export interface ScatterPoint {
  id?: string;
  x: number;
  y: number | null;
  label?: string;
  unit?: string;
}

export interface ScatterSeries {
  id: string;
  label?: string;
  points: readonly ScatterPoint[];
}

export interface ScatterData {
  series: readonly ScatterSeries[];
}

export interface ScatterOptions extends ChartBaseOptions {
  unit?: string;
  formatValue?: (value: number) => string;
  formatX?: (value: number) => string;
  legend?: boolean;
  xAxisLabel?: string;
  valueAxisLabel?: string;
  minTickSpacing?: number;
  includeZero?: boolean;
  domain?: readonly [number, number];
  xDomain?: readonly [number, number];
}

export interface ScatterResolvedOptions extends ScatterOptions {
  ariaLabel: string;
  legend: boolean;
  table: boolean;
  height: number;
  minTickSpacing: number;
  includeZero: boolean;
}

export interface ScatterDetail extends PointDetail {
  x: number;
  y: number | null;
}

export interface ScatterEvents extends Record<string, unknown> {
  pointfocus: ScatterDetail;
  pointactivate: ScatterDetail;
}

export type ScatterChartType = ChartType<
  ScatterData,
  ScatterOptions,
  ScatterDetail,
  ScatterEvents,
  ScatterResolvedOptions
>;

// ---------------------------------------------------------------------------
// Pie & doughnut chart types
// ---------------------------------------------------------------------------

export interface PieSlice {
  id: string;
  label?: string;
  value: number;
  unit?: string;
}

export interface PieData {
  slices: readonly PieSlice[];
}

export interface PieOptions extends ChartBaseOptions {
  doughnut?: boolean;
  innerRadius?: number;
  unit?: string;
  formatValue?: (value: number) => string;
  legend?: boolean;
}

export interface PieResolvedOptions extends PieOptions {
  doughnut: boolean;
  innerRadius: number;
  ariaLabel: string;
  legend: boolean;
  table: boolean;
  height: number;
}

export interface PieDetail extends PointDetail {
  share: number;
}

export interface PieEvents extends Record<string, unknown> {
  pointfocus: PieDetail;
  pointactivate: PieDetail;
}

export type PieChartType = ChartType<PieData, PieOptions, PieDetail, PieEvents, PieResolvedOptions>;

// ---------------------------------------------------------------------------
// Radar chart types
// ---------------------------------------------------------------------------

export interface RadarSeries {
  id: string;
  label?: string;
  values: Readonly<Record<string, number | null>>;
}

export interface RadarData {
  dimensions?: readonly string[];
  series: readonly RadarSeries[];
}

export interface RadarOptions extends ChartBaseOptions {
  unit?: string;
  formatValue?: (value: number) => string;
  legend?: boolean;
  minTickSpacing?: number;
  min?: number;
  max?: number;
}

export interface RadarResolvedOptions extends RadarOptions {
  ariaLabel: string;
  legend: boolean;
  table: boolean;
  height: number;
  minTickSpacing: number;
  min: number;
}

export interface RadarDetail extends PointDetail {
  dimension: string;
}

export interface RadarEvents extends Record<string, unknown> {
  pointfocus: RadarDetail;
  pointactivate: RadarDetail;
}

export type RadarChartType = ChartType<RadarData, RadarOptions, RadarDetail, RadarEvents, RadarResolvedOptions>;

// ---------------------------------------------------------------------------
// Sparkline chart types
// ---------------------------------------------------------------------------

export interface SparklinePoint {
  id?: string;
  value: number | null;
  label?: string;
}

export interface SparklineData {
  points: readonly SparklinePoint[];
}

export interface SparklineOptions extends ChartBaseOptions {
  area?: boolean;
  unit?: string;
  formatValue?: (value: number) => string;
  includeZero?: boolean;
  domain?: readonly [number, number];
}

export interface SparklineResolvedOptions extends SparklineOptions {
  area: boolean;
  ariaLabel: string;
  table: boolean;
  height: number;
  includeZero: boolean;
}

export type SparklineDetail = PointDetail;

export interface SparklineEvents extends Record<string, unknown> {
  pointfocus: SparklineDetail;
  pointactivate: SparklineDetail;
}

export type SparklineChartType = ChartType<
  SparklineData,
  SparklineOptions,
  SparklineDetail,
  SparklineEvents,
  SparklineResolvedOptions
>;

// ---------------------------------------------------------------------------
// Gauge chart types
// ---------------------------------------------------------------------------

export interface GaugeData {
  value: number | null;
}

export interface GaugeOptions extends ChartBaseOptions {
  min?: number;
  max?: number;
  unit?: string;
  formatValue?: (value: number) => string;
  thresholds?: readonly number[];
}

export interface GaugeResolvedOptions extends GaugeOptions {
  min: number;
  max: number;
  ariaLabel: string;
  thresholds: readonly number[];
  height: number;
}

export type GaugeDetail = PointDetail;

export interface GaugeEvents extends Record<string, unknown> {
  pointfocus: GaugeDetail;
  pointactivate: GaugeDetail;
}

export type GaugeChartType = ChartType<
  GaugeData,
  GaugeOptions,
  GaugeDetail,
  GaugeEvents,
  GaugeResolvedOptions
>;
