// src/components/radar-chart/radar-chart.ts

/**
 * The radar chart: series values keyed by dimension, drawn as filled stars on
 * one radial scale. Series ids keep their colour slot and their hatch; every
 * figure carries a native data table and one keyboard-navigable point
 * explorer, and missing values break a series' outline.
 */

import { createBase, pipe, withElement, withEvents, withLifecycle } from "material/core/compose";
import {
  createDataTable,
  createHatches,
  createLegend,
  createLiveStatus,
  createPlotSurface,
  createPointExplorer,
  createRadialScale,
  createSeriesStyles,
  createSvg,
  describePoint,
  guardSeriesPaints,
  updateDataTable,
} from "../../core/charts";
import type { PointDetail, SeriesStyle } from "../../core/charts";
import { RADAR_CHART_DEFAULTS, RADAR_CHART_EVENTS } from "./constants";
import { createSettings, getElementConfig, normalizeData, resolveOptions, type RadarChartSettings } from "./config";
import type {
  RadarChartComponent,
  RadarChartConfig,
  RadarChartOptions,
  RadarData,
  RadarPointDetail,
  RadarSeries,
} from "./types";

export type { RadarChartComponent };

interface RadarChartHost {
  element: HTMLElement;
  getClass: (name: string) => string;
  emit: (event: string, data?: unknown) => void;
}

interface PointRect {
  x: number;
  y: number;
}

interface RadarChartCore {
  settings: RadarChartSettings;
  render: () => void;
  update: (next: { data?: RadarData; options?: RadarChartOptions }) => void;
  setData: (data: RadarData) => void;
  setOptions: (options: RadarChartOptions) => void;
  getData: () => RadarData;
  getOptions: () => RadarChartOptions;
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

const withRadarChartCore =
  (settings: RadarChartSettings) =>
  (component: RadarChartHost): RadarChartHost & { chart: RadarChartCore } => {
    const root = component.element;
    const doc = root.ownerDocument;
    let current = settings;
    let destroyed = false;
    // The series id order is fixed at first sight, so every cue stays with its
    // series when an update adds or removes one.
    const styleIds: string[] = [];
    const stylesFor = (series: readonly RadarSeries[]): SeriesStyle[] => {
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
    const tooltip = element(doc, "div", "mtrl-radar-chart__tooltip");
    tooltip.hidden = true;
    tooltip.setAttribute("role", "tooltip");
    const status = createLiveStatus();
    root.append(title, summary, legendHost, figure, tableHost, status.element);

    const surface = createPlotSurface(figure, {
      margin: { ...RADAR_CHART_DEFAULTS.MARGIN },
      decorative: current.options.table,
    });
    surface.svg.classList.add("mtrl-chart__plot--radar");
    figure.append(tooltip);
    const focus = createSvg("circle", { class: "mtrl-chart__focus", hidden: "", r: 6 }, surface.svg);

    let rects = new Map<string, PointRect>();
    let pointDimensions = new Map<string, string>();
    let table: HTMLTableElement | null = null;

    const valueText = (value: number): string => {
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

    const pointPayload = (detail: PointDetail): RadarPointDetail => ({
      ...detail,
      dimension: pointDimensions.get(detail.id) ?? "",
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
        component.emit(RADAR_CHART_EVENTS.POINT_FOCUS, payload);
        current.onPointFocus?.(payload);
        current.on?.[RADAR_CHART_EVENTS.POINT_FOCUS]?.(payload);
      },
      onActivate: (detail) => {
        const payload = pointPayload(detail);
        component.emit(RADAR_CHART_EVENTS.POINT_ACTIVATE, payload);
        current.onPointActivate?.(payload);
        current.on?.[RADAR_CHART_EVENTS.POINT_ACTIVATE]?.(payload);
      },
      onDismiss: () => {
        tooltip.hidden = true;
      },
    });

    const seriesList = (): readonly RadarSeries[] => current.data.series;
    const labelOf = (series: RadarSeries): string => series.label ?? series.id;
    const dimensions = (): string[] => {
      const order: string[] = [];
      const add = (dimension: string): void => {
        if (!order.includes(dimension)) order.push(dimension);
      };
      if (current.data.dimensions) current.data.dimensions.forEach(add);
      for (const series of seriesList()) Object.keys(series.values).forEach(add);
      return order;
    };

    const draw = (): void => {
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

      let largest = Number.NEGATIVE_INFINITY;
      for (const entry of series) {
        for (const dimension of dims) {
          const value = entry.values[dimension];
          if (value !== null && value !== undefined && Number.isFinite(value)) {
            largest = Math.max(largest, value);
          }
        }
      }
      if (!Number.isFinite(largest)) largest = 1;
      const min = current.options.min;
      let max = current.options.max ?? largest;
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

      // Rings and spokes.
      const counts = Math.max(2, Math.min(RADAR_CHART_DEFAULTS.RINGS, Math.floor(outer / current.options.minTickSpacing) + 1));
      for (let ring = 1; ring <= counts; ring += 1) {
        const fractionOfRing = ring / counts;
        const points = dims
          .map((_, index) => radial.point(angleAt(index), outer * fractionOfRing))
          .map(([x, y]) => `${x} ${y}`)
          .join(" L ");
        createSvg("path", {
          class: "mtrl-radar-chart__grid",
          d: `M ${points} Z`,
        }, surface.plot);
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
      // Filled series are drawn from last to first, so the first series stays
      // readable where stars overlap.
      for (const entry of [...series].reverse()) {
        const style = styleOf(entry.id);
        if (!style) continue;
        const segments: { index: number; value: number; at: [number, number] }[][] = [];
        let run: { index: number; value: number; at: [number, number] }[] = [];
        dims.forEach((dimension, index) => {
          const value = entry.values[dimension];
          if (value === null || value === undefined || !Number.isFinite(value)) {
            if (run.length) segments.push(run);
            run = [];
            return;
          }
          run.push({ index, value, at: vertex(index, value) });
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

      // Vertices: visible dots that are also the hover targets.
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
            unit: current.options.unit,
            x: surface.margin.left + x,
            y: surface.margin.top + y,
          });
        }
      });
      explorer.setPoints(points);
      // A redraw is not a move: keep the visible detail in step with the
      // active vertex without announcing it again.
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
      for (const mark of Array.from(surface.plot.querySelectorAll<SVGElement>(".mtrl-chart__mark--radar"))) {
        mark.classList.toggle("mtrl-chart__mark--definition", flagged.has(mark.getAttribute("data-series") ?? ""));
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
      const dims = dimensions();
      const model = {
        caption: current.options.title ?? current.options.ariaLabel,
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
      root.setAttribute("aria-label", options.ariaLabel);
      title.hidden = !options.title;
      if (options.title) title.textContent = options.title;
      summary.hidden = !options.summary;
      if (options.summary) summary.textContent = options.summary;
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

    const api: RadarChartCore = {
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

/** Adds the public method surface to the composed radar chart. */
const withAPI =
  (component: unknown) =>
  (_host: Record<string, unknown>): RadarChartComponent => {
    const chart = (component as { chart: RadarChartCore }).chart;
    const element = (component as { element: HTMLElement }).element;
    const events = component as {
      on: (name: string, handler: (payload: never) => void) => unknown;
      off: (name: string, handler: (payload: never) => void) => unknown;
      lifecycle: { destroy: () => void };
    };
    // Fluent methods answer with the public API, so calls chain.
    const self = (): RadarChartComponent => api;
    const api: RadarChartComponent = {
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

export const createRadarChart = (config: RadarChartConfig = {}): RadarChartComponent => {
  const settings = createSettings(config);
  const built = pipe(
    createBase,
    withEvents(),
    withElement(getElementConfig(settings)),
    withLifecycle(),
    withRadarChartCore(settings),
  )(settings as never) as RadarChartHost & { chart: RadarChartCore };
  return withAPI(built)(built as unknown as Record<string, unknown>);
};

export default createRadarChart;
