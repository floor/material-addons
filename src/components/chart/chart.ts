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
import type {
  AnyChartType,
  ChartBaseOptions,
  ChartComponent,
  ChartConfig,
  ChartDataOf,
  ChartEventsOf,
  ChartFrame,
  ChartResolvedOptionsOf,
} from "./types";

interface ChartHost {
  element: HTMLElement;
  emit: (event: string, data?: unknown) => void;
  on: (name: string, handler: (...args: unknown[]) => void) => unknown;
  off: (name: string, handler: (...args: unknown[]) => void) => unknown;
  lifecycle: { destroy: () => void };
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

export const createChart = <T extends AnyChartType>(config: ChartConfig<T>): ChartComponent<T> => {
  if (!config?.type?.feature) {
    throw new TypeError("createChart requires a chart type");
  }
  const type = config.type;
  const built = pipe(
    createBase,
    withEvents(),
    withElement({
      tag: "div",
      componentName: "chart",
      className: [type.className, type.legacyClassName, config.className ?? config.class]
        .flat()
        .filter((name): name is string => typeof name === "string" && name.length > 0),
    }),
    withLifecycle(),
  )(config as never) as ChartHost;
  const root = built.element;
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
    built.emit(event, detail);
    ((event === "pointfocus" ? config.onPointFocus : config.onPointActivate) as ((d: unknown) => void) | undefined)?.(detail);
    (config.on?.[event] as ((d: unknown) => void) | undefined)?.(detail);
  };

  const sizeSurface = (minWidth = 280): void => {
    const height = (options as ChartBaseOptions).height ?? 280;
    const box = figure.getBoundingClientRect();
    surface.setSize(Math.max(minWidth, Math.round(box.width || figure.clientWidth || 0)), height);
  };

  const renderer = type.feature({
    element: root,
    legendHost,
    figure,
    tableHost,
    surface,
    status,
    getData: () => data,
    getOptions: () => options,
    emit,
    sizeSurface,
  });

  const render = (): void => {
    if (destroyed) return;
    const base = options as ChartBaseOptions;
    const ariaLabel = base.ariaLabel ?? "Chart";
    root.setAttribute("aria-label", ariaLabel);
    title.hidden = !base.title;
    if (base.title) title.textContent = base.title;
    summary.hidden = !base.summary;
    if (base.summary) summary.textContent = base.summary;
    if (base.height) figure.style.height = `${base.height}px`;
    const svg = surface.svg;
    if (base.table !== false) {
      svg.setAttribute("aria-hidden", "true");
      svg.removeAttribute("role");
      svg.removeAttribute("aria-label");
    } else {
      svg.removeAttribute("aria-hidden");
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-label", ariaLabel);
    }

    renderer.render();
  };

  const observer = surface.observe(render);
  render();

  const api: ChartComponent<T> = {
    element: root,
    update(next) {
      if (next.data !== undefined) data = type.normalizeData(next.data);
      if (next.options !== undefined) options = type.resolveOptions(next.options, options);
      render();
      return api;
    },
    setData(nextData) {
      data = type.normalizeData(nextData);
      render();
      return api;
    },
    setOptions(nextOptions) {
      options = type.resolveOptions(nextOptions, options);
      render();
      return api;
    },
    getData: () => data,
    getOptions: () => options,
    on(event, handler) {
      built.on(event, handler as (...args: unknown[]) => void);
      return api;
    },
    off(event, handler) {
      built.off(event, handler as (...args: unknown[]) => void);
      return api;
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      observer();
      renderer.destroy();
      surface.destroy();
      status.destroy();
      root.replaceChildren();
      built.lifecycle.destroy();
    },
  };

  return api;
};

export default createChart;
