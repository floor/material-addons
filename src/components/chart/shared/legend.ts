// src/core/charts/legend.ts
//
// The legend is native HTML; each sample is a small SVG drawn with the same
// paint, dash, marker shape and hatch as the series in the plot, so the legend
// never decodes a mark differently from the chart.

import { createHatches, createMarker, createSvg } from "./svg";
import type { SeriesKind } from "./types";
import { type SeriesStyle, seriesCue } from "./theme";

const WIDTH = 24;
const HEIGHT = 12;

/** One legend sample: a line, a marker, or a hatched swatch per mark family. */
export function createLegendSample(style: SeriesStyle, kind: SeriesKind = "bar"): SVGSVGElement {
  const svg = createSvg("svg", {
    class: "mtrl-chart__sample",
    width: WIDTH,
    height: HEIGHT,
    viewBox: `0 0 ${WIDTH} ${HEIGHT}`,
    "aria-hidden": "true",
    focusable: "false",
  });
  const hatch = createHatches(svg, [style]).get(style.id) ?? null;
  if (kind === "line") {
    createSvg("line", {
      x1: 1, y1: HEIGHT / 2, x2: WIDTH - 1, y2: HEIGHT / 2,
      stroke: style.color, "stroke-width": 2, "stroke-dasharray": style.dash, "stroke-linecap": "round",
      "data-dash": seriesCue(style, "line"),
    }, svg);
  } else if (kind === "scatter") {
    createMarker(style.marker, {
      cx: WIDTH / 2, cy: HEIGHT / 2, size: 8, fill: style.color,
      stroke: "var(--mtrl-sys-color-surface)", "stroke-width": 1, "data-marker": style.marker,
    }, svg);
  } else {
    // The filled swatch uses the same paint and separation stroke as a filled
    // mark in the plot: the hatch when the cycle repeats a role, and the plot
    // surface as the boundary colour.
    createSvg("rect", {
      x: 1, y: 1, width: WIDTH - 2, height: HEIGHT - 2, rx: 2,
      fill: hatch ?? style.color,
      stroke: "var(--mtrl-chart-surface)",
      "stroke-width": 1,
      "data-hatch": style.hatch,
      "data-paint": hatch ?? style.color,
    }, svg);
  }
  return svg;
}

export interface LegendOptions {
  /** Mark family per series id; bars by default. */
  kind?: (style: SeriesStyle) => SeriesKind;
  label?: (style: SeriesStyle) => string;
}

export interface LegendEntry {
  style: SeriesStyle;
  item: HTMLLIElement;
}

/** The legend list. Each item pairs a sample with the series' display label. */
export function createLegend(
  styles: readonly SeriesStyle[],
  options: LegendOptions = {},
): { element: HTMLUListElement; items: LegendEntry[] } {
  const element = document.createElement("ul");
  element.className = "mtrl-chart__legend";
  const items: LegendEntry[] = [];
  for (const style of styles) {
    const item = document.createElement("li");
    item.className = "mtrl-chart__legend-item";
    item.setAttribute("data-series", style.id);
    item.appendChild(createLegendSample(style, options.kind?.(style) ?? "bar"));
    const label = document.createElement("span");
    label.className = "mtrl-chart__legend-label";
    label.textContent = options.label?.(style) ?? style.id;
    item.appendChild(label);
    element.appendChild(item);
    items.push({ style, item });
  }
  return { element, items };
}

export interface LegendHost {
  readonly element: HTMLDivElement;
  render: (styles: readonly SeriesStyle[], options: LegendOptions, visible: boolean) => void;
}

/** Creates the legend host before `figure`, hidden when empty or disabled. */
export function createLegendHost(figure: HTMLElement): LegendHost {
  const host = figure.ownerDocument.createElement("div");
  host.hidden = true;
  figure.before(host);
  return {
    element: host,
    render(styles, options, visible) {
      host.replaceChildren();
      host.hidden = !visible;
      if (visible) host.append(createLegend(styles, options).element);
    },
  };
}
