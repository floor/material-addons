// src/components/chart/line.ts
//
// The line and area chart type: one or more series over a category, linear or
// time x axis, drawn as lines or filled areas. Series ids keep their colour
// slot and their dash or hatch for the lifetime of the chart; every figure
// carries a native data table and one keyboard-navigable point explorer.

import { createDataTable, describePoint, updateDataTable } from "./shared/a11y";
import { drawAxisLine, drawAxisTicks, drawAxisTitle, drawValueTicks } from "./shared/axes";
import { guardSeriesPaints } from "./shared/contrast";
import { createLegend } from "./shared/legend";
import { createPointExplorer } from "./shared/navigate";
import { createBandScale, createLinearScale, createTimeScale, tickCount } from "./shared/scale";
import { createHatches, createSvg } from "./shared/svg";
import { createSeriesStyles, type SeriesStyle } from "./shared/theme";
import type { PointDetail } from "./shared/types";
import { finiteValue, positive } from "./config";
import { CHART_EVENTS } from "./constants";
import type {
  ChartFrame,
  ChartRenderer,
  LineChartType,
  LineData,
  LineDetail,
  LineEvents,
  LineOptions,
  LinePoint,
  LineResolvedOptions,
  LineSeries,
  LineX,
  LineXScale,
} from "./types";

interface PointRect {
  x: number;
  y: number;
}

interface XAxis {
  position: (x: LineX) => number;
  ticks: { at: number; label: string }[];
  scale: LineXScale;
}

interface Segment {
  point: LinePoint;
  at: number;
  y: number;
}

const DEFAULT_OPTIONS: LineResolvedOptions = {
  area: false,
  ariaLabel: "Line chart",
  legend: true,
  table: true,
  height: 280,
  minTickSpacing: 44,
  includeZero: false,
};

const isDate = (value: unknown): value is Date =>
  value instanceof Date || Object.prototype.toString.call(value) === "[object Date]";

const validX = (value: unknown): LineX | null => {
  if (typeof value === "string") return value === "" ? null : value;
  if (isDate(value)) return Number.isFinite(new Date(value as Date).getTime()) ? value : null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  return null;
};

const xKey = (value: LineX): string => (isDate(value) ? new Date(value as Date).toISOString() : String(value));

const xNumber = (value: LineX): number =>
  isDate(value) ? new Date(value as Date).getTime() : typeof value === "number" ? value : Number.NaN;

const normalizeLineData = (data?: LineData): LineData => {
  const input: readonly LineSeries[] = Array.isArray(data?.series) ? data.series : [];
  const series = input
    .filter((entry) => entry && typeof entry.id === "string" && entry.id !== "" && Array.isArray(entry.points))
    .map((entry) => ({
      id: entry.id,
      label: entry.label,
      points: entry.points
        .map((point): LinePoint | null => {
          const x = point ? validX(point.x) : null;
          if (x === null) return null;
          return {
            id: typeof point.id === "string" && point.id !== "" ? point.id : `${xKey(x)}:${entry.id}`,
            x,
            y: finiteValue(point.y),
            label: point.label,
            unit: typeof point.unit === "string" && point.unit !== "" ? point.unit : undefined,
          };
        })
        .filter((point): point is LinePoint => point !== null),
    }));
  const categories = Array.isArray(data?.categories)
    ? data.categories.filter((c): c is string => typeof c === "string")
    : undefined;
  return { series, categories };
};

const inferXScale = (data: LineData): LineXScale => {
  for (const series of data.series) {
    for (const point of series.points) {
      if (isDate(point.x)) return "time";
      if (typeof point.x === "number") return "linear";
      return "category";
    }
  }
  return "category";
};

const xValues = (data: LineData, scale: LineXScale): LineX[] => {
  if (scale === "category") {
    const values: string[] = [];
    const add = (value: string): void => {
      if (!values.includes(value)) values.push(value);
    };
    if (data.categories) data.categories.forEach(add);
    for (const series of data.series) {
      for (const point of series.points) {
        if (typeof point.x === "string") add(point.x);
      }
    }
    return values;
  }
  const seen = new Map<string, LineX>();
  for (const series of data.series) {
    for (const point of series.points) {
      const key = xKey(point.x);
      if (!seen.has(key)) seen.set(key, point.x);
    }
  }
  return [...seen.values()].sort((a, b) => xNumber(a) - xNumber(b));
};

const resolveLineOptions = (
  patched: LineOptions = {},
  base?: LineResolvedOptions,
): LineResolvedOptions => {
  const prev = base ?? DEFAULT_OPTIONS;
  const domain = patched.domain === undefined
    ? prev.domain
    : (Array.isArray(patched.domain) && patched.domain.length === 2 && patched.domain.every(Number.isFinite)
      ? [patched.domain[0], patched.domain[1]] as const
      : undefined);
  const xScale = patched.xScale === undefined
    ? prev.xScale
    : (patched.xScale === "category" || patched.xScale === "linear" || patched.xScale === "time"
      ? patched.xScale
      : undefined);
  return {
    area: patched.area === undefined ? prev.area : patched.area === true,
    xScale,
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
    domain,
  };
};

const lineFeature = (frame: ChartFrame<LineData, LineResolvedOptions, LineEvents>): ChartRenderer => {
  const { element: root, legendHost, figure, tableHost, surface, status } = frame;
  const doc = root.ownerDocument;

  const styleIds: string[] = [];
  const stylesFor = (series: readonly LineSeries[]): SeriesStyle[] => {
    for (const entry of series) {
      if (!styleIds.includes(entry.id)) styleIds.push(entry.id);
    }
    return createSeriesStyles(styleIds.map((id) => ({ id })));
  };

  Object.assign(surface.margin, { top: 16, right: 12, bottom: 32, left: 48 });
  surface.svg.classList.add("mtrl-chart__plot--line");

  const tooltip = doc.createElement("div");
  tooltip.className = "mtrl-line-chart__tooltip";
  tooltip.hidden = true;
  tooltip.setAttribute("role", "tooltip");
  figure.append(tooltip);

  const marker = createSvg("circle", { class: "mtrl-chart__focus", hidden: "", r: 5 }, surface.svg);

  let rects = new Map<string, PointRect>();
  let pointXs = new Map<string, LineX>();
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

  const pointPayload = (detail: PointDetail): LineDetail => ({
    ...detail,
    x: pointXs.get(detail.id) ?? "",
  });

  const explorer = createPointExplorer({
    root,
    points: [],
    marker,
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

  const seriesList = (): readonly LineSeries[] => frame.getData().series;
  const labelOf = (series: LineSeries): string => series.label ?? series.id;
  const pointMaps = (series: readonly LineSeries[]): Map<string, Map<string, LinePoint>> =>
    new Map(series.map((entry) => [entry.id, new Map(entry.points.map((point) => [xKey(point.x), point]))]));
  const labelForX = (x: LineX): string => {
    const key = xKey(x);
    for (const series of seriesList()) {
      const point = series.points.find((entry) => xKey(entry.x) === key);
      if (point?.label) return point.label;
    }
    const options = frame.getOptions();
    return options.formatX ? options.formatX(x) : isDate(x) ? new Date(x).toLocaleDateString() : String(x);
  };

  const buildXAxis = (width: number): XAxis => {
    const data = frame.getData();
    const options = frame.getOptions();
    const scale = options.xScale ?? inferXScale(data);
    const values = xValues(data, scale);
    if (scale === "linear" || scale === "time") {
      const numbers = values.map((value) => xNumber(value)).filter((value) => Number.isFinite(value));
      const lo = numbers.length ? Math.min(...numbers) : 0;
      const hi = numbers.length ? Math.max(...numbers) : 1;
      if (scale === "linear") {
        const linear = createLinearScale([lo, hi], [0, width], { nice: true });
        return {
          scale,
          position: (x) => linear(xNumber(x)),
          ticks: linear.ticks(tickCount(width, options.minTickSpacing)).map((value) => ({
            at: linear(value),
            label: options.formatX ? options.formatX(value) : String(value),
          })),
        };
      }
      const time = createTimeScale([new Date(lo), new Date(hi)], [0, width], {
        format: (value) => (options.formatX ? options.formatX(value) : value.toLocaleDateString()),
      });
      return {
        scale,
        position: (x) => time(isDate(x) ? x : new Date(xNumber(x))),
        ticks: time.ticks(tickCount(width, options.minTickSpacing)).map((value) => ({
          at: time(value),
          label: time.format(value),
        })),
      };
    }
    const band = createBandScale(values.map((value) => String(value)), [0, width], {
      paddingInner: 0.2, paddingOuter: 0.1,
    });
    const position = (x: LineX): number => {
      const start = band(String(x));
      return start === undefined ? Number.NaN : start + band.bandwidth / 2;
    };
    return {
      scale,
      position,
      ticks: values.map((value) => ({ at: position(value), label: labelForX(value) })),
    };
  };

  const drawAxes = (
    width: number,
    height: number,
    valueScale: ReturnType<typeof createLinearScale>,
    axis: XAxis,
  ): void => {
    const options = frame.getOptions();
    drawValueTicks(
      surface.plot,
      width,
      height,
      valueScale.ticks(tickCount(height, options.minTickSpacing)),
      valueScale,
      (tick) => (options.formatValue ? options.formatValue(tick) : String(tick)),
    );
    drawAxisLine(surface.plot, 0, height, width, height);
    drawAxisTicks(surface.plot, axis.ticks, height + 18);
    const margin = surface.margin;
    if (options.valueAxisLabel) drawAxisTitle(surface.plot, options.valueAxisLabel, -(margin.left - 14), height / 2, true);
    if (options.xAxisLabel) drawAxisTitle(surface.plot, options.xAxisLabel, width / 2, height + margin.bottom - 6);
  };

  const segmentsOf = (
    series: LineSeries,
    values: LineX[],
    position: (x: LineX) => number,
    valueScale: ReturnType<typeof createLinearScale>,
  ): Segment[][] => {
    const segments: Segment[][] = [];
    let run: Segment[] = [];
    const points = new Map(series.points.map((point) => [xKey(point.x), point]));
    for (const x of values) {
      const point = points.get(xKey(x));
      if (!point || point.y === null) {
        if (run.length) segments.push(run);
        run = [];
        continue;
      }
      const at = position(point.x);
      if (!Number.isFinite(at)) continue;
      run.push({ point, at, y: valueScale(point.y) });
    }
    if (run.length) segments.push(run);
    return segments;
  };

  const draw = (): void => {
    const data = frame.getData();
    const options = frame.getOptions();
    const width = surface.plotWidth;
    const height = surface.plotHeight;
    surface.plot.replaceChildren();
    surface.svg.querySelectorAll("defs").forEach((node) => node.remove());
    rects = new Map();
    pointXs = new Map();
    if (width <= 0 || height <= 0) {
      explorer.setPoints([]);
      return;
    }

    const values = xValues(data, options.xScale ?? inferXScale(data));
    const series = seriesList();
    const maps = pointMaps(series);
    const ids = new Set(series.map((entry) => entry.id));
    const styles = stylesFor(series).filter((style) => ids.has(style.id));
    const styleOf = (id: string): SeriesStyle | undefined => styles.find((style) => style.id === id);
    const axis = buildXAxis(width);

    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    for (const entry of series) {
      for (const point of entry.points) {
        if (point.y === null) continue;
        min = Math.min(min, point.y);
        max = Math.max(max, point.y);
      }
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      min = 0;
      max = 1;
    }
    const domain = options.domain ?? [min, max];
    const valueScale = createLinearScale(domain, [height, 0], {
      includeZero: options.domain ? false : options.includeZero,
      nice: !options.domain,
    });

    drawAxes(width, height, valueScale, axis);
    const hatches = options.area ? createHatches(surface.svg, styles) : new Map<string, string | null>();
    const fillOf = (id: string): string => hatches.get(id) ?? styleOf(id)?.color ?? "currentColor";

    if (options.area) {
      for (const entry of [...series].reverse()) {
        const style = styleOf(entry.id);
        if (!style) continue;
        const segments = segmentsOf(entry, values, axis.position, valueScale);
        segments.forEach((segment, at) => {
          const d = [
            `M ${segment[0].at} ${height}`,
            ...segment.map((step) => `L ${step.at} ${step.y}`),
            `L ${segment[segment.length - 1].at} ${height}`,
            "Z",
          ].join(" ");
          const path = createSvg("path", {
            class: "mtrl-chart__mark mtrl-chart__mark--area",
            d,
            fill: fillOf(entry.id),
            "data-series": entry.id,
            "data-hatch": style.hatch,
            "data-paint": fillOf(entry.id),
            "data-segment": at,
          }, surface.plot);
          path.style.setProperty("--mtrl-line-stroke", style.color);
        });
      }
    }

    for (const entry of series) {
      const style = styleOf(entry.id);
      if (!style) continue;
      const segments = segmentsOf(entry, values, axis.position, valueScale);
      const d = segments
        .map((segment) => segment.map((step, at) => `${at === 0 ? "M" : "L"} ${step.at} ${step.y}`).join(" "))
        .join(" ");
      if (!d) continue;
      const path = createSvg("path", {
        class: "mtrl-chart__mark mtrl-chart__mark--line",
        d,
        fill: "none",
        "data-series": entry.id,
        "data-dash": style.dash ?? "solid",
        "data-segments": segments.length,
      }, surface.plot);
      path.style.setProperty("--mtrl-line-stroke", style.color);
      if (style.dash) path.setAttribute("stroke-dasharray", style.dash);
    }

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
    for (const x of values) {
      const key = xKey(x);
      for (const entry of series) {
        const point = maps.get(entry.id)?.get(key);
        if (!point || point.y === null) continue;
        const at = axis.position(point.x);
        const py = valueScale(point.y);
        if (!Number.isFinite(at) || !Number.isFinite(py)) continue;
        const pointId = point.id ?? `${key}:${entry.id}`;
        const hit = createSvg("circle", {
          class: "mtrl-chart__hit",
          cx: at,
          cy: py,
          r: 9,
          fill: "transparent",
          "data-point": pointId,
        }, surface.plot);
        hit.addEventListener("pointerenter", (event) => {
          const pointerType = (event as PointerEvent).pointerType;
          explorer.point(pointId, pointerType === "touch" ? "touch" : "pointer");
        });
        hit.addEventListener("click", () => explorer.activate(pointId));
        const label = labelForX(x);
        rects.set(pointId, { x: at, y: py });
        pointXs.set(pointId, x);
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
    for (const mark of surface.plot.querySelectorAll<SVGElement>(".mtrl-chart__mark")) {
      mark.classList.toggle("mtrl-chart__mark--definition", flagged.has(mark.getAttribute("data-series") ?? ""));
    }
  };

  const renderLegend = (styles: SeriesStyle[]): void => {
    legendHost.replaceChildren();
    const options = frame.getOptions();
    if (!options.legend) {
      legendHost.hidden = true;
      return;
    }
    legendHost.hidden = false;
    const labels = new Map(seriesList().map((series) => [series.id, labelOf(series)]));
    const legend = createLegend(styles, {
      kind: () => (options.area ? "area" : "line"),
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
    const data = frame.getData();
    const series = seriesList().map((entry) => ({ id: entry.id, label: labelOf(entry) }));
    const scale = options.xScale ?? inferXScale(data);
    const values = xValues(data, scale);
    const maps = pointMaps(seriesList());
    const rows = values.map((x) => {
      const key = xKey(x);
      return {
        id: key,
        label: labelForX(x),
        cells: Object.fromEntries(seriesList().map((entry) => [entry.id, maps.get(entry.id)?.get(key)?.y ?? null])),
      };
    });
    const rowHeader = options.xAxisLabel
      ?? (scale === "time" ? "Date" : scale === "linear" ? "X" : "Category");
    const model = {
      caption: options.title ?? options.ariaLabel,
      rowHeader,
      series,
      rows,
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
      const options = frame.getOptions();
      root.classList.toggle("mtrl-line-chart--area", options.area);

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

export const chartLine: LineChartType = {
  name: "line",
  className: "mtrl-chart--line",
  legacyClassName: "mtrl-line-chart",
  defaults: DEFAULT_OPTIONS,
  normalizeData: normalizeLineData,
  resolveOptions: resolveLineOptions,
  feature: lineFeature,
};
