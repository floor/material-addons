// src/components/pie-chart/pie-chart.ts

/**
 * The pie and doughnut chart: labelled nonnegative slices in one radial plot.
 * Slice ids keep their colour slot and their hatch for the lifetime of the
 * chart; every figure carries a native data table and one keyboard-navigable
 * point explorer. One factory draws both modes, so a doughnut is the same
 * chart with an inner radius.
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
import { PIE_CHART_DEFAULTS, PIE_CHART_EVENTS, PIE_CHART_MODIFIERS } from "./constants";
import { createSettings, getElementConfig, normalizeData, resolveOptions, totalOf, type PieChartSettings } from "./config";
import type {
  PieChartComponent,
  PieChartConfig,
  PieChartData,
  PieChartOptions,
  PieChartPointDetail,
  PieChartSlice,
} from "./types";

export type { PieChartComponent };

interface PieChartHost {
  element: HTMLElement;
  getClass: (name: string) => string;
  emit: (event: string, data?: unknown) => void;
}

interface PointRect {
  x: number;
  y: number;
}

interface PieChartCore {
  settings: PieChartSettings;
  render: () => void;
  update: (next: { data?: PieChartData; options?: PieChartOptions }) => void;
  setData: (data: PieChartData) => void;
  setOptions: (options: PieChartOptions) => void;
  getData: () => PieChartData;
  getOptions: () => PieChartOptions;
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

const withPieChartCore =
  (settings: PieChartSettings) =>
  (component: PieChartHost): PieChartHost & { chart: PieChartCore } => {
    const root = component.element;
    const doc = root.ownerDocument;
    let current = settings;
    let destroyed = false;
    // The slice id order is fixed at first sight, so every cue stays with its
    // slice when an update adds or removes one.
    const styleIds: string[] = [];
    const stylesFor = (slices: readonly PieChartSlice[]): SeriesStyle[] => {
      for (const slice of slices) {
        if (!styleIds.includes(slice.id)) styleIds.push(slice.id);
      }
      return createSeriesStyles(styleIds.map((id) => ({ id })));
    };

    const title = element(doc, "h3", "mtrl-chart__title");
    const summary = element(doc, "p", "mtrl-chart__summary");
    const legendHost = element(doc, "div");
    const figure = element(doc, "div", "mtrl-chart__figure");
    const tableHost = element(doc, "div");
    const tooltip = element(doc, "div", "mtrl-pie-chart__tooltip");
    tooltip.hidden = true;
    tooltip.setAttribute("role", "tooltip");
    const status = createLiveStatus();
    root.append(title, summary, legendHost, figure, tableHost, status.element);

    const surface = createPlotSurface(figure, {
      margin: { ...PIE_CHART_DEFAULTS.MARGIN },
      decorative: current.options.table,
    });
    surface.svg.classList.add("mtrl-chart__plot--pie");
    figure.append(tooltip);
    const marker = createSvg("circle", { class: "mtrl-chart__focus", hidden: "", r: 6 }, surface.svg);
    const empty = element(doc, "p", "mtrl-pie-chart__empty", "No data to show");
    empty.hidden = true;
    figure.append(empty);

    let rects = new Map<string, PointRect>();
    // The slice id → share, for the typed event detail.
    let shares = new Map<string, number>();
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

    const pointPayload = (detail: PointDetail): PieChartPointDetail => ({
      ...detail,
      share: shares.get(detail.id) ?? 0,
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
        component.emit(PIE_CHART_EVENTS.POINT_FOCUS, payload);
        current.onPointFocus?.(payload);
        current.on?.[PIE_CHART_EVENTS.POINT_FOCUS]?.(payload);
      },
      onActivate: (detail) => {
        const payload = pointPayload(detail);
        component.emit(PIE_CHART_EVENTS.POINT_ACTIVATE, payload);
        current.onPointActivate?.(payload);
        current.on?.[PIE_CHART_EVENTS.POINT_ACTIVATE]?.(payload);
      },
      onDismiss: () => {
        tooltip.hidden = true;
      },
    });

    const slices = (): readonly PieChartSlice[] => current.data.slices;
    const labelOf = (slice: PieChartSlice): string => slice.label ?? slice.id;

    const draw = (): void => {
      const width = surface.plotWidth;
      const height = surface.plotHeight;
      surface.plot.replaceChildren();
      surface.svg.querySelectorAll("defs").forEach((node) => node.remove());
      rects = new Map();
      shares = new Map();
      const total = totalOf(current.data);
      if (width <= 0 || height <= 0) {
        explorer.setPoints([]);
        return;
      }
      if (total <= 0) {
        empty.hidden = false;
        explorer.setPoints([]);
        tooltip.hidden = true;
        return;
      }
      empty.hidden = true;

      const entries = slices();
      const ids = new Set(entries.map((slice) => slice.id));
      const styles = stylesFor(entries).filter((style) => ids.has(style.id));
      const styleOf = (id: string): SeriesStyle | undefined => styles.find((style) => style.id === id);
      const hatches = createHatches(surface.svg, styles);
      const paintOf = (id: string): string => hatches.get(id) ?? styleOf(id)?.color ?? "currentColor";
      const outer = Math.max(0, Math.min(width, height) / 2 - 4);
      const inner = current.options.doughnut
        ? outer * Math.min(0.95, Math.max(0, current.options.innerRadius))
        : 0;
      const radial = createRadialScale({
        width,
        height,
        outerRadius: outer,
        innerRadius: inner,
        domain: [0, total],
        startAngle: -Math.PI / 2,
        endAngle: -Math.PI / 2 + Math.PI * 2,
      });

      let cursor = 0;
      const points: { id: string; seriesId?: string; label: string; value: number | null; unit?: string; x: number; y: number }[] = [];
      for (const slice of entries) {
        if (slice.value <= 0) continue;
        const start = radial.angle(cursor);
        cursor += slice.value;
        const end = radial.angle(cursor);
        const path = createSvg("path", {
          class: "mtrl-chart__mark mtrl-chart__mark--slice",
          d: radial.arc(start, end, inner, outer),
          fill: paintOf(slice.id),
          "data-slice": slice.id,
          "data-value": slice.value,
          "data-hatch": styleOf(slice.id)?.hatch ?? "none",
          "data-paint": paintOf(slice.id),
        }, surface.plot);
        const mid = (start + end) / 2;
        const middle = inner + (outer - inner) / 2;
        const [x, y] = radial.point(mid, middle);
        path.addEventListener("pointerenter", (event) => {
          const pointerType = (event as PointerEvent).pointerType;
          explorer.point(slice.id, pointerType === "touch" ? "touch" : "pointer");
        });
        path.addEventListener("click", () => explorer.activate(slice.id));
        rects.set(slice.id, { x, y });
        shares.set(slice.id, slice.value / total);
        points.push({
          id: slice.id,
          label: labelOf(slice),
          value: slice.value,
          unit: slice.unit ?? current.options.unit,
          x: surface.margin.left + x,
          y: surface.margin.top + y,
        });
      }
      explorer.setPoints(points);
      // A redraw is not a move: keep the visible detail in step with the
      // active slice without announcing it again.
      const active = explorer.getActive();
      if (active && !tooltip.hidden) {
        positionTooltip({
          id: active.id,
          seriesId: active.seriesId,
          label: active.label,
          value: active.value,
          unit: active.unit,
          source: "keyboard",
        });
      }

      // Flags a slice whose role colour misses 3:1 against the plot surface;
      // every wedge keeps its separation stroke and hatch.
      const surfaceColor = getComputedStyle(root).backgroundColor;
      const guarded = guardSeriesPaints(root, styles, { surface: surfaceColor, threshold: 3 });
      const flagged = new Set(guarded.filter((entry) => entry.definition).map((entry) => entry.id));
      for (const mark of Array.from(surface.plot.querySelectorAll<SVGElement>(".mtrl-chart__mark"))) {
        mark.classList.toggle("mtrl-chart__mark--definition", flagged.has(mark.getAttribute("data-slice") ?? ""));
      }
    };

    const renderLegend = (styles: SeriesStyle[]): void => {
      legendHost.replaceChildren();
      if (!current.options.legend) {
        legendHost.hidden = true;
        return;
      }
      legendHost.hidden = false;
      const labels = new Map(slices().map((slice) => [slice.id, labelOf(slice)]));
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
      const model = {
        caption: current.options.title ?? current.options.ariaLabel,
        rowHeader: "Slice",
        series: [{ id: "value", label: "Value" }],
        rows: slices().map((slice) => ({
          id: slice.id,
          label: labelOf(slice),
          cells: { value: slice.value },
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
      root.classList.toggle(PIE_CHART_MODIFIERS.DOUGHNUT, options.doughnut);
      root.setAttribute("aria-label", options.ariaLabel);
      title.hidden = !options.title;
      if (options.title) title.textContent = options.title;
      summary.hidden = !options.summary;
      if (options.summary) summary.textContent = options.summary;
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

      const styles = stylesFor(slices()).filter((style) =>
        slices().some((slice) => slice.id === style.id));
      renderLegend(styles);
      renderTable();

      const box = figure.getBoundingClientRect();
      const width = Math.max(280, Math.round(box.width || figure.clientWidth || 0));
      surface.setSize(width, options.height);
      draw();
    };

    const observer = surface.observe(() => render());

    render();

    const api: PieChartCore = {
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

/** Adds the public method surface to the composed pie chart. */
const withAPI =
  (component: unknown) =>
  (_host: Record<string, unknown>): PieChartComponent => {
    const chart = (component as { chart: PieChartCore }).chart;
    const element = (component as { element: HTMLElement }).element;
    const events = component as {
      on: (name: string, handler: (payload: never) => void) => unknown;
      off: (name: string, handler: (payload: never) => void) => unknown;
      lifecycle: { destroy: () => void };
    };
    // Fluent methods answer with the public API, so calls chain.
    const self = (): PieChartComponent => api;
    const api: PieChartComponent = {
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

export const createPieChart = (config: PieChartConfig = {}): PieChartComponent => {
  const settings = createSettings(config);
  const built = pipe(
    createBase,
    withEvents(),
    withElement(getElementConfig(settings)),
    withLifecycle(),
    withPieChartCore(settings),
  )(settings as never) as PieChartHost & { chart: PieChartCore };
  return withAPI(built)(built as unknown as Record<string, unknown>);
};

export default createPieChart;
