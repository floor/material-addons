// src/components/bar-chart/bar-chart.ts

/**
 * The bar chart: grouped or stacked columns (or horizontal bars) over a
 * category axis, built on the shared chart core. Series ids keep their colour
 * slot, dash, marker and hatch for the lifetime of the chart; every figure
 * carries a native data table and one keyboard-navigable point explorer.
 *
 * The component owns one set of stable nodes (title, summary, legend, plot,
 * table, status, tooltip) and re-renders only their contents, so an update
 * preserves the active point and its focus.
 */

import { createBase, pipe, withElement, withEvents, withLifecycle } from "material/core/compose";
import {
  createBandScale,
  createDataTable,
  createHatches,
  createLegend,
  createLinearScale,
  createLiveStatus,
  createPlotSurface,
  createPointExplorer,
  createSeriesStyles,
  createSvg,
  describePoint,
  guardSeriesPaints,
  tickCount,
  updateDataTable,
} from "../../core/charts";
import type { PointDetail, SeriesStyle } from "../../core/charts";
import { BAR_CHART_DEFAULTS, BAR_CHART_EVENTS, BAR_CHART_MODIFIERS } from "./constants";
import { createSettings, getElementConfig, normalizeData, orderedCategories, resolveOptions, type BarChartSettings } from "./config";
import type {
  BarChartComponent,
  BarChartConfig,
  BarChartData,
  BarChartOptions,
  BarChartPoint,
  BarChartPointDetail,
  BarChartSeries,
} from "./types";

export type { BarChartComponent };

interface BarChartHost {
  element: HTMLElement;
  getClass: (name: string) => string;
  emit: (event: string, data?: unknown) => void;
}

interface PointRect {
  x: number;
  y: number;
}

interface BarChartCore {
  settings: BarChartSettings;
  render: () => void;
  update: (next: { data?: BarChartData; options?: BarChartOptions }) => void;
  setData: (data: BarChartData) => void;
  setOptions: (options: BarChartOptions) => void;
  getData: () => BarChartData;
  getOptions: () => BarChartOptions;
  destroy: () => void;
}

const element = <K extends keyof HTMLElementTagNameMap>(
  document: Document,
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

const withBarChartCore =
  (settings: BarChartSettings) =>
  (component: BarChartHost): BarChartHost & { chart: BarChartCore } => {
    const root = component.element;
    const doc = root.ownerDocument;
    let current = settings;
    let destroyed = false;
    // The series id order is fixed at first sight, so every cue stays with its
    // series when an update adds or removes one.
    const styleIds: string[] = [];
    const stylesFor = (series: readonly BarChartSeries[]): SeriesStyle[] => {
      for (const entry of series) {
        if (!styleIds.includes(entry.id)) styleIds.push(entry.id);
      }
      return createSeriesStyles(styleIds.map((id) => ({ id })));
    };

    const title = element(doc, "h3", "mtrl-chart__title");
    const summary = element(doc, "p", "mtrl-chart__summary");
    const legendHost = element(doc, "div");
    const figure = element(doc, "div", "mtrl-chart__figure");
    const tableHost = element(doc, "div");
    const tooltip = element(doc, "div", "mtrl-bar-chart__tooltip");
    tooltip.hidden = true;
    tooltip.setAttribute("role", "tooltip");
    const status = createLiveStatus();
    root.append(title, summary, legendHost, figure, tableHost, status.element);

    const surface = createPlotSurface(figure, {
      margin: { ...BAR_CHART_DEFAULTS.MARGIN },
      decorative: current.options.table,
    });
    surface.svg.classList.add("mtrl-chart__plot--bar");
    figure.append(tooltip);
    const marker = createSvg("circle", { class: "mtrl-chart__focus", hidden: "", r: 5 }, surface.svg);

    let rects = new Map<string, PointRect>();
    // The category each drawn point id belongs to, for the typed event detail.
    let pointCategories = new Map<string, string>();
    let table: HTMLTableElement | null = null;

    const positionTooltip = (detail: PointDetail): void => {
      const rect = rects.get(detail.id);
      if (!rect) {
        tooltip.hidden = true;
        return;
      }
      tooltip.hidden = false;
      tooltip.style.left = `${Math.round(surface.margin.left + rect.x)}px`;
      tooltip.style.top = `${Math.round(surface.margin.top + rect.y)}px`;
      tooltip.textContent = describePoint(detail, {
        unit: detail.unit ?? current.options.unit,
        format: current.options.formatValue,
      });
    };

    const pointPayload = (detail: PointDetail): BarChartPointDetail => ({
      ...detail,
      category: pointCategories.get(detail.id) ?? "",
    });

    const explorer = createPointExplorer({
      root,
      points: [],
      marker,
      status,
      tooltip,
      label: current.options.ariaLabel,
      onChange: (detail) => {
        positionTooltip(detail);
        const payload = pointPayload(detail);
        component.emit(BAR_CHART_EVENTS.POINT_FOCUS, payload);
        current.onPointFocus?.(payload);
        current.on?.[BAR_CHART_EVENTS.POINT_FOCUS]?.(payload);
      },
      onActivate: (detail) => {
        const payload = pointPayload(detail);
        component.emit(BAR_CHART_EVENTS.POINT_ACTIVATE, payload);
        current.onPointActivate?.(payload);
        current.on?.[BAR_CHART_EVENTS.POINT_ACTIVATE]?.(payload);
      },
      onDismiss: () => {
        tooltip.hidden = true;
      },
    });

    const categories = (): string[] => orderedCategories(current.data);
    const seriesList = (): readonly BarChartSeries[] => current.data.series;
    const labelOf = (series: BarChartSeries): string => series.label ?? series.id;
    const labelFor = (category: string): string => {
      for (const series of seriesList()) {
        const point = series.points.find((entry) => entry.category === category);
        if (point?.label) return point.label;
      }
      return category;
    };
    const pointAt = (series: BarChartSeries, category: string): BarChartPoint | null =>
      series.points.find((entry) => entry.category === category) ?? null;

    const drawAxes = (
      width: number,
      height: number,
      valueScale: ReturnType<typeof createLinearScale>,
      band: ReturnType<typeof createBandScale>,
      categoryKeys: string[],
      horizontal: boolean,
    ): void => {
      const range = horizontal ? width : height;
      for (const tick of valueScale.ticks(tickCount(range, current.options.minTickSpacing))) {
        const at = valueScale(tick);
        const text = createSvg("text", {
          class: "mtrl-chart__tick-label",
          x: horizontal ? at : -8,
          y: horizontal ? height + 16 : at + 3,
          "text-anchor": horizontal ? "middle" : "end",
        }, surface.plot);
        text.textContent = current.options.formatValue ? current.options.formatValue(tick) : String(tick);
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
            class: "mtrl-chart__tick-label", x: -8, y: start + band.bandwidth / 2 + 3, "text-anchor": "end",
          }, surface.plot);
          text.textContent = labelFor(key);
        }
      } else {
        createSvg("line", { class: "mtrl-chart__axis-line", x1: 0, x2: width, y1: height, y2: height }, surface.plot);
        for (const key of categoryKeys) {
          const start = band(key) ?? 0;
          const text = createSvg("text", {
            class: "mtrl-chart__tick-label", x: start + band.bandwidth / 2, y: height + 18, "text-anchor": "middle",
          }, surface.plot);
          text.textContent = labelFor(key);
        }
      }
      const margin = surface.margin;
      const title = (text: string, x: number, y: number, vertical = false): void => {
        const node = createSvg("text", {
          class: "mtrl-chart__axis-title",
          x,
          y,
          "text-anchor": "middle",
          transform: vertical ? `rotate(-90 ${x} ${y})` : undefined,
        }, surface.plot);
        node.textContent = text;
      };
      // Each axis title sits outside its tick labels: the value axis on the
      // left for columns and at the bottom for horizontal bars, and the
      // category axis on the other edge.
      if (horizontal) {
        if (current.options.categoryAxisLabel) {
          title(current.options.categoryAxisLabel, -(margin.left - 14), height / 2, true);
        }
        if (current.options.valueAxisLabel) {
          title(current.options.valueAxisLabel, width / 2, height + margin.bottom - 6);
        }
      } else {
        if (current.options.valueAxisLabel) {
          title(current.options.valueAxisLabel, -(margin.left - 14), height / 2, true);
        }
        if (current.options.categoryAxisLabel) {
          title(current.options.categoryAxisLabel, width / 2, height + margin.bottom - 6);
        }
      }
    };

    const draw = (): void => {
      const { width, height } = { width: surface.plotWidth, height: surface.plotHeight };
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
      // The registry keeps a removed series' slot, so the styles are cut back
      // to the series this render draws.
      const ids = new Set(series.map((entry) => entry.id));
      const styles = stylesFor(series).filter((style) => ids.has(style.id));
      const horizontal = current.options.orientation === "horizontal";
      const stacked = current.options.stacked;
      const band = createBandScale(
        keys,
        horizontal ? [0, height] : [0, width],
        { paddingInner: 0.28, paddingOuter: 0.08 },
      );

      let min = 0;
      let max = 0;
      if (stacked) {
        for (const key of keys) {
          let positive = 0;
          let negative = 0;
          for (const entry of series) {
            const point = pointAt(entry, key);
            if (!point || point.value === null) continue;
            if (point.value >= 0) positive += point.value;
            else negative += point.value;
          }
          max = Math.max(max, positive);
          min = Math.min(min, negative);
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
      const domain = current.options.domain ?? [min, max];
      const valueScale = createLinearScale(
        domain,
        horizontal ? [0, width] : [height, 0],
        { includeZero: current.options.domain ? false : current.options.includeZero, nice: !current.options.domain },
      );

      drawAxes(width, height, valueScale, band, keys, horizontal);
      const hatches = createHatches(surface.svg, styles);
      const styleOf = (id: string): SeriesStyle | undefined => styles.find((style) => style.id === id);
      const points: { id: string; seriesId: string; seriesLabel: string; label: string; value: number | null; unit?: string; x: number; y: number }[] = [];

      const paint = (id: string): string => {
        const style = styleOf(id);
        return hatches.get(id) ?? style?.color ?? "currentColor";
      };

      keys.forEach((key) => {
        const start = band(key) ?? 0;
        const thickness = band.bandwidth;
        if (stacked) {
          let positive = 0;
          let negative = 0;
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
              from = positive;
              to = positive + value;
              positive = to;
            } else {
              from = negative;
              to = negative + value;
              negative = to;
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
              id: pointId, seriesId: entry.id, seriesLabel: labelOf(entry), label: labelFor(key),
              value, unit: point.unit ?? current.options.unit,
              x: surface.margin.left + centerX, y: surface.margin.top + centerY,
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
            id: pointId, seriesId: entry.id, seriesLabel: labelOf(entry), label: labelFor(key),
            value, unit: point.unit ?? current.options.unit,
            x: surface.margin.left + centerX, y: surface.margin.top + centerY,
          });
        });
      });

      explorer.setPoints(points);
      // A redraw is not a move: keep the visible detail in step with the
      // active point's new value without announcing it again.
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

      // Flags a series whose role colour misses 3:1 against the plot surface;
      // every mark keeps its stroke, dash, shape and hatch.
      const surfaceColor = getComputedStyle(root).backgroundColor;
      const guarded = guardSeriesPaints(root, styles, { surface: surfaceColor, threshold: 3 });
      const flagged = new Set(guarded.filter((entry) => entry.definition).map((entry) => entry.id));
      for (const mark of Array.from(surface.plot.querySelectorAll<SVGElement>(".mtrl-chart__mark"))) {
        mark.classList.toggle("mtrl-chart__mark--definition", flagged.has(mark.getAttribute("data-series") ?? ""));
      }
    };

    const attach = (mark: SVGElement, pointId: string): void => {
      mark.addEventListener("pointerenter", (event) => {
        const pointerType = (event as PointerEvent).pointerType;
        explorer.point(pointId, pointerType === "touch" ? "touch" : "pointer");
      });
      mark.addEventListener("click", () => explorer.activate(pointId));
    };

    const renderLegend = (styles: SeriesStyle[]): void => {
      legendHost.replaceChildren();
      if (!current.options.legend) {
        legendHost.hidden = true;
        return;
      }
      legendHost.hidden = false;
      const labels = new Map(seriesList().map((series) => [series.id, labelOf(series)]));
      const legend = createLegend(styles, { label: (style) => labels.get(style.id) ?? style.id });
      legendHost.append(legend.element);
    };

    const renderTable = (): void => {
      if (!current.options.table) {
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
        caption: current.options.title ?? current.options.ariaLabel,
        rowHeader: current.options.categoryAxisLabel ?? "Category",
        series,
        rows,
        unit: current.options.unit,
        format: current.options.formatValue,
      };
      if (table) updateDataTable(table, model);
      else {
        table = createDataTable(model);
        tableHost.append(table);
      }
    };

    const render = (): void => {
      if (destroyed) return;
      const options = current.options;
      root.classList.toggle(BAR_CHART_MODIFIERS.HORIZONTAL, options.orientation === "horizontal");
      root.classList.toggle(BAR_CHART_MODIFIERS.STACKED, options.stacked);
      root.setAttribute("aria-label", options.ariaLabel);
      title.hidden = !options.title;
      if (options.title) title.textContent = options.title;
      summary.hidden = !options.summary;
      if (options.summary) summary.textContent = options.summary;

      const horizontalLayout = options.orientation === "horizontal";
      const margin = surface.margin;
      margin.top = 16;
      margin.right = 12;
      // The left margin holds its tick labels and their rotated axis title; the
      // bottom margin holds its tick labels and their horizontal title.
      const leftLabel = horizontalLayout ? options.categoryAxisLabel : options.valueAxisLabel;
      const bottomLabel = horizontalLayout ? options.valueAxisLabel : options.categoryAxisLabel;
      margin.left = (horizontalLayout ? 96 : 48) + (leftLabel ? 18 : 0);
      margin.bottom = 32 + (bottomLabel ? 18 : 0);
      figure.style.height = `${options.height}px`;

      // A table carries the data; without one the plot is the accessible image.
      if (options.table) {
        surface.svg.setAttribute("aria-hidden", "true");
        surface.svg.removeAttribute("role");
        surface.svg.removeAttribute("aria-label");
      } else {
        surface.svg.removeAttribute("aria-hidden");
        surface.svg.setAttribute("role", "img");
        surface.svg.setAttribute("aria-label", options.ariaLabel);
      }

      const styles = stylesFor(seriesList()).filter((style) =>
        seriesList().some((entry) => entry.id === style.id));
      renderLegend(styles);
      renderTable();

      const box = figure.getBoundingClientRect();
      const width = Math.max(280, Math.round(box.width || figure.clientWidth || 0));
      surface.setSize(width, options.height);
      draw();
    };

    const measure = (): void => {
      render();
    };

    const observer = surface.observe(() => measure());

    render();

    const api: BarChartCore = {
      get settings() {
        return current;
      },
      render,
      update(next) {
        current = {
          ...current,
          data: next.data !== undefined ? normalizeData(next.data) : current.data,
          options: next.options !== undefined ? resolveOptions(next.options, current.options) : current.options,
        };
        // One state update and one render when both are supplied.
        render();
      },
      setData(data) {
        current = { ...current, data: normalizeData(data) };
        render();
      },
      setOptions(options) {
        current = { ...current, options: resolveOptions(options, current.options) };
        render();
      },
      getData: () => current.data,
      getOptions: () => current.options,
      destroy() {
        if (destroyed) return;
        destroyed = true;
        observer();
        explorer.destroy();
        surface.destroy();
        status.destroy();
        root.replaceChildren();
      },
    };

    return { ...component, chart: api };
  };

/** Adds the public method surface to the composed bar chart. */
const withAPI =
  (component: unknown) =>
  (_host: Record<string, unknown>): BarChartComponent => {
    const chart = (component as { chart: BarChartCore }).chart;
    const element = (component as { element: HTMLElement }).element;
    const events = component as {
      on: (name: string, handler: (payload: never) => void) => unknown;
      off: (name: string, handler: (payload: never) => void) => unknown;
      lifecycle: { destroy: () => void };
    };
    // Fluent methods answer with the public API, so calls chain.
    const self = (): BarChartComponent => api;
    const api: BarChartComponent = {
      element: element as HTMLElement,
      update: (next) => {
        chart.update(next);
        return self();
      },
      setData: (data) => {
        chart.setData(data);
        return self();
      },
      setOptions: (options) => {
        chart.setOptions(options);
        return self();
      },
      getData: chart.getData,
      getOptions: chart.getOptions,
      on: (event, handler) => {
        events.on(event, handler as (payload: never) => void);
        return self();
      },
      off: (event, handler) => {
        events.off(event, handler as (payload: never) => void);
        return self();
      },
      destroy: () => {
        chart.destroy();
        events.lifecycle.destroy();
      },
    };
    return api;
  };

export const createBarChart = (config: BarChartConfig = {}): BarChartComponent => {
  const settings = createSettings(config);
  const built = pipe(
    createBase,
    withEvents(),
    withElement(getElementConfig(settings)),
    withLifecycle(),
    withBarChartCore(settings),
  )(settings as never) as BarChartHost & { chart: BarChartCore };
  return withAPI(built)(built as unknown as Record<string, unknown>);
};

export default createBarChart;
