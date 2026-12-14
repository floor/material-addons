// src/components/line-chart/line-chart.ts

/**
 * The line and area chart: one or more series over a category, linear or time
 * x axis, drawn as lines or filled areas. Series ids keep their colour slot
 * and their dash or hatch for the lifetime of the chart; every figure carries
 * a native data table and one keyboard-navigable point explorer.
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
  createTimeScale,
  describePoint,
  guardSeriesPaints,
  tickCount,
  updateDataTable,
} from "../../core/charts";
import type { PointDetail, SeriesStyle } from "../../core/charts";
import { LINE_CHART_DEFAULTS, LINE_CHART_EVENTS, LINE_CHART_MODIFIERS } from "./constants";
import { createSettings, getElementConfig, inferXScale, normalizeData, resolveOptions, xKey, xNumber, xValues, type LineChartSettings } from "./config";
import type {
  LineChartComponent,
  LineChartConfig,
  LineChartData,
  LineChartOptions,
  LineChartPoint,
  LineChartPointDetail,
  LineChartSeries,
  LineChartX,
  LineChartXScale,
} from "./types";

export type { LineChartComponent };

interface LineChartHost {
  element: HTMLElement;
  getClass: (name: string) => string;
  emit: (event: string, data?: unknown) => void;
}

interface PointRect {
  x: number;
  y: number;
}

interface LineChartCore {
  settings: LineChartSettings;
  render: () => void;
  update: (next: { data?: LineChartData; options?: LineChartOptions }) => void;
  setData: (data: LineChartData) => void;
  setOptions: (options: LineChartOptions) => void;
  getData: () => LineChartData;
  getOptions: () => LineChartOptions;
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

const isDate = (value: unknown): value is Date =>
  value instanceof Date || Object.prototype.toString.call(value) === "[object Date]";

const withLineChartCore =
  (settings: LineChartSettings) =>
  (component: LineChartHost): LineChartHost & { chart: LineChartCore } => {
    const root = component.element;
    const doc = root.ownerDocument;
    let current = settings;
    let destroyed = false;
    // The series id order is fixed at first sight, so every cue stays with its
    // series when an update adds or removes one.
    const styleIds: string[] = [];
    const stylesFor = (series: readonly LineChartSeries[]): SeriesStyle[] => {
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
    const tooltip = element(doc, "div", "mtrl-line-chart__tooltip");
    tooltip.hidden = true;
    tooltip.setAttribute("role", "tooltip");
    const status = createLiveStatus();
    root.append(title, summary, legendHost, figure, tableHost, status.element);

    const surface = createPlotSurface(figure, {
      margin: { ...LINE_CHART_DEFAULTS.MARGIN },
      decorative: current.options.table,
    });
    surface.svg.classList.add("mtrl-chart__plot--line");
    figure.append(tooltip);
    const marker = createSvg("circle", { class: "mtrl-chart__focus", hidden: "", r: 5 }, surface.svg);

    let rects = new Map<string, PointRect>();
    // The x value each drawn point id belongs to, for the typed event detail.
    let pointXs = new Map<string, LineChartX>();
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

    const pointPayload = (detail: PointDetail): LineChartPointDetail => ({
      ...detail,
      x: pointXs.get(detail.id) ?? "",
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
        component.emit(LINE_CHART_EVENTS.POINT_FOCUS, payload);
        current.onPointFocus?.(payload);
        current.on?.[LINE_CHART_EVENTS.POINT_FOCUS]?.(payload);
      },
      onActivate: (detail) => {
        const payload = pointPayload(detail);
        component.emit(LINE_CHART_EVENTS.POINT_ACTIVATE, payload);
        current.onPointActivate?.(payload);
        current.on?.[LINE_CHART_EVENTS.POINT_ACTIVATE]?.(payload);
      },
      onDismiss: () => {
        tooltip.hidden = true;
      },
    });

    const seriesList = (): readonly LineChartSeries[] => current.data.series;
    const labelOf = (series: LineChartSeries): string => series.label ?? series.id;
    const pointMaps = (series: readonly LineChartSeries[]): Map<string, Map<string, LineChartPoint>> =>
      new Map(series.map((entry) => [entry.id, new Map(entry.points.map((point) => [xKey(point.x), point]))]));
    const labelForX = (x: LineChartX): string => {
      const key = xKey(x);
      for (const series of seriesList()) {
        const point = series.points.find((entry) => xKey(entry.x) === key);
        if (point?.label) return point.label;
      }
      return current.options.formatX ? current.options.formatX(x) : isDate(x) ? x.toLocaleDateString() : String(x);
    };

    interface XAxis {
      position: (x: LineChartX) => number;
      ticks: { at: number; label: string }[];
      scale: LineChartXScale;
    }

    const buildXAxis = (width: number): XAxis => {
      const scale = current.options.xScale ?? inferXScale(current.data);
      const values = xValues(current.data, scale);
      if (scale === "linear" || scale === "time") {
        const numbers = values.map((value) => xNumber(value)).filter((value) => Number.isFinite(value));
        const lo = numbers.length ? Math.min(...numbers) : 0;
        const hi = numbers.length ? Math.max(...numbers) : 1;
        if (scale === "linear") {
          const linear = createLinearScale([lo, hi], [0, width], { nice: true });
          return {
            scale,
            position: (x) => linear(xNumber(x)),
            ticks: linear.ticks(tickCount(width, current.options.minTickSpacing)).map((value) => ({
              at: linear(value),
              label: current.options.formatX ? current.options.formatX(value) : String(value),
            })),
          };
        }
        const time = createTimeScale([new Date(lo), new Date(hi)], [0, width], {
          format: (value) => (current.options.formatX ? current.options.formatX(value) : value.toLocaleDateString()),
        });
        return {
          scale,
          position: (x) => time(isDate(x) ? x : new Date(xNumber(x))),
          ticks: time.ticks(tickCount(width, current.options.minTickSpacing)).map((value) => ({
            at: time(value),
            label: time.format(value),
          })),
        };
      }
      const band = createBandScale(values.map((value) => String(value)), [0, width], {
        paddingInner: 0.2, paddingOuter: 0.1,
      });
      const position = (x: LineChartX): number => {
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
      for (const tick of valueScale.ticks(tickCount(height, current.options.minTickSpacing))) {
        const at = valueScale(tick);
        const text = createSvg("text", {
          class: "mtrl-chart__tick-label", x: -8, y: at + 3, "text-anchor": "end",
        }, surface.plot);
        text.textContent = current.options.formatValue ? current.options.formatValue(tick) : String(tick);
        createSvg("line", {
          class: "mtrl-chart__grid-line", x1: 0, x2: width, y1: at, y2: at,
        }, surface.plot);
      }
      createSvg("line", { class: "mtrl-chart__axis-line", x1: 0, x2: width, y1: height, y2: height }, surface.plot);
      for (const tick of axis.ticks) {
        if (!Number.isFinite(tick.at)) continue;
        const text = createSvg("text", {
          class: "mtrl-chart__tick-label", x: tick.at, y: height + 18, "text-anchor": "middle",
        }, surface.plot);
        text.textContent = tick.label;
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

    interface Segment {
      point: LineChartPoint;
      at: number;
      y: number;
    }

    const segmentsOf = (
      series: LineChartSeries,
      values: LineChartX[],
      position: (x: LineChartX) => number,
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

      const values = xValues(current.data, current.options.xScale ?? inferXScale(current.data));
      const series = seriesList();
      const maps = pointMaps(series);
      // The registry keeps a removed series' slot, so the styles are cut back
      // to the series this render draws.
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
      const domain = current.options.domain ?? [min, max];
      const valueScale = createLinearScale(domain, [height, 0], {
        includeZero: current.options.domain ? false : current.options.includeZero,
        nice: !current.options.domain,
      });

      drawAxes(width, height, valueScale, axis);
      const hatches = current.options.area ? createHatches(surface.svg, styles) : new Map<string, string | null>();
      const fillOf = (id: string): string => hatches.get(id) ?? styleOf(id)?.color ?? "currentColor";

      // Areas are drawn from the last series to the first, so the first series
      // stays readable where regions overlap.
      if (current.options.area) {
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

      // Every drawn point gets its own hit target; the visible focus marker is
      // the explorer's, so the surface stays clear at rest.
      const points: { id: string; seriesId: string; seriesLabel: string; label: string; value: number | null; unit?: string; x: number; y: number }[] = [];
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
            unit: point.unit ?? current.options.unit,
            x: surface.margin.left + at,
            y: surface.margin.top + py,
          });
        }
      }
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
      // every mark keeps its stroke, dash and hatch.
      const surfaceColor = getComputedStyle(root).backgroundColor;
      const guarded = guardSeriesPaints(root, styles, { surface: surfaceColor, threshold: 3 });
      const flagged = new Set(guarded.filter((entry) => entry.definition).map((entry) => entry.id));
      for (const mark of Array.from(surface.plot.querySelectorAll<SVGElement>(".mtrl-chart__mark"))) {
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
      const legend = createLegend(styles, {
        kind: () => (current.options.area ? "area" : "line"),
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
      const series = seriesList().map((entry) => ({ id: entry.id, label: labelOf(entry) }));
      const scale = current.options.xScale ?? inferXScale(current.data);
      const values = xValues(current.data, scale);
      const maps = pointMaps(seriesList());
      const rows = values.map((x) => {
        const key = xKey(x);
        return {
          id: key,
          label: labelForX(x),
          cells: Object.fromEntries(seriesList().map((entry) => [entry.id, maps.get(entry.id)?.get(key)?.y ?? null])),
        };
      });
      const rowHeader = current.options.xAxisLabel
        ?? (scale === "time" ? "Date" : scale === "linear" ? "X" : "Category");
      const model = {
        caption: current.options.title ?? current.options.ariaLabel,
        rowHeader,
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
      root.classList.toggle(LINE_CHART_MODIFIERS.AREA, options.area);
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

    const observer = surface.observe(() => render());

    render();

    const api: LineChartCore = {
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

/** Adds the public method surface to the composed line chart. */
const withAPI =
  (component: unknown) =>
  (_host: Record<string, unknown>): LineChartComponent => {
    const chart = (component as { chart: LineChartCore }).chart;
    const element = (component as { element: HTMLElement }).element;
    const events = component as {
      on: (name: string, handler: (payload: never) => void) => unknown;
      off: (name: string, handler: (payload: never) => void) => unknown;
      lifecycle: { destroy: () => void };
    };
    // Fluent methods answer with the public API, so calls chain.
    const self = (): LineChartComponent => api;
    const api: LineChartComponent = {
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

export const createLineChart = (config: LineChartConfig = {}): LineChartComponent => {
  const settings = createSettings(config);
  const built = pipe(
    createBase,
    withEvents(),
    withElement(getElementConfig(settings)),
    withLifecycle(),
    withLineChartCore(settings),
  )(settings as never) as LineChartHost & { chart: LineChartCore };
  return withAPI(built)(built as unknown as Record<string, unknown>);
};

export default createLineChart;
