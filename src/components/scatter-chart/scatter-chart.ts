// src/components/scatter-chart/scatter-chart.ts

/**
 * The scatter chart: series of numeric x/y points on shared linear scales.
 * Series ids keep their colour slot and their marker shape; every figure
 * carries a native data table and one keyboard-navigable point explorer, and
 * a point's stable id survives updates.
 */

import { createBase, pipe, withElement, withEvents, withLifecycle } from "material/core/compose";
import {
  createDataTable,
  createLegend,
  createLinearScale,
  createLiveStatus,
  createMarker,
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
import { SCATTER_CHART_DEFAULTS, SCATTER_CHART_EVENTS } from "./constants";
import { createSettings, getElementConfig, normalizeData, resolveOptions, type ScatterChartSettings } from "./config";
import type {
  ScatterChartComponent,
  ScatterChartConfig,
  ScatterChartOptions,
  ScatterData,
  ScatterPoint,
  ScatterPointDetail,
  ScatterSeries,
} from "./types";

export type { ScatterChartComponent };

interface ScatterChartHost {
  element: HTMLElement;
  getClass: (name: string) => string;
  emit: (event: string, data?: unknown) => void;
}

interface PointRect {
  x: number;
  y: number;
}

interface ScatterChartCore {
  settings: ScatterChartSettings;
  render: () => void;
  update: (next: { data?: ScatterData; options?: ScatterChartOptions }) => void;
  setData: (data: ScatterData) => void;
  setOptions: (options: ScatterChartOptions) => void;
  getData: () => ScatterData;
  getOptions: () => ScatterChartOptions;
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

const withScatterChartCore =
  (settings: ScatterChartSettings) =>
  (component: ScatterChartHost): ScatterChartHost & { chart: ScatterChartCore } => {
    const root = component.element;
    const doc = root.ownerDocument;
    let current = settings;
    let destroyed = false;
    // The series id order is fixed at first sight, so every cue stays with its
    // series when an update adds or removes one.
    const styleIds: string[] = [];
    const stylesFor = (series: readonly ScatterSeries[]): SeriesStyle[] => {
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
    const tooltip = element(doc, "div", "mtrl-scatter-chart__tooltip");
    tooltip.hidden = true;
    tooltip.setAttribute("role", "tooltip");
    const status = createLiveStatus();
    root.append(title, summary, legendHost, figure, tableHost, status.element);

    const surface = createPlotSurface(figure, {
      margin: { ...SCATTER_CHART_DEFAULTS.MARGIN },
      decorative: current.options.table,
    });
    surface.svg.classList.add("mtrl-chart__plot--scatter");
    figure.append(tooltip);
    const focus = createSvg("circle", { class: "mtrl-chart__focus", hidden: "", r: 7 }, surface.svg);

    let rects = new Map<string, PointRect>();
    let pointData = new Map<string, { x: number; y: number | null }>();
    let table: HTMLTableElement | null = null;

    const xText = (value: number): string => (current.options.formatX ? current.options.formatX(value) : String(value));
    const yText = (value: number): string => {
      const options = current.options;
      if (options.formatValue) return options.formatValue(value);
      return options.unit ? `${value} ${options.unit}` : String(value);
    };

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

    const pointPayload = (detail: PointDetail): ScatterPointDetail => ({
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
      label: current.options.ariaLabel,
      onChange: (detail) => {
        positionTooltip(detail);
        const payload = pointPayload(detail);
        component.emit(SCATTER_CHART_EVENTS.POINT_FOCUS, payload);
        current.onPointFocus?.(payload);
        current.on?.[SCATTER_CHART_EVENTS.POINT_FOCUS]?.(payload);
      },
      onActivate: (detail) => {
        const payload = pointPayload(detail);
        component.emit(SCATTER_CHART_EVENTS.POINT_ACTIVATE, payload);
        current.onPointActivate?.(payload);
        current.on?.[SCATTER_CHART_EVENTS.POINT_ACTIVATE]?.(payload);
      },
      onDismiss: () => {
        tooltip.hidden = true;
      },
    });

    const seriesList = (): readonly ScatterSeries[] => current.data.series;
    const labelOf = (series: ScatterSeries): string => series.label ?? series.id;

    const drawAxes = (
      width: number,
      height: number,
      xScale: ReturnType<typeof createLinearScale>,
      yScale: ReturnType<typeof createLinearScale>,
    ): void => {
      for (const tick of yScale.ticks(tickCount(height, current.options.minTickSpacing))) {
        const at = yScale(tick);
        const text = createSvg("text", {
          class: "mtrl-chart__tick-label", x: -8, y: at + 3, "text-anchor": "end",
        }, surface.plot);
        text.textContent = yText(tick);
        createSvg("line", { class: "mtrl-chart__grid-line", x1: 0, x2: width, y1: at, y2: at }, surface.plot);
      }
      createSvg("line", { class: "mtrl-chart__axis-line", x1: 0, x2: width, y1: height, y2: height }, surface.plot);
      createSvg("line", { class: "mtrl-chart__axis-line", x1: 0, x2: 0, y1: 0, y2: height }, surface.plot);
      for (const tick of xScale.ticks(tickCount(width, current.options.minTickSpacing))) {
        const at = xScale(tick);
        const text = createSvg("text", {
          class: "mtrl-chart__tick-label", x: at, y: height + 18, "text-anchor": "middle",
        }, surface.plot);
        text.textContent = xText(tick);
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
      if (current.options.valueAxisLabel) {
        axisTitle(current.options.valueAxisLabel, -(margin.left - 14), height / 2, true);
      }
      if (current.options.xAxisLabel) {
        axisTitle(current.options.xAxisLabel, width / 2, height + margin.bottom - 6);
      }
    };

    const draw = (): void => {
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

      const xNumbers: number[] = [];
      const yNumbers: number[] = [];
      for (const entry of series) {
        for (const point of entry.points) {
          xNumbers.push(point.x);
          if (point.y !== null) yNumbers.push(point.y);
        }
      }
      const xMin = xNumbers.length ? Math.min(...xNumbers) : 0;
      const xMax = xNumbers.length ? Math.max(...xNumbers) : 1;
      const yMin = yNumbers.length ? Math.min(...yNumbers) : 0;
      const yMax = yNumbers.length ? Math.max(...yNumbers) : 1;
      const xScale = createLinearScale(current.options.xDomain ?? [xMin, xMax], [0, width], {
        nice: !current.options.xDomain,
      });
      const yScale = createLinearScale(current.options.domain ?? [yMin, yMax], [height, 0], {
        includeZero: current.options.domain ? false : current.options.includeZero,
        nice: !current.options.domain,
      });

      drawAxes(width, height, xScale, yScale);

      const points: { id: string; seriesId: string; seriesLabel: string; label: string; value: number | null; unit?: string; x: number; y: number }[] = [];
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
            unit: point.unit ?? current.options.unit,
            x: surface.margin.left + at,
            y: surface.margin.top + py,
          });
        }
      }
      explorer.setPoints(points);
      // A redraw is not a move: keep the visible detail in step with the
      // active point without announcing it again.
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
      // every marker keeps its shape and gets an on-surface outline.
      const surfaceColor = getComputedStyle(root).backgroundColor;
      const guarded = guardSeriesPaints(root, styles, { surface: surfaceColor, threshold: 3 });
      const flagged = new Set(guarded.filter((entry) => entry.definition).map((entry) => entry.id));
      for (const marker of Array.from(surface.plot.querySelectorAll<SVGElement>(".mtrl-scatter-chart__point"))) {
        marker.classList.toggle("mtrl-chart__mark--definition", flagged.has(marker.getAttribute("data-series") ?? ""));
      }
    };

    const renderLegend = (styles: SeriesStyle[]): void => {
      legendHost.replaceChildren();
      if (!current.options.legend) {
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
      if (!current.options.table) {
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
        caption: current.options.title ?? current.options.ariaLabel,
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

    const render = (): void => {
      if (destroyed) return;
      const options = current.options;
      root.setAttribute("aria-label", options.ariaLabel);
      title.hidden = !options.title;
      if (options.title) title.textContent = options.title;
      summary.hidden = !options.summary;
      if (options.summary) summary.textContent = options.summary;

      const margin = surface.margin;
      margin.top = 16;
      margin.right = 12;
      margin.left = 48 + (options.valueAxisLabel ? 18 : 0);
      margin.bottom = 32 + (options.xAxisLabel ? 18 : 0);
      figure.style.height = `${options.height}px`;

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

    const observer = surface.observe(() => render());

    render();

    const api: ScatterChartCore = {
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

/** Adds the public method surface to the composed scatter chart. */
const withAPI =
  (component: unknown) =>
  (_host: Record<string, unknown>): ScatterChartComponent => {
    const chart = (component as { chart: ScatterChartCore }).chart;
    const element = (component as { element: HTMLElement }).element;
    const events = component as {
      on: (name: string, handler: (payload: never) => void) => unknown;
      off: (name: string, handler: (payload: never) => void) => unknown;
      lifecycle: { destroy: () => void };
    };
    // Fluent methods answer with the public API, so calls chain.
    const self = (): ScatterChartComponent => api;
    const api: ScatterChartComponent = {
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

export const createScatterChart = (config: ScatterChartConfig = {}): ScatterChartComponent => {
  const settings = createSettings(config);
  const built = pipe(
    createBase,
    withEvents(),
    withElement(getElementConfig(settings)),
    withLifecycle(),
    withScatterChartCore(settings),
  )(settings as never) as ScatterChartHost & { chart: ScatterChartCore };
  return withAPI(built)(built as unknown as Record<string, unknown>);
};

export default createScatterChart;
