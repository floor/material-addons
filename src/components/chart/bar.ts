// src/components/chart/bar.ts
//
// The bar chart type: grouped or stacked columns (or horizontal bars) over a
// category axis. Series ids keep their colour slot, dash, marker and hatch for
// the lifetime of the chart; every figure carries a native data table and one
// keyboard-navigable point explorer.

import { createDataTable, describePoint, updateDataTable } from "./shared/a11y";
import { guardSeriesPaints } from "./shared/contrast";
import { createLegend } from "./shared/legend";
import { createPointExplorer } from "./shared/navigate";
import { createBandScale, createLinearScale, tickCount } from "./shared/scale";
import { createHatches, createSvg } from "./shared/svg";
import { createSeriesStyles, type SeriesStyle } from "./shared/theme";
import type { PointDetail } from "./shared/types";
import { finiteValue, positive } from "./config";
import { CHART_EVENTS } from "./constants";
import type {
  BarChartType,
  BarData,
  BarDetail,
  BarEvents,
  BarOptions,
  BarPoint,
  BarResolvedOptions,
  BarSeries,
  ChartFrame,
  ChartRenderer,
} from "./types";

interface PointRect {
  x: number;
  y: number;
}

const DEFAULT_OPTIONS: BarResolvedOptions = {
  orientation: "vertical",
  stacked: false,
  includeZero: true,
  height: 280,
  minTickSpacing: 44,
  legend: true,
  table: true,
  ariaLabel: "Bar chart",
};

const resolveDomain = (domain?: readonly [number, number]): readonly [number, number] | undefined =>
  Array.isArray(domain) && domain.length === 2 && domain.every((value) => Number.isFinite(value))
    ? [domain[0], domain[1]] as const
    : undefined;

const normalizeBarData = (data?: BarData): BarData => {
  const input: readonly BarSeries[] = Array.isArray(data?.series) ? data.series : [];
  const series = input
    .filter((entry) => entry && typeof entry.id === "string" && entry.id !== "" && Array.isArray(entry.points))
    .map((entry) => ({
      id: entry.id,
      label: entry.label,
      points: entry.points
        .filter((point) => point && typeof point.category === "string")
        .map((point) => ({
          id: typeof point.id === "string" && point.id !== "" ? point.id : `${point.category}:${entry.id}`,
          category: point.category,
          value: finiteValue(point.value),
          label: point.label,
          unit: typeof point.unit === "string" && point.unit !== "" ? point.unit : undefined,
        })),
    }));
  const categories = Array.isArray(data?.categories)
    ? data.categories.filter((category): category is string => typeof category === "string")
    : undefined;
  return { categories, series };
};

const resolveBarOptions = (
  options: BarOptions = {},
  previous?: BarResolvedOptions,
): BarResolvedOptions => {
  const base: BarResolvedOptions = previous ?? DEFAULT_OPTIONS;
  const orientation = options.orientation === undefined
    ? base.orientation
    : (options.orientation === "horizontal" ? "horizontal" : "vertical");
  return {
    ...base,
    ...options,
    orientation,
    stacked: options.stacked === undefined ? base.stacked : options.stacked === true,
    title: options.title === undefined ? base.title : options.title || undefined,
    summary: options.summary === undefined ? base.summary : options.summary || undefined,
    ariaLabel: options.ariaLabel === undefined ? base.ariaLabel : String(options.ariaLabel) || DEFAULT_OPTIONS.ariaLabel,
    unit: options.unit === undefined ? base.unit : options.unit || undefined,
    categoryAxisLabel: options.categoryAxisLabel === undefined ? base.categoryAxisLabel : options.categoryAxisLabel || undefined,
    valueAxisLabel: options.valueAxisLabel === undefined ? base.valueAxisLabel : options.valueAxisLabel || undefined,
    includeZero: options.includeZero === undefined ? base.includeZero : options.includeZero !== false,
    domain: options.domain === undefined ? base.domain : resolveDomain(options.domain),
    height: options.height === undefined ? base.height : positive(options.height, base.height),
    minTickSpacing: options.minTickSpacing === undefined
      ? base.minTickSpacing
      : positive(options.minTickSpacing, base.minTickSpacing),
    legend: options.legend === undefined ? base.legend : options.legend !== false,
    table: options.table === undefined ? base.table : options.table !== false,
  };
};

const orderedCategories = (data: BarData): string[] => {
  const seen = new Set<string>();
  const order: string[] = [];
  for (const key of data.categories ?? []) {
    if (!seen.has(key)) {
      seen.add(key);
      order.push(key);
    }
  }
  for (const series of data.series) {
    for (const point of series.points) {
      if (!seen.has(point.category)) {
        seen.add(point.category);
        order.push(point.category);
      }
    }
  }
  return order;
};

const barFeature = (frame: ChartFrame<BarData, BarResolvedOptions, BarEvents>): ChartRenderer => {
  const { element: root, legendHost, figure, tableHost, surface, status } = frame;
  const doc = root.ownerDocument;

  // The series id order is fixed at first sight, so every cue stays with its
  // series when an update adds or removes one.
  const styleIds: string[] = [];
  const stylesFor = (series: readonly BarSeries[]): SeriesStyle[] => {
    for (const entry of series) {
      if (!styleIds.includes(entry.id)) styleIds.push(entry.id);
    }
    return createSeriesStyles(styleIds.map((id) => ({ id })));
  };

  Object.assign(surface.margin, { top: 16, right: 12, bottom: 32, left: 48 });
  surface.svg.classList.add("mtrl-chart__plot--bar");

  const tooltip = doc.createElement("div");
  tooltip.className = "mtrl-bar-chart__tooltip";
  tooltip.hidden = true;
  tooltip.setAttribute("role", "tooltip");
  figure.append(tooltip);

  const marker = createSvg("circle", { class: "mtrl-chart__focus", hidden: "", r: 5 }, surface.svg);

  let rects = new Map<string, PointRect>();
  let pointCategories = new Map<string, string>();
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

  const pointPayload = (detail: PointDetail): BarDetail => ({
    ...detail,
    category: pointCategories.get(detail.id) ?? "",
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

  const categories = (): string[] => orderedCategories(frame.getData());
  const seriesList = (): readonly BarSeries[] => frame.getData().series;
  const labelOf = (series: BarSeries): string => series.label ?? series.id;
  const labelFor = (category: string): string => {
    for (const series of seriesList()) {
      const point = series.points.find((entry) => entry.category === category);
      if (point?.label) return point.label;
    }
    return category;
  };
  const pointAt = (series: BarSeries, category: string): BarPoint | null =>
    series.points.find((entry) => entry.category === category) ?? null;

  const attach = (mark: SVGElement, pointId: string): void => {
    mark.addEventListener("pointerenter", (event) => {
      const pointerType = (event as PointerEvent).pointerType;
      explorer.point(pointId, pointerType === "touch" ? "touch" : "pointer");
    });
    mark.addEventListener("click", () => explorer.activate(pointId));
  };

  const drawAxes = (
    width: number,
    height: number,
    valueScale: ReturnType<typeof createLinearScale>,
    band: ReturnType<typeof createBandScale>,
    categoryKeys: string[],
    horizontal: boolean,
  ): void => {
    const options = frame.getOptions();
    const range = horizontal ? width : height;
    for (const tick of valueScale.ticks(tickCount(range, options.minTickSpacing))) {
      const at = valueScale(tick);
      const text = createSvg("text", {
        class: "mtrl-chart__tick-label",
        x: horizontal ? at : -8,
        y: horizontal ? height + 16 : at + 3,
        "text-anchor": horizontal ? "middle" : "end",
      }, surface.plot);
      text.textContent = options.formatValue ? options.formatValue(tick) : String(tick);
      createSvg("line", {
        class: "mtrl-chart__grid-line",
        x1: horizontal ? at : 0,
        x2: horizontal ? at : width,
        y1: horizontal ? 0 : at,
        y2: horizontal ? height : at,
      }, surface.plot);
    }
    if (horizontal) {
      createSvg("line", { class: "mtrl-chart__axis-line", x1: 0, x2: 0, y1: 0, y2: height }, surface.plot);
      for (const key of categoryKeys) {
        const start = band(key) ?? 0;
        const text = createSvg("text", {
          class: "mtrl-chart__tick-label",
          x: -8,
          y: start + band.bandwidth / 2 + 3,
          "text-anchor": "end",
        }, surface.plot);
        text.textContent = labelFor(key);
      }
    } else {
      createSvg("line", { class: "mtrl-chart__axis-line", x1: 0, x2: width, y1: height, y2: height }, surface.plot);
      for (const key of categoryKeys) {
        const start = band(key) ?? 0;
        const text = createSvg("text", {
          class: "mtrl-chart__tick-label",
          x: start + band.bandwidth / 2,
          y: height + 18,
          "text-anchor": "middle",
        }, surface.plot);
        text.textContent = labelFor(key);
      }
    }
    const margin = surface.margin;
    const axisTitle = (text: string, x: number, y: number, vertical = false): void => {
      const node = createSvg("text", {
        class: "mtrl-chart__axis-title",
        x,
        y,
        "text-anchor": "middle",
        transform: vertical ? `rotate(-90 ${x} ${y})` : undefined,
      }, surface.plot);
      node.textContent = text;
    };
    if (horizontal) {
      if (options.categoryAxisLabel) {
        axisTitle(options.categoryAxisLabel, -(margin.left - 14), height / 2, true);
      }
      if (options.valueAxisLabel) {
        axisTitle(options.valueAxisLabel, width / 2, height + margin.bottom - 6);
      }
    } else {
      if (options.valueAxisLabel) {
        axisTitle(options.valueAxisLabel, -(margin.left - 14), height / 2, true);
      }
      if (options.categoryAxisLabel) {
        axisTitle(options.categoryAxisLabel, width / 2, height + margin.bottom - 6);
      }
    }
  };

  const draw = (): void => {
    const options = frame.getOptions();
    const width = surface.plotWidth;
    const height = surface.plotHeight;
    surface.plot.replaceChildren();
    surface.svg.querySelectorAll("defs").forEach((node) => node.remove());
    rects = new Map();
    pointCategories = new Map();
    if (width <= 0 || height <= 0) {
      explorer.setPoints([]);
      return;
    }

    const keys = categories();
    const series = seriesList();
    const ids = new Set(series.map((entry) => entry.id));
    const styles = stylesFor(series).filter((style) => ids.has(style.id));
    const horizontal = options.orientation === "horizontal";
    const stacked = options.stacked;
    const band = createBandScale(
      keys,
      horizontal ? [0, height] : [0, width],
      { paddingInner: 0.28, paddingOuter: 0.08 },
    );

    let min = 0;
    let max = 0;
    if (stacked) {
      for (const key of keys) {
        let pos = 0;
        let neg = 0;
        for (const entry of series) {
          const point = pointAt(entry, key);
          if (!point || point.value === null) continue;
          if (point.value >= 0) pos += point.value;
          else neg += point.value;
        }
        max = Math.max(max, pos);
        min = Math.min(min, neg);
      }
    } else {
      for (const entry of series) {
        for (const point of entry.points) {
          if (point.value === null) continue;
          max = Math.max(max, point.value);
          min = Math.min(min, point.value);
        }
      }
    }
    if (max === 0 && min === 0) max = 1;
    const domain = options.domain ?? [min, max];
    const valueScale = createLinearScale(
      domain,
      horizontal ? [0, width] : [height, 0],
      { includeZero: options.domain ? false : options.includeZero, nice: !options.domain },
    );

    drawAxes(width, height, valueScale, band, keys, horizontal);
    const hatches = createHatches(surface.svg, styles);
    const styleOf = (id: string): SeriesStyle | undefined => styles.find((style) => style.id === id);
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

    const paint = (id: string): string => {
      const style = styleOf(id);
      return hatches.get(id) ?? style?.color ?? "currentColor";
    };

    keys.forEach((key) => {
      const start = band(key) ?? 0;
      const thickness = band.bandwidth;
      if (stacked) {
        let pos = 0;
        let neg = 0;
        const depth = Math.max(2, thickness * 0.72);
        const offset = start + (thickness - depth) / 2;
        series.forEach((entry) => {
          const point = pointAt(entry, key);
          if (!point || point.value === null) return;
          const value = point.value;
          const pointId = point.id ?? `${key}:${entry.id}`;
          let from = 0;
          let to = 0;
          if (value >= 0) {
            from = pos;
            to = pos + value;
            pos = to;
          } else {
            from = neg;
            to = neg + value;
            neg = to;
          }
          const a = valueScale(from);
          const b = valueScale(to);
          const mark = createSvg("rect", {
            class: "mtrl-chart__mark mtrl-chart__mark--separated",
            x: horizontal ? Math.min(a, b) : offset,
            y: horizontal ? offset : Math.min(a, b),
            width: horizontal ? Math.abs(b - a) : depth,
            height: horizontal ? depth : Math.abs(b - a),
            "data-series": entry.id,
            "data-point": pointId,
            "data-hatch": styleOf(entry.id)?.hatch ?? "none",
            fill: paint(entry.id),
          }, surface.plot);
          mark.dataset.paint = paint(entry.id);
          attach(mark, pointId);
          const centerX = horizontal ? (a + b) / 2 : offset + depth / 2;
          const centerY = horizontal ? offset + depth / 2 : (a + b) / 2;
          rects.set(pointId, { x: centerX, y: centerY });
          pointCategories.set(pointId, point.category);
          points.push({
            id: pointId,
            seriesId: entry.id,
            seriesLabel: labelOf(entry),
            label: labelFor(key),
            value,
            unit: point.unit ?? options.unit,
            x: surface.margin.left + centerX,
            y: surface.margin.top + centerY,
          });
        });
        return;
      }

      const count = Math.max(1, series.length);
      const barWidth = Math.max(2, (thickness / count) * 0.86);
      const groupStart = start + (thickness - barWidth * count) / 2;
      series.forEach((entry, at) => {
        const point = pointAt(entry, key);
        if (!point || point.value === null) return;
        const value = point.value;
        const pointId = point.id ?? `${key}:${entry.id}`;
        const end = valueScale(value);
        const zero = valueScale(0);
        const mark = createSvg("rect", {
          class: "mtrl-chart__mark mtrl-chart__mark--separated",
          x: horizontal ? Math.min(zero, end) : groupStart + at * barWidth,
          y: horizontal ? groupStart + at * barWidth : Math.min(zero, end),
          width: horizontal ? Math.max(1, Math.abs(end - zero)) : Math.max(1, barWidth - 1.5),
          height: horizontal ? Math.max(1, barWidth - 1.5) : Math.max(1, Math.abs(end - zero)),
          "data-series": entry.id,
          "data-point": pointId,
          "data-hatch": styleOf(entry.id)?.hatch ?? "none",
          fill: paint(entry.id),
        }, surface.plot);
        mark.dataset.paint = paint(entry.id);
        attach(mark, pointId);
        const centerX = horizontal ? (zero + end) / 2 : groupStart + at * barWidth + (barWidth - 1.5) / 2;
        const centerY = horizontal ? groupStart + at * barWidth + (barWidth - 1.5) / 2 : (zero + end) / 2;
        rects.set(pointId, { x: centerX, y: centerY });
        pointCategories.set(pointId, point.category);
        points.push({
          id: pointId,
          seriesId: entry.id,
          seriesLabel: labelOf(entry),
          label: labelFor(key),
          value,
          unit: point.unit ?? options.unit,
          x: surface.margin.left + centerX,
          y: surface.margin.top + centerY,
        });
      });
    });

    explorer.setPoints(points);
    const active = explorer.getActive();
    if (active && !tooltip.hidden) {
      positionTooltip({
        id: active.id,
        seriesId: active.seriesId,
        seriesLabel: active.seriesLabel,
        label: active.label,
        value: active.value,
        unit: active.unit,
        source: "keyboard",
      });
    }

    const surfaceColor = getComputedStyle(root).backgroundColor;
    const guarded = guardSeriesPaints(root, styles, { surface: surfaceColor, threshold: 3 });
    const flagged = new Set(guarded.filter((entry) => entry.definition).map((entry) => entry.id));
    for (const mark of Array.from(surface.plot.querySelectorAll<SVGElement>(".mtrl-chart__mark"))) {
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
    const series = seriesList().map((entry) => ({ id: entry.id, label: labelOf(entry) }));
    const rows = categories().map((category) => ({
      id: category,
      label: labelFor(category),
      cells: Object.fromEntries(seriesList().map((entry) => [entry.id, pointAt(entry, category)?.value ?? null])),
    }));
    const model = {
      caption: options.title ?? options.ariaLabel,
      rowHeader: options.categoryAxisLabel ?? "Category",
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
      root.classList.toggle("mtrl-bar-chart--horizontal", options.orientation === "horizontal");
      root.classList.toggle("mtrl-bar-chart--stacked", options.stacked);

      const horizontalLayout = options.orientation === "horizontal";
      const margin = surface.margin;
      margin.top = 16;
      margin.right = 12;
      const leftLabel = horizontalLayout ? options.categoryAxisLabel : options.valueAxisLabel;
      const bottomLabel = horizontalLayout ? options.valueAxisLabel : options.categoryAxisLabel;
      margin.left = (horizontalLayout ? 96 : 48) + (leftLabel ? 18 : 0);
      margin.bottom = 32 + (bottomLabel ? 18 : 0);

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

export const chartBar: BarChartType = {
  name: "bar",
  className: "mtrl-chart--bar",
  legacyClassName: "mtrl-bar-chart",
  defaults: DEFAULT_OPTIONS,
  normalizeData: normalizeBarData,
  resolveOptions: resolveBarOptions,
  feature: barFeature,
};
