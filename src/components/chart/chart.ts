// src/components/chart/chart.ts
//
// The shared chart frame. It owns only what every chart type shares: the root
// region, title, summary, figure, plot surface, resize observer, polite live
// region, event plumbing, lifecycle and public API. It imports no chart type
// and no type-specific shared helper (scales, hatches, legend, table, contrast
// guard or point explorer), so an application pays only for the chart types it
// imports.

import { createBase, pipe, withElement, withEvents, withLifecycle } from "material/core/compose";
import { createLiveStatus } from "./shared/a11y";
import { createPlotSurface } from "./shared/svg";
import { getChartElementConfig } from "./config";
import type {
  AnyChartType,
  ChartBaseOptions,
  ChartComponent,
  ChartConfig,
  ChartDataOf,
  ChartEventsOf,
  ChartFrame,
  ChartOptionsOf,
  ChartResolvedOptionsOf,
} from "./types";

interface ChartHost {
  element: HTMLElement;
  getClass: (name: string) => string;
  emit: (event: string, data?: unknown) => void;
  on: (name: string, handler: (...args: unknown[]) => void) => unknown;
  off: (name: string, handler: (...args: unknown[]) => void) => unknown;
  lifecycle: { destroy: () => void };
}

interface ChartCore<T extends AnyChartType> {
  render: () => void;
  update: (next: { data?: ChartDataOf<T>; options?: ChartOptionsOf<T> }) => void;
  setData: (data: ChartDataOf<T>) => void;
  setOptions: (options: ChartOptionsOf<T>) => void;
  getData: () => ChartDataOf<T>;
  getOptions: () => ChartResolvedOptionsOf<T>;
  destroy: () => void;
}

const el = <K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  className?: string,
): HTMLElementTagNameMap[K] => {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  return node;
};

const withChartFrame =
  <T extends AnyChartType>(config: ChartConfig<T>) =>
  (component: ChartHost): ChartHost & { chart: ChartCore<T> } => {
    const type = config.type;
    const root = component.element;
    const doc = root.ownerDocument;
    let data: ChartDataOf<T> = type.normalizeData(config.data);
    let options: ChartResolvedOptionsOf<T> = type.resolveOptions(config.options);
    let destroyed = false;

    const title = el(doc, "h3", "mtrl-chart__title");
    const summary = el(doc, "p", "mtrl-chart__summary");
    const legendHost = el(doc, "div");
    legendHost.hidden = true;
    const figure = el(doc, "div", "mtrl-chart__figure");
    const tableHost = el(doc, "div");
    tableHost.hidden = true;
    const status = createLiveStatus();
    root.append(title, summary, legendHost, figure, tableHost, status.element);

    const surface = createPlotSurface(figure, {
      decorative: (options as ChartBaseOptions).table !== false,
    });

    const emit = <K extends keyof ChartEventsOf<T> & string>(
      event: K,
      detail: ChartEventsOf<T>[K],
    ): void => {
      component.emit(event, detail);
      if (event === "pointfocus") {
        (config.onPointFocus as ((d: unknown) => void) | undefined)?.(detail);
      } else if (event === "pointactivate") {
        (config.onPointActivate as ((d: unknown) => void) | undefined)?.(detail);
      }
      const handler = config.on?.[event];
      if (typeof handler === "function") {
        (handler as (d: unknown) => void)(detail);
      }
    };

    const sizeSurface = (minWidth = 280): { width: number; height: number } => {
      const height = (options as ChartBaseOptions).height ?? 280;
      const box = figure.getBoundingClientRect();
      const width = Math.max(minWidth, Math.round(box.width || figure.clientWidth || 0));
      surface.setSize(width, height);
      return { width, height };
    };

    const frame: ChartFrame<ChartDataOf<T>, ChartResolvedOptionsOf<T>, ChartEventsOf<T>> = {
      element: root,
      title,
      summary,
      legendHost,
      figure,
      tableHost,
      surface,
      status,
      getData: () => data,
      getOptions: () => options,
      emit,
      getClass: component.getClass,
      sizeSurface,
    };

    const renderer = type.feature(frame);

    const render = (): void => {
      if (destroyed) return;
      const base = options as ChartBaseOptions;
      const ariaLabel = base.ariaLabel ?? type.defaults.ariaLabel ?? "Chart";
      root.setAttribute("aria-label", ariaLabel);
      title.hidden = !base.title;
      if (base.title) title.textContent = base.title;
      summary.hidden = !base.summary;
      if (base.summary) summary.textContent = base.summary;
      if (base.height !== undefined) figure.style.height = `${base.height}px`;

      if (base.table !== false) {
        surface.svg.setAttribute("aria-hidden", "true");
        surface.svg.removeAttribute("role");
        surface.svg.removeAttribute("aria-label");
      } else {
        surface.svg.removeAttribute("aria-hidden");
        surface.svg.setAttribute("role", "img");
        surface.svg.setAttribute("aria-label", ariaLabel);
      }

      renderer.render();
    };

    const observer = surface.observe(() => render());

    render();

    const core: ChartCore<T> = {
      render,
      update(next) {
        if (next.data !== undefined) data = type.normalizeData(next.data);
        if (next.options !== undefined) options = type.resolveOptions(next.options, options);
        render();
      },
      setData(nextData) {
        data = type.normalizeData(nextData);
        render();
      },
      setOptions(nextOptions) {
        options = type.resolveOptions(nextOptions, options);
        render();
      },
      getData: () => data,
      getOptions: () => options,
      destroy() {
        if (destroyed) return;
        destroyed = true;
        observer();
        renderer.destroy();
        surface.destroy();
        status.destroy();
        root.replaceChildren();
      },
    };

    return { ...component, chart: core };
  };

const withAPI = <T extends AnyChartType>(
  built: ChartHost & { chart: ChartCore<T> },
): ChartComponent<T> => {
  const { chart, element } = built;
  const self = (): ChartComponent<T> => api;
  const api: ChartComponent<T> = {
    element,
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
      built.on(event, handler as (...args: unknown[]) => void);
      return self();
    },
    off: (event, handler) => {
      built.off(event, handler as (...args: unknown[]) => void);
      return self();
    },
    destroy: () => {
      chart.destroy();
      built.lifecycle.destroy();
    },
  };
  return api;
};

export const createChart = <T extends AnyChartType>(config: ChartConfig<T>): ChartComponent<T> => {
  if (!config || !config.type || typeof config.type.feature !== "function") {
    throw new TypeError("createChart requires a chart type");
  }
  const built = pipe(
    createBase,
    withEvents(),
    withElement(getChartElementConfig(config.type, config.className ?? config.class)),
    withLifecycle(),
    withChartFrame(config),
  )(config as never) as ChartHost & { chart: ChartCore<T> };
  return withAPI(built);
};

export default createChart;
