// src/core/charts/index.ts
//
// The shared chart core: theme-derived series styling, SVG rendering, the
// responsive scales, the accessible text alternative and point navigation.
// Every chart renderer assembles these pieces and pays this cost once.

export type { PointDetail, PointSpec, SeriesKind, SeriesSpec, TimeValue } from "./types";

export {
  createSeriesStyles,
  seriesCue,
  seriesStyleAt,
  HATCHES,
  LINE_DASHES,
  MARKER_SHAPES,
  SERIES_ROLES,
} from "./theme";
export type { Hatch, MarkerShape, SeriesRole, SeriesStyle } from "./theme";

export {
  contrastRatio,
  flatten,
  guardSeriesPaints,
  needsDefinitionStroke,
  parseColor,
  relativeLuminance,
  resolveColorIn,
} from "./contrast";
export type { GuardedPaint, Rgba } from "./contrast";

export {
  createBandScale,
  createLinearScale,
  createRadialScale,
  createTimeScale,
  niceStep,
  tickCount,
} from "./scale";
export type {
  BandScale,
  BandScaleOptions,
  LinearScale,
  LinearScaleOptions,
  RadialScale,
  RadialScaleOptions,
  TimeScale,
  TimeScaleOptions,
} from "./scale";

export {
  createHatches,
  createMarker,
  createPlotSurface,
  createSvg,
  measure,
  observeSize,
  setAttributes,
  SVG_NS,
} from "./svg";
export type { PlotMargin, PlotSurface, PlotSurfaceOptions } from "./svg";

export {
  createDataTable,
  createLiveStatus,
  createSummary,
  describePoint,
  formatValue,
  updateDataTable,
} from "./a11y";
export type { LiveStatus, TableModel, TableRow, TableSeries } from "./a11y";

export { createLegend, createLegendSample } from "./legend";
export type { LegendEntry, LegendOptions } from "./legend";

export { createPointExplorer } from "./navigate";
export type { ExplorerPoint, PointExplorer, PointExplorerOptions } from "./navigate";
