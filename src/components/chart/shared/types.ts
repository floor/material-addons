// src/core/charts/types.ts
//
// The shared chart core's public types. A renderer (bar, line, pie, gauge)
// is a thin assembly of these pieces: scales for position, series styles for
// identity, an SVG plot for marks, a native table for the text alternative,
// and the point explorer for navigation.

/** The mark family a series draws. It selects which redundant cue carries the fallback. */
export type SeriesKind = "line" | "area" | "bar" | "scatter" | "slice" | "radial";

/**
 * One series. `id` is stable for the lifetime of the chart: it decides the
 * colour slot, the dash, the marker shape and the hatch, so every cue follows
 * the same series across redraws, resizes and updates.
 */
export interface SeriesSpec {
  id: string;
  /** Human-readable name, used by the legend, the table and announcements. */
  label?: string;
  kind?: SeriesKind;
}

/**
 * One addressable point. Cartesian points carry a category key (band scales),
 * a numeric x (linear scales) or a Date; `y` is a finite number, or null for a
 * missing measurement.
 */
export interface PointSpec {
  id: string;
  seriesId?: string;
  label?: string;
  category?: string;
  x?: number | Date;
  y: number | null;
  unit?: string;
}

/** A time-axis value: milliseconds since the epoch, or a Date. */
export type TimeValue = number | Date;

/** The unit shown in the text alternative and in point announcements. */
export interface PointDetail {
  id: string;
  seriesId?: string;
  seriesLabel?: string;
  label?: string;
  value: number | null;
  unit?: string;
  /** Where the user's input came from. */
  source: "keyboard" | "pointer" | "touch";
}
