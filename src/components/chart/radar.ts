// src/components/chart/radar.ts
//
// The radar chart type: series values keyed by dimension, drawn as filled
// stars on one radial scale. Series ids keep their colour slot and hatch;
// every figure carries a native data table and one keyboard-navigable point
// explorer.

import { createDataTable, createLiveStatus, describePoint, updateDataTable } from "./shared/a11y";
import { guardSeriesPaints } from "./shared/contrast";
import { createLegend } from "./shared/legend";
import { createPointExplorer } from "./shared/navigate";
import { createRadialScale } from "./shared/scale";
import { createHatches, createSvg } from "./shared/svg";
import { createSeriesStyles, type SeriesStyle } from "./shared/theme";
import type { PointDetail } from "./shared/types";
import { finiteValue, positive } from "./config";
import { CHART_EVENTS } from "./constants";
import type {
  ChartFrame,
  ChartRenderer,
  RadarChartType,
  RadarData,
  RadarDetail,
  RadarEvents,
  RadarOptions,
  RadarResolvedOptions,
  RadarSeries,
} from "./types";

interface PointRect {
  x: number;
  y: number;
}

const DEFAULT_OPTIONS: RadarResolvedOptions = {
  ariaLabel: "Radar chart",
  legend: true,
  table: true,
  height: 320,
  minTickSpacing: 44,
  min: 0,
};

const normalizeRadarData = (data?: RadarData): RadarData => {
  const input: readonly RadarSeries[] = Array.isArray(data?.series) ? data.series : [];
  const series = input
    .filter((entry) => entry && typeof entry.id === "string" && entry.id !== "" && entry.values && typeof entry.values === "object")
    .map((entry) => {
      const values: Record<string, number | null> = {};
      for (const [dimension, value] of Object.entries(entry.values)) {
        if (dimension) values[dimension] = finiteValue(value);
      }
      return { id: entry.id, label: entry.label, values };
    });
  const dimensions = Array.isArray(data?.dimensions)
    ? data.dimensions.filter((d): d is string => typeof d === "string" && d !== "")
    : undefined;
  return { dimensions, series };
};

const resolveRadarOptions = (
  patched: RadarOptions = {},
  base?: RadarResolvedOptions,
): RadarResolvedOptions => {
  const prev = base ?? DEFAULT_OPTIONS;
  const min = patched.min === undefined ? prev.min : finiteValue(patched.min);
  const max = patched.max === undefined ? prev.max : finiteValue(patched.max);
  return {
    title: patched.title === undefined ? prev.title : patched.title || undefined,
    summary: patched.summary === undefined ? prev.summary : patched.summary || undefined,
    ariaLabel: patched.ariaLabel === undefined ? prev.ariaLabel : String(patched.ariaLabel) || DEFAULT_OPTIONS.ariaLabel,
    unit: patched.unit === undefined ? prev.unit : patched.unit || undefined,
    formatValue: patched.formatValue ?? prev.formatValue,
    legend: patched.legend === undefined ? prev.legend : patched.legend !== false,
    table: patched.table === undefined ? prev.table : patched.table !== false,
    height: positive(patched.height, prev.height),
    minTickSpacing: positive(patched.minTickSpacing, prev.minTickSpacing),
    min: min ?? prev.min,
    max: max ?? prev.max,
  };
};

const radarFeature = (frame: ChartFrame<RadarData, RadarResolvedOptions, RadarEvents>): ChartRenderer => {
  const { element: root, legendHost, figure, tableHost, surface } = frame;
  const doc = root.ownerDocument;
  const status = createLiveStatus();
  root.append(status.element);

  const styleIds: string[] = [];
  const stylesFor = (series: readonly RadarSeries[]): SeriesStyle[] => {
    for (const entry of series) {
      if (!styleIds.includes(entry.id)) styleIds.push(entry.id);
    }
    return createSeriesStyles(styleIds.map((id) => ({ id })));
  };

  Object.assign(surface.margin, { top: 32, right: 32, bottom: 32, left: 32 });
  surface.svg.classList.add("mtrl-chart__plot--radar");

  const tooltip = doc.createElement("div");
  tooltip.className = "mtrl-radar-chart__tooltip";
  tooltip.hidden = true;
  tooltip.setAttribute("role", "tooltip");
  figure.append(tooltip);

  const focus = createSvg("circle", { class: "mtrl-chart__focus", hidden: "", r: 6 }, surface.svg);

  let rects = new Map<string, PointRect>();
  let pointDimensions = new Map<string, string>();
  let table: HTMLTableElement | null = null;

  const positionTooltip = (detail: PointDetail): void => {
    const rect = rects.get(detail.id);
    if (!rect) {
      tooltip.hidden = true;
      return;
    }
    const options = frame.getOptions();
    tooltip.hidden = false;
    tooltip.style.left = `${Math.round(surface.margin.left + rect.x)}px`;
    tooltip.style.top = `${Math.round(surface.margin.top + rect.y)}px`;
    tooltip.textContent = describePoint(detail, {
      unit: detail.unit ?? options.unit,
      format: options.formatValue,
    });
  };

  const pointPayload = (detail: PointDetail): RadarDetail => ({
    ...detail,
    dimension: pointDimensions.get(detail.id) ?? "",
  });

  const explorer = createPointExplorer({
    root,
    points: [],
    marker: focus,
    status,
    tooltip,
    label: frame.getOptions().ariaLabel,
    onChange: (detail) => {
      positionTooltip(detail);
      frame.emit(CHART_EVENTS.POINT_FOCUS, pointPayload(detail));
    },
    onActivate: (detail) => {
      frame.emit(CHART_EVENTS.POINT_ACTIVATE, pointPayload(detail));
    },
    onDismiss: () => {
      tooltip.hidden = true;
    },
  });

  const seriesList = (): readonly RadarSeries[] => frame.getData().series;
  const labelOf = (series: RadarSeries): string => series.label ?? series.id;
  const dimensions = (): string[] => {
    const order: string[] = [];
    const add = (dimension: string): void => {
      if (!order.includes(dimension)) order.push(dimension);
    };
    frame.getData().dimensions?.forEach(add);
    for (const series of seriesList()) Object.keys(series.values).forEach(add);
    return order;
  };

  const draw = (): void => {
    const options = frame.getOptions();
    const width = surface.plotWidth;
    const height = surface.plotHeight;
    surface.plot.replaceChildren();
    surface.svg.querySelectorAll("defs").forEach((node) => node.remove());
    rects = new Map();
    pointDimensions = new Map();
    if (width <= 0 || height <= 0) {
      explorer.setPoints([]);
      return;
    }

    const dims = dimensions();
    const series = seriesList();
    if (dims.length < 3) {
      explorer.setPoints([]);
      return;
    }
    const ids = new Set(series.map((entry) => entry.id));
    const styles = stylesFor(series).filter((style) => ids.has(style.id));
    const styleOf = (id: string): SeriesStyle | undefined => styles.find((style) => style.id === id);

    let largest = -Infinity;
    for (const entry of series) {
      for (const dimension of dims) {
        const value = entry.values[dimension];
        if (value !== null && value !== undefined && Number.isFinite(value)) {
          largest = Math.max(largest, value);
        }
      }
    }
    if (!Number.isFinite(largest)) largest = 1;
    const min = options.min;
    let max = options.max ?? largest;
    if (!(max > min)) max = min + 1;

    const outer = Math.max(0, Math.min(width, height) / 2 - 8);
    if (outer <= 0) {
      explorer.setPoints([]);
      return;
    }
    const radial = createRadialScale({
      width,
      height,
      innerRadius: 0,
      outerRadius: outer,
      domain: [min, max],
      startAngle: -Math.PI / 2,
      endAngle: -Math.PI / 2 + Math.PI * 2,
    });
    const angleAt = (index: number): number => -Math.PI / 2 + (index / dims.length) * Math.PI * 2;
    const fraction = (value: number): number => Math.min(1, Math.max(0, (value - min) / (max - min)));
    const vertex = (index: number, value: number): [number, number] =>
      radial.point(angleAt(index), radial.radius(fraction(value)));

    const counts = Math.max(2, Math.min(4, Math.floor(outer / options.minTickSpacing) + 1));
    for (let ring = 1; ring <= counts; ring += 1) {
      const f = ring / counts;
      const pts = dims
        .map((_, index) => radial.point(angleAt(index), outer * f))
        .map(([x, y]) => `${x} ${y}`)
        .join(" L ");
      createSvg("path", { class: "mtrl-radar-chart__grid", d: `M ${pts} Z` }, surface.plot);
    }
    for (let index = 0; index < dims.length; index += 1) {
      const [x, y] = radial.point(angleAt(index), outer);
      createSvg("line", { class: "mtrl-radar-chart__spoke", x1: radial.center[0], y1: radial.center[1], x2: x, y2: y }, surface.plot);
      const [lx, ly] = radial.point(angleAt(index), outer + 14);
      const cos = Math.cos(angleAt(index));
      const label = createSvg("text", {
        class: "mtrl-chart__tick-label",
        x: lx,
        y: ly + 3,
        "text-anchor": Math.abs(cos) < 0.2 ? "middle" : cos > 0 ? "start" : "end",
      }, surface.plot);
      label.textContent = dims[index];
    }

    const hatches = createHatches(surface.svg, styles);
    const paintOf = (id: string): string => hatches.get(id) ?? styleOf(id)?.color ?? "currentColor";
    for (const entry of [...series].reverse()) {
      const style = styleOf(entry.id);
      if (!style) continue;
      const segments: { at: [number, number] }[][] = [];
      let run: { at: [number, number] }[] = [];
      dims.forEach((dimension, index) => {
        const value = entry.values[dimension];
        if (value === null || value === undefined || !Number.isFinite(value)) {
          if (run.length) segments.push(run);
          run = [];
          return;
        }
        run.push({ at: vertex(index, value) });
      });
      if (run.length) segments.push(run);
      segments.forEach((segment, at) => {
        const closed = segment.length === dims.length;
        const path = segment
          .map((step, index) => `${index === 0 ? "M" : "L"} ${step.at[0]} ${step.at[1]}`)
          .join(" ");
        const mark = createSvg("path", {
          class: "mtrl-chart__mark mtrl-chart__mark--radar",
          d: closed ? `${path} Z` : path,
          fill: closed ? paintOf(entry.id) : "none",
          "data-series": entry.id,
          "data-hatch": style.hatch,
          "data-paint": paintOf(entry.id),
          "data-segment": at,
        }, surface.plot);
        mark.style.setProperty("--mtrl-radar-stroke", style.color);
        if (style.dash) mark.setAttribute("stroke-dasharray", style.dash);
      });
    }

    const points: { id: string; seriesId: string; seriesLabel: string; label: string; value: number | null; unit?: string; x: number; y: number }[] = [];
    dims.forEach((dimension, index) => {
      for (const entry of series) {
        const value = entry.values[dimension];
        if (value === null || value === undefined || !Number.isFinite(value)) continue;
        const [x, y] = vertex(index, value);
        const pointId = `${dimension}:${entry.id}`;
        const dot = createSvg("circle", {
          class: "mtrl-chart__dot",
          cx: x,
          cy: y,
          r: 3,
          fill: paintOf(entry.id),
          stroke: "transparent",
          "stroke-width": 8,
          "data-point": pointId,
          "data-series": entry.id,
        }, surface.plot);
        dot.addEventListener("pointerenter", (event) => {
          const pointerType = (event as PointerEvent).pointerType;
          explorer.point(pointId, pointerType === "touch" ? "touch" : "pointer");
        });
        dot.addEventListener("click", () => explorer.activate(pointId));
        rects.set(pointId, { x, y });
        pointDimensions.set(pointId, dimension);
        points.push({
          id: pointId,
          seriesId: entry.id,
          seriesLabel: labelOf(entry),
          label: dimension,
          value,
          unit: options.unit,
          x: surface.margin.left + x,
          y: surface.margin.top + y,
        });
      }
    });
    explorer.setPoints(points);
    const active = explorer.getActive();
    if (active && !tooltip.hidden) positionTooltip({ ...active, source: "keyboard" });

    const flagged = new Set(
      guardSeriesPaints(root, styles, { surface: getComputedStyle(root).backgroundColor, threshold: 3 })
        .filter((e) => e.definition)
        .map((e) => e.id),
    );
    for (const mark of surface.plot.querySelectorAll<SVGElement>(".mtrl-chart__mark--radar")) {
      mark.classList.toggle("mtrl-chart__mark--definition", flagged.has(mark.getAttribute("data-series") ?? ""));
    }
  };

  const renderLegend = (styles: SeriesStyle[]): void => {
    legendHost.replaceChildren();
    if (!frame.getOptions().legend) {
      legendHost.hidden = true;
      return;
    }
    legendHost.hidden = false;
    const labels = new Map(seriesList().map((series) => [series.id, labelOf(series)]));
    const legend = createLegend(styles, { label: (style) => labels.get(style.id) ?? style.id });
    legendHost.append(legend.element);
  };

  const renderTable = (): void => {
    const options = frame.getOptions();
    if (!options.table) {
      tableHost.replaceChildren();
      tableHost.hidden = true;
      table = null;
      return;
    }
    tableHost.hidden = false;
    const dims = dimensions();
    const model = {
      caption: options.title ?? options.ariaLabel,
      rowHeader: "Dimension",
      series: seriesList().map((series) => ({ id: series.id, label: labelOf(series) })),
      rows: dims.map((dimension) => ({
        id: dimension,
        label: dimension,
        cells: Object.fromEntries(seriesList().map((series) => {
          const value = series.values[dimension];
          return [series.id, value === undefined ? null : value];
        })),
      })),
      unit: options.unit,
      format: options.formatValue,
    };
    if (table) updateDataTable(table, model);
    else {
      table = createDataTable(model);
      tableHost.append(table);
    }
  };

  return {
    render() {
      const styles = stylesFor(seriesList()).filter((style) =>
        seriesList().some((entry) => entry.id === style.id));
      renderLegend(styles);
      renderTable();

      frame.sizeSurface(280);
      draw();
    },
    destroy() {
      explorer.destroy();
      status.destroy();
    },
  };
};

export const chartRadar: RadarChartType = {
  name: "radar",
  className: "mtrl-chart--radar",
  legacyClassName: "mtrl-radar-chart",
  defaults: DEFAULT_OPTIONS,
  normalizeData: normalizeRadarData,
  resolveOptions: resolveRadarOptions,
  feature: radarFeature,
};
