// src/core/charts/theme.ts
//
// Theme-derived series styling.
//
// A series id is bound to a slot in first-seen order for the lifetime of the
// chart. The first cycle is primary, secondary, tertiary; after three series
// the same role order repeats with distinguishable marks, so two series that
// look alike still differ by dash, marker shape or hatch. Only theme roles are
// painted — never a literal palette value — so light, dark, an explicit theme
// contrast and the system preference all apply the same way the rest of
// material does.

import type { SeriesKind, SeriesSpec } from "./types";

/** M3 accent roles used for series, in slot order. */
export const SERIES_ROLES = ["primary", "secondary", "tertiary"] as const;
export type SeriesRole = (typeof SERIES_ROLES)[number];

/** Marker shapes, one per cycle, so scatter marks stay distinguishable. */
export const MARKER_SHAPES = ["circle", "square", "triangle", "diamond"] as const;
export type MarkerShape = (typeof MARKER_SHAPES)[number];

/** Line dashes, one per cycle. The first cycle is a solid line. */
export const LINE_DASHES = [undefined, "6 3", "2 3", "9 3 2 3"] as const;

/** Hatch families for filled marks, one per cycle. The first cycle is a flat fill. */
export const HATCHES = ["none", "diagonal", "cross", "dots"] as const;
export type Hatch = (typeof HATCHES)[number];

/** Resolved styling for one series. */
export interface SeriesStyle {
  id: string;
  /** First-seen position, stable for the chart's lifetime. */
  index: number;
  /** The accent slot inside a three-role cycle. */
  slot: 0 | 1 | 2;
  /** Which repetition of the role order this series is in. */
  cycle: number;
  role: SeriesRole;
  /**
   * The paint, as a theme custom property. It is a `var()` reference, not a
   * resolved colour, so it follows the inherited theme in any mode.
   */
  color: string;
  /** The line dash for this cycle; undefined means a solid line. */
  dash: string | undefined;
  /** The marker shape for this cycle. */
  marker: MarkerShape;
  /** The hatch family for this cycle. */
  hatch: Hatch;
}

/**
 * The redundant cue for a mark family: lines dash, scatter marks change shape,
 * filled marks hatch. Legend samples use the same function so they always
 * match the plot.
 */
export function seriesCue(style: SeriesStyle, kind: SeriesKind = "bar"): string | MarkerShape {
  if (kind === "line") return style.dash ?? "solid";
  if (kind === "scatter") return style.marker;
  return style.hatch;
}

/**
 * Assigns stable styles in first-seen order. A repeated id keeps its first
 * style; a blank id is ignored.
 */
export function createSeriesStyles(series: readonly SeriesSpec[]): SeriesStyle[] {
  const seen = new Map<string, SeriesStyle>();
  for (const item of series) {
    if (!item || typeof item.id !== "string" || item.id === "") continue;
    if (seen.has(item.id)) continue;
    const index = seen.size;
    const slot = (index % SERIES_ROLES.length) as 0 | 1 | 2;
    const cycle = Math.floor(index / SERIES_ROLES.length);
    const role = SERIES_ROLES[slot];
    seen.set(item.id, {
      id: item.id,
      index,
      slot,
      cycle,
      role,
      color: `var(--mtrl-chart-series-${slot + 1}, var(--mtrl-sys-color-${role}))`,
      dash: LINE_DASHES[cycle % LINE_DASHES.length],
      marker: MARKER_SHAPES[cycle % MARKER_SHAPES.length],
      hatch: HATCHES[cycle % HATCHES.length],
    });
  }
  return [...seen.values()];
}

/** The style a series id would receive at the given first-seen index. */
export function seriesStyleAt(index: number): SeriesStyle {
  if (!Number.isFinite(index) || index < 0) index = 0;
  return createSeriesStyles(
    Array.from({ length: index + 1 }, (_, at) => ({ id: String(at) })),
  )[index];
}
