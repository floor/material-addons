// src/components/chart/scatter.ts
//
// The scatter chart type: series of numeric x/y points on shared linear scales.
// Series ids keep their colour slot and marker shape; every figure carries a
// native data table and one keyboard-navigable point explorer.

import { createDataTable, describePoint, updateDataTable } from "./shared/a11y";
import { drawAxisLine, drawAxisTicks, drawAxisTitle, drawValueTicks } from "./shared/axes";
import { guardSeriesPaints } from "./shared/contrast";
import { createLegend } from "./shared/legend";
import { createPointExplorer } from "./shared/navigate";
import { createLinearScale, tickCount } from "./shared/scale";
import { createMarker, createSvg } from "./shared/svg";
import { createSeriesStyles, type SeriesStyle } from "./shared/theme";
import type { PointDetail } from "./shared/types";
import { finiteValue, positive } from "./config";
import { CHART_EVENTS } from "./constants";
import type {
  ChartFrame,
  ChartRenderer,
  ScatterChartType,
  ScatterData,
  ScatterDetail,
  ScatterEvents,
  ScatterOptions,
  ScatterPoint,
  ScatterResolvedOptions,
  ScatterSeries,
} from "./types";

interface PointRect {
  x: number;
  y: number;
}

const DEFAULT_OPTIONS: ScatterResolvedOptions = {
  ariaLabel: "Scatter chart",
  legend: true,
  table: true,
  height: 280,
  minTickSpacing: 44,
  includeZero: false,
};

const domainPair = (value: unknown): readonly [number, number] | undefined => {
  if (!Array.isArray(value) || value.length !== 2 || !value.every((entry) => Number.isFinite(Number(entry)))) {
    return undefined;
  }
  return [Number(value[0]), Number(value[1])] as const;
};

const normalizeScatterData = (data?: ScatterData): ScatterData => {
  const input: readonly ScatterSeries[] = Array.isArray(data?.series) ? data.series : [];
  const series = input
    .filter((entry) => entry && typeof entry.id === "string" && entry.id !== "" && Array.isArray(entry.points))
    .map((entry) => ({
      id: entry.id,
      label: entry.label,
      points: entry.points
        .map((point, index): ScatterPoint | null => {
          const x = point ? finiteValue(point.x) : null;
          if (x === null) return null;
          return {
            id: typeof point.id === "string" && point.id !== "" ? point.id : `${entry.id}:${index}`,
            x,
            y: finiteValue(point.y),
            label: typeof point.label === "string" && point.label !== "" ? point.label : undefined,
            unit: typeof point.unit === "string" && point.unit !== "" ? point.unit : undefined,
          };
        })
        .filter((point): point is ScatterPoint => point !== null),
    }));
  return { series };
};

const resolveScatterOptions = (
  patched: ScatterOptions = {},
  base?: ScatterResolvedOptions,
): ScatterResolvedOptions => {
  const prev = base ?? DEFAULT_OPTIONS;
  return {
    title: patched.title === undefined ? prev.title : patched.title || undefined,
    summary: patched.summary === undefined ? prev.summary : patched.summary || undefined,
    ariaLabel: patched.ariaLabel === undefined ? prev.ariaLabel : String(patched.ariaLabel) || DEFAULT_OPTIONS.ariaLabel,
    unit: patched.unit === undefined ? prev.unit : patched.unit || undefined,
    formatValue: patched.formatValue ?? prev.formatValue,
    formatX: patched.formatX ?? prev.formatX,
    legend: patched.legend === undefined ? prev.legend : patched.legend !== false,
    table: patched.table === undefined ? prev.table : patched.table !== false,
    xAxisLabel: patched.xAxisLabel === undefined ? prev.xAxisLabel : patched.xAxisLabel || undefined,
    valueAxisLabel: patched.valueAxisLabel === undefined ? prev.valueAxisLabel : patched.valueAxisLabel || undefined,
    height: positive(patched.height, prev.height),
    minTickSpacing: positive(patched.minTickSpacing, prev.minTickSpacing),
    includeZero: patched.includeZero === undefined ? prev.includeZero : patched.includeZero !== false,
    domain: patched.domain === undefined ? prev.domain : domainPair(patched.domain),
    xDomain: patched.xDomain === undefined ? prev.xDomain : domainPair(patched.xDomain),
  };
};

const scatterFeature = (frame: ChartFrame<ScatterData, ScatterResolvedOptions, ScatterEvents>): ChartRenderer => {
  const { element: root, legendHost, figure, tableHost, surface, status } = frame;
  const doc = root.ownerDocument;

  const styleIds: string[] = [];
  const stylesFor = (series: readonly ScatterSeries[]): SeriesStyle[] => {
    for (const entry of series) {
      if (!styleIds.includes(entry.id)) styleIds.push(entry.id);
    }
    return createSeriesStyles(styleIds.map((id) => ({ id })));
  };

  Object.assign(surface.margin, { top: 16, right: 12, bottom: 32, left: 48 });
  surface.svg.classList.add("mtrl-chart__plot--scatter");

  const tooltip = doc.createElement("div");
  tooltip.className = "mtrl-scatter-chart__tooltip";
  tooltip.hidden = true;
  tooltip.setAttribute("role", "tooltip");
  figure.append(tooltip);

  const focus = createSvg("circle", { class: "mtrl-chart__focus", hidden: "", r: 7 }, surface.svg);

  let rects = new Map<string, PointRect>();
  let pointData = new Map<string, { x: number; y: number | null }>();
  let table: HTMLTableElement | null = null;

  const xText = (value: number): string => {
    const options = frame.getOptions();
    return options.formatX ? options.formatX(value) : String(value);
  };
  const yText = (value: number): string => {
    const options = frame.getOptions();
    if (options.formatValue) return options.formatValue(value);
    return options.unit ? `${value} ${options.unit}` : String(value);
  };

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

  const pointPayload = (detail: PointDetail): ScatterDetail => ({
    ...detail,
    x: pointData.get(detail.id)?.x ?? 0,
    y: pointData.get(detail.id)?.y ?? null,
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

  const seriesList = (): readonly ScatterSeries[] => frame.getData().series;
  const labelOf = (series: ScatterSeries): string => series.label ?? series.id;

  const drawAxes = (
    width: number,
    height: number,
    xScale: ReturnType<typeof createLinearScale>,
    yScale: ReturnType<typeof createLinearScale>,
  ): void => {
    const options = frame.getOptions();
    drawValueTicks(
      surface.plot,
      width,
      height,
      yScale.ticks(tickCount(height, options.minTickSpacing)),
      yScale,
      yText,
    );
    drawAxisLine(surface.plot, 0, height, width, height);
    drawAxisLine(surface.plot, 0, 0, 0, height);
    drawAxisTicks(
      surface.plot,
      xScale.ticks(tickCount(width, options.minTickSpacing)).map((tick) => ({ at: xScale(tick), label: xText(tick) })),
      height + 18,
    );
    const margin = surface.margin;
    if (options.valueAxisLabel) drawAxisTitle(surface.plot, options.valueAxisLabel, -(margin.left - 14), height / 2, true);
    if (options.xAxisLabel) drawAxisTitle(surface.plot, options.xAxisLabel, width / 2, height + margin.bottom - 6);
  };

  const draw = (): void => {
    const options = frame.getOptions();
    const width = surface.plotWidth;
    const height = surface.plotHeight;
    surface.plot.replaceChildren();
    surface.svg.querySelectorAll("defs").forEach((node) => node.remove());
    rects = new Map();
    pointData = new Map();
    if (width <= 0 || height <= 0) {
      explorer.setPoints([]);
      return;
    }

    const series = seriesList();
    const ids = new Set(series.map((entry) => entry.id));
    const styles = stylesFor(series).filter((style) => ids.has(style.id));
    const styleOf = (id: string): SeriesStyle | undefined => styles.find((style) => style.id === id);

    let xMin = Infinity;
    let xMax = -Infinity;
    let yMin = Infinity;
    let yMax = -Infinity;
    for (const entry of series) {
      for (const point of entry.points) {
        if (point.x < xMin) xMin = point.x;
        if (point.x > xMax) xMax = point.x;
        if (point.y !== null) {
          if (point.y < yMin) yMin = point.y;
          if (point.y > yMax) yMax = point.y;
        }
      }
    }
    if (!Number.isFinite(xMin)) { xMin = 0; xMax = 1; }
    if (!Number.isFinite(yMin)) { yMin = 0; yMax = 1; }
    const xScale = createLinearScale(options.xDomain ?? [xMin, xMax], [0, width], {
      nice: !options.xDomain,
    });
    const yScale = createLinearScale(options.domain ?? [yMin, yMax], [height, 0], {
      includeZero: options.domain ? false : options.includeZero,
      nice: !options.domain,
    });

    drawAxes(width, height, xScale, yScale);

    const points: {
      id: string;
      seriesId: string;
      seriesLabel: string;
      label: string;
      value: number | null;
      unit?: string;
      x: number;
      y: number;
    }[] = [];
    for (const entry of series) {
      const style = styleOf(entry.id);
      if (!style) continue;
      for (const point of entry.points) {
        if (point.y === null) continue;
        const at = xScale(point.x);
        const py = yScale(point.y);
        if (!Number.isFinite(at) || !Number.isFinite(py)) continue;
        const pointId = point.id ?? `${entry.id}:${points.length}`;
        const label = point.label ?? xText(point.x);
        const marker = createMarker(style.marker, {
          cx: at,
          cy: py,
          size: 9,
          fill: style.color,
          stroke: "var(--mtrl-chart-surface)",
          "stroke-width": 1,
          "data-series": entry.id,
          "data-point": pointId,
          "data-marker": style.marker,
        }, surface.plot);
        marker.classList.add("mtrl-scatter-chart__point");
        marker.addEventListener("pointerenter", (event) => {
          const pointerType = (event as PointerEvent).pointerType;
          explorer.point(pointId, pointerType === "touch" ? "touch" : "pointer");
        });
        marker.addEventListener("click", () => explorer.activate(pointId));
        rects.set(pointId, { x: at, y: py });
        pointData.set(pointId, { x: point.x, y: point.y });
        points.push({
          id: pointId,
          seriesId: entry.id,
          seriesLabel: labelOf(entry),
          label,
          value: point.y,
          unit: point.unit ?? options.unit,
          x: surface.margin.left + at,
          y: surface.margin.top + py,
        });
      }
    }

    explorer.setPoints(points);
    const active = explorer.getActive();
    if (active && !tooltip.hidden) positionTooltip({ ...active, source: "keyboard" });

    const flagged = new Set(
      guardSeriesPaints(root, styles, { surface: getComputedStyle(root).backgroundColor, threshold: 3 })
        .filter((e) => e.definition)
        .map((e) => e.id),
    );
    for (const marker of surface.plot.querySelectorAll<SVGElement>(".mtrl-scatter-chart__point")) {
      marker.classList.toggle("mtrl-chart__mark--definition", flagged.has(marker.getAttribute("data-series") ?? ""));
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
    const legend = createLegend(styles, {
      kind: () => "scatter",
      label: (style) => labels.get(style.id) ?? style.id,
    });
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
    const rows: { id: string; label: string; cells: Record<string, number | null> }[] = [];
    for (const series of seriesList()) {
      series.points.forEach((point, index) => {
        rows.push({
          id: point.id ?? `${series.id}:${index}`,
          label: `${labelOf(series)} ${point.label ?? index + 1}`,
          cells: { x: point.x, y: point.y },
        });
      });
    }
    const model = {
      caption: options.title ?? options.ariaLabel,
      rowHeader: "Point",
      series: [{ id: "x", label: "X" }, { id: "y", label: "Y" }],
      rows,
      formats: { x: xText, y: yText } as Record<string, (value: number) => string>,
    };
    if (table) updateDataTable(table, model);
    else {
      table = createDataTable(model);
      tableHost.append(table);
    }
  };

  return {
    render() {
      const options = frame.getOptions();
      const margin = surface.margin;
      margin.top = 16;
      margin.right = 12;
      margin.left = 48 + (options.valueAxisLabel ? 18 : 0);
      margin.bottom = 32 + (options.xAxisLabel ? 18 : 0);

      const styles = stylesFor(seriesList()).filter((style) =>
        seriesList().some((entry) => entry.id === style.id));
      renderLegend(styles);
      renderTable();

      frame.sizeSurface(280);
      draw();
    },
    destroy() {
      explorer.destroy();
    },
  };
};

export const chartScatter: ScatterChartType = {
  name: "scatter",
  className: "mtrl-chart--scatter",
  legacyClassName: "mtrl-scatter-chart",
  defaults: DEFAULT_OPTIONS,
  normalizeData: normalizeScatterData,
  resolveOptions: resolveScatterOptions,
  feature: scatterFeature,
};
