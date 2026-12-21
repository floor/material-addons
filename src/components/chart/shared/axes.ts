// src/components/chart/shared/axes.ts
//
// Cartesian axis primitives shared by bar, line and scatter charts.
// Non-Cartesian charts (pie, radar, sparkline, gauge) never import this file.

import { createSvg } from "./svg";

export interface AxisTick {
  at: number;
  label: string;
}

/** Draws value-axis tick labels and full-span grid lines. */
export function drawValueTicks(
  plot: SVGGElement,
  width: number,
  height: number,
  ticks: readonly number[],
  position: (value: number) => number,
  format: (value: number) => string,
  horizontal = false,
): void {
  for (const tick of ticks) {
    const at = position(tick);
    const text = createSvg("text", {
      class: "mtrl-chart__tick-label",
      x: horizontal ? at : -8,
      y: horizontal ? height + 16 : at + 3,
      "text-anchor": horizontal ? "middle" : "end",
    }, plot);
    text.textContent = format(tick);
    createSvg("line", {
      class: "mtrl-chart__grid-line",
      x1: horizontal ? at : 0,
      x2: horizontal ? at : width,
      y1: horizontal ? 0 : at,
      y2: horizontal ? height : at,
    }, plot);
  }
}

/** Draws a single axis baseline. */
export function drawAxisLine(plot: SVGGElement, x1: number, y1: number, x2: number, y2: number): void {
  createSvg("line", { class: "mtrl-chart__axis-line", x1, x2, y1, y2 }, plot);
}

/** Draws tick labels along the bottom (horizontal=false) or left (horizontal=true) axis. */
export function drawAxisTicks(
  plot: SVGGElement,
  ticks: readonly AxisTick[],
  fixedCoord: number,
  verticalAxis = false,
): void {
  for (const tick of ticks) {
    if (!Number.isFinite(tick.at)) continue;
    const text = createSvg("text", {
      class: "mtrl-chart__tick-label",
      x: verticalAxis ? fixedCoord : tick.at,
      y: verticalAxis ? tick.at : fixedCoord,
      "text-anchor": verticalAxis ? "end" : "middle",
    }, plot);
    text.textContent = tick.label;
  }
}

/** Draws an axis title, optionally rotated vertically on the left edge. */
export function drawAxisTitle(
  plot: SVGGElement,
  text: string,
  x: number,
  y: number,
  vertical = false,
): void {
  const node = createSvg("text", {
    class: "mtrl-chart__axis-title",
    x,
    y,
    "text-anchor": "middle",
    transform: vertical ? `rotate(-90 ${x} ${y})` : undefined,
  }, plot);
  node.textContent = text;
}
