// src/components/sparkline/sparkline.ts

/**
 * The sparkline: one compact series drawn as a line (or a filled area) with
 * no axes, built on the shared chart core. Points keep a stable id, a gap
 * breaks the line, and the same text alternative, tooltip and point explorer
 * as the larger charts apply at the smallest surface.
 */

import { createBase, pipe, withElement, withEvents, withLifecycle } from "material/core/compose";
import {
  createDataTable,
  createHatches,
  createLinearScale,
  createLiveStatus,
  createPlotSurface,
  createPointExplorer,
  createSeriesStyles,
  createSvg,
  describePoint,
  guardSeriesPaints,
  updateDataTable,
} from "../../core/charts";
import type { PointDetail, SeriesStyle } from "../../core/charts";
import { SPARKLINE_DEFAULTS, SPARKLINE_EVENTS } from "./constants";
import { createSettings, getElementConfig, normalizeData, resolveOptions, type SparklineSettings } from "./config";
import type {
  SparklineComponent,
  SparklineConfig,
  SparklineData,
  SparklineOptions,
  SparklinePoint,
  SparklinePointDetail,
} from "./types";

export type { SparklineComponent };

interface SparklineHost {
  element: HTMLElement;
  getClass: (name: string) => string;
  emit: (event: string, data?: unknown) => void;
}

interface PointRect {
  x: number;
  y: number;
}

interface SparklineCore {
  settings: SparklineSettings;
  render: () => void;
  update: (next: { data?: SparklineData; options?: SparklineOptions }) => void;
  setData: (data: SparklineData) => void;
  setOptions: (options: SparklineOptions) => void;
  getData: () => SparklineData;
  getOptions: () => SparklineOptions;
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

const withSparklineCore =
  (settings: SparklineSettings) =>
  (component: SparklineHost): SparklineHost & { chart: SparklineCore } => {
    const root = component.element;
    const doc = root.ownerDocument;
    let current = settings;
    let destroyed = false;
    const styles: SeriesStyle[] = createSeriesStyles([{ id: SPARKLINE_DEFAULTS.COMPONENT_NAME }]);
    const style = styles[0];

    const title = element(doc, "h3", "mtrl-chart__title");
    const summary = element(doc, "p", "mtrl-chart__summary");
    const figure = element(doc, "div", "mtrl-chart__figure");
    const tableHost = element(doc, "div");
    const tooltip = element(doc, "div", "mtrl-sparkline__tooltip");
    tooltip.hidden = true;
    tooltip.setAttribute("role", "tooltip");
    const status = createLiveStatus();
    root.append(title, summary, figure, tableHost, status.element);

    const surface = createPlotSurface(figure, {
      margin: { ...SPARKLINE_DEFAULTS.MARGIN },
      decorative: current.options.table,
    });
    surface.svg.classList.add("mtrl-chart__plot--sparkline");
    figure.append(tooltip);
    const marker = createSvg("circle", { class: "mtrl-chart__focus", hidden: "", r: 4 }, surface.svg);

    let rects = new Map<string, PointRect>();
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

    const explorer = createPointExplorer({
      root,
      points: [],
      marker,
      status,
      tooltip,
      label: current.options.ariaLabel,
      onChange: (detail) => {
        positionTooltip(detail);
        component.emit(SPARKLINE_EVENTS.POINT_FOCUS, detail);
        current.onPointFocus?.(detail);
        current.on?.[SPARKLINE_EVENTS.POINT_FOCUS]?.(detail);
      },
      onActivate: (detail) => {
        component.emit(SPARKLINE_EVENTS.POINT_ACTIVATE, detail);
        current.onPointActivate?.(detail);
        current.on?.[SPARKLINE_EVENTS.POINT_ACTIVATE]?.(detail);
      },
      onDismiss: () => {
        tooltip.hidden = true;
      },
    });

    const labelOf = (point: SparklinePoint, index: number): string => point.label ?? String(index + 1);

    const draw = (): void => {
      const width = surface.plotWidth;
      const height = surface.plotHeight;
      surface.plot.replaceChildren();
      surface.svg.querySelectorAll("defs").forEach((node) => node.remove());
      rects = new Map();
      if (width <= 0 || height <= 0) {
        explorer.setPoints([]);
        return;
      }

      const points = current.data.points;
      const count = points.length;
      const xOf = (index: number): number => (count <= 1 ? width / 2 : (index / (count - 1)) * width);
      let min = Number.POSITIVE_INFINITY;
      let max = Number.NEGATIVE_INFINITY;
      for (const point of points) {
        if (point.value === null) continue;
        min = Math.min(min, point.value);
        max = Math.max(max, point.value);
      }
      if (!Number.isFinite(min) || !Number.isFinite(max)) {
        min = 0;
        max = 1;
      }
      const domain = current.options.domain ?? [min, max];
      const valueScale = createLinearScale(domain, [height, 0], {
        includeZero: current.options.domain ? false : current.options.includeZero,
      });

      interface Step { index: number; point: SparklinePoint; at: number; y: number }
      const segments: Step[][] = [];
      let run: Step[] = [];
      points.forEach((point, index) => {
        if (point.value === null) {
          if (run.length) segments.push(run);
          run = [];
          return;
        }
        const at = xOf(index);
        const y = valueScale(point.value);
        if (!Number.isFinite(at) || !Number.isFinite(y)) return;
        run.push({ index, point, at, y });
      });
      if (run.length) segments.push(run);

      const hatches = current.options.area ? createHatches(surface.svg, styles) : new Map<string, string | null>();
      const fill = hatches.get(style.id) ?? style.color;
      if (current.options.area) {
        for (const segment of segments) {
          const d = [
            `M ${segment[0].at} ${height}`,
            ...segment.map((step) => `L ${step.at} ${step.y}`),
            `L ${segment[segment.length - 1].at} ${height}`,
            "Z",
          ].join(" ");
          const path = createSvg("path", {
            class: "mtrl-chart__mark mtrl-chart__mark--area",
            d,
            fill,
            "data-series": style.id,
            "data-hatch": style.hatch,
            "data-paint": fill,
          }, surface.plot);
          path.style.setProperty("--mtrl-sparkline-stroke", style.color);
        }
      }

      const d = segments
        .map((segment) => segment.map((step, at) => `${at === 0 ? "M" : "L"} ${step.at} ${step.y}`).join(" "))
        .join(" ");
      if (d) {
        const path = createSvg("path", {
          class: "mtrl-chart__mark mtrl-chart__mark--line",
          d,
          fill: "none",
          "data-series": style.id,
          "data-dash": style.dash ?? "solid",
          "data-segments": segments.length,
        }, surface.plot);
        path.style.setProperty("--mtrl-sparkline-stroke", style.color);
        if (style.dash) path.setAttribute("stroke-dasharray", style.dash);
      }

      const explorerPoints: { id: string; label: string; value: number | null; unit?: string; x: number; y: number }[] = [];
      for (const segment of segments) {
        for (const step of segment) {
          const pointId = step.point.id ?? `point:${step.index}`;
          const label = labelOf(step.point, step.index);
          // The dot is visible and its transparent 8px stroke is the hit area.
          const dot = createSvg("circle", {
            class: "mtrl-chart__dot",
            cx: step.at,
            cy: step.y,
            r: 3,
            fill,
            stroke: "transparent",
            "stroke-width": 8,
            "data-point": pointId,
          }, surface.plot);
          dot.addEventListener("pointerenter", (event) => {
            const pointerType = (event as PointerEvent).pointerType;
            explorer.point(pointId, pointerType === "touch" ? "touch" : "pointer");
          });
          dot.addEventListener("click", () => explorer.activate(pointId));
          rects.set(pointId, { x: step.at, y: step.y });
          explorerPoints.push({
            id: pointId,
            label,
            value: step.point.value,
            unit: current.options.unit,
            x: surface.margin.left + step.at,
            y: surface.margin.top + step.y,
          });
        }
      }
      explorer.setPoints(explorerPoints);
      // A redraw is not a move: keep the visible detail in step with the
      // active point without announcing it again.
      const active = explorer.getActive();
      if (active && !tooltip.hidden) {
        positionTooltip({
          id: active.id,
          label: active.label,
          value: active.value,
          unit: active.unit,
          source: "keyboard",
        });
      }

      const surfaceColor = getComputedStyle(root).backgroundColor;
      const guarded = guardSeriesPaints(root, styles, { surface: surfaceColor, threshold: 3 });
      if (guarded[0]?.definition) {
        for (const mark of Array.from(surface.plot.querySelectorAll<SVGElement>(".mtrl-chart__mark"))) {
          mark.classList.add("mtrl-chart__mark--definition");
        }
      }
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
        rowHeader: "Point",
        series: [{ id: "value", label: "Value" }],
        rows: current.data.points.map((point, index) => ({
          id: point.id ?? `point:${index}`,
          label: labelOf(point, index),
          cells: { value: point.value },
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

      renderTable();
      const box = figure.getBoundingClientRect();
      const width = Math.max(120, Math.round(box.width || figure.clientWidth || 0));
      surface.setSize(width, options.height);
      draw();
    };

    const observer = surface.observe(() => render());

    render();

    const api: SparklineCore = {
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

/** Adds the public method surface to the composed sparkline. */
const withAPI =
  (component: unknown) =>
  (_host: Record<string, unknown>): SparklineComponent => {
    const chart = (component as { chart: SparklineCore }).chart;
    const element = (component as { element: HTMLElement }).element;
    const events = component as {
      on: (name: string, handler: (payload: never) => void) => unknown;
      off: (name: string, handler: (payload: never) => void) => unknown;
      lifecycle: { destroy: () => void };
    };
    // Fluent methods answer with the public API, so calls chain.
    const self = (): SparklineComponent => api;
    const api: SparklineComponent = {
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

export const createSparkline = (config: SparklineConfig = {}): SparklineComponent => {
  const settings = createSettings(config);
  const built = pipe(
    createBase,
    withEvents(),
    withElement(getElementConfig(settings)),
    withLifecycle(),
    withSparklineCore(settings),
  )(settings as never) as SparklineHost & { chart: SparklineCore };
  return withAPI(built)(built as unknown as Record<string, unknown>);
};

export default createSparkline;
