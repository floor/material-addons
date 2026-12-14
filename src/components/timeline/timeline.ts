// src/components/timeline/timeline.ts

/**
 * The timeline: a read-only chronological event list. Events carry stable ids
 * and a date; the list is a native ordered list and each date is a native
 * `<time>` element, so the order and the machine-readable date survive for
 * assistive technology. Caller-provided content is rendered as supplied.
 */

import { createBase, pipe, withElement, withLifecycle } from "material/core/compose";
import { TIMELINE_DATE_FORMAT } from "./constants";
import { createSettings, getElementConfig, normalizeData, resolveOptions, type NormalizedTimelineEvent, type TimelineSettings } from "./config";
import type { TimelineComponent, TimelineConfig, TimelineData, TimelineOptions } from "./types";

export type { TimelineComponent };

interface TimelineHost {
  element: HTMLElement;
  getClass: (name: string) => string;
}

interface TimelineCore {
  settings: TimelineSettings;
  render: () => void;
  update: (next: { data?: TimelineData; options?: TimelineOptions }) => void;
  setData: (data: TimelineData) => void;
  setOptions: (options: TimelineOptions) => void;
  getData: () => TimelineData;
  getOptions: () => TimelineOptions;
  destroy: () => void;
}

const createNode = <K extends keyof HTMLElementTagNameMap>(
  document: Document,
  tag: K,
  className?: string,
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
};

const withTimelineCore =
  (settings: TimelineSettings) =>
  (component: TimelineHost): TimelineHost & { chart: TimelineCore } => {
    const root = component.element;
    const doc = root.ownerDocument;
    let current = settings;
    let destroyed = false;

    const title = createNode(doc, "h3", "mtrl-timeline__title");
    const summary = createNode(doc, "p", "mtrl-timeline__summary");
    const list = createNode(doc, "ol", "mtrl-timeline__list");
    root.append(title, summary, list);

    const render = (): void => {
      if (destroyed) return;
      const options = current.options;
      root.setAttribute("aria-label", options.ariaLabel);
      title.hidden = !options.title;
      if (options.title) title.textContent = options.title;
      summary.hidden = !options.summary;
      if (options.summary) summary.textContent = options.summary;
      list.setAttribute("aria-label", options.ariaLabel);

      let formatter: Intl.DateTimeFormat;
      try {
        formatter = new Intl.DateTimeFormat(options.locale, options.dateTimeFormat ?? TIMELINE_DATE_FORMAT);
      } catch {
        // An unusable locale tag falls back to the runtime locale rather than
        // failing the render.
        formatter = new Intl.DateTimeFormat(undefined, TIMELINE_DATE_FORMAT);
      }

      const ordered = current.data.events
        .map((event, index) => ({ event, index }))
        .sort((left, right) => {
          const delta = left.event.date.getTime() - right.event.date.getTime();
          // Equal timestamps keep the caller's order; the explicit index
          // keeps the result stable across engines.
          if (delta !== 0) return options.order === "descending" ? -delta : delta;
          return left.index - right.index;
        });

      list.replaceChildren();
      for (const { event } of ordered) {
        list.append(item(event, formatter));
      }
    };

    const item = (event: NormalizedTimelineEvent, formatter: Intl.DateTimeFormat): HTMLLIElement => {
      const node = createNode(doc, "li", "mtrl-timeline__item");
      node.setAttribute("data-event", event.id);
      const time = createNode(doc, "time", "mtrl-timeline__time");
      time.setAttribute("datetime", event.date.toISOString());
      time.textContent = formatter.format(event.date);
      node.append(time);
      const content = createNode(doc, "div", "mtrl-timeline__content");
      if (typeof event.content === "string") content.textContent = event.content;
      else if (event.content) content.append(event.content);
      node.append(content);
      return node;
    };

    render();

    const api: TimelineCore = {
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
        root.replaceChildren();
      },
    };

    return { ...component, chart: api };
  };

const withAPI =
  (component: unknown) =>
  (_host: Record<string, unknown>): TimelineComponent => {
    const chart = (component as { chart: TimelineCore }).chart;
    const element = (component as { element: HTMLElement }).element;
    // Fluent methods answer with the public API, so calls chain.
    const self = (): TimelineComponent => api;
    const api: TimelineComponent = {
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
      destroy: () => {
        chart.destroy();
      },
    };
    return api;
  };

export const createTimeline = (config: TimelineConfig = {}): TimelineComponent => {
  const settings = createSettings(config);
  const built = pipe(
    createBase,
    withElement(getElementConfig(settings)),
    withLifecycle(),
    withTimelineCore(settings),
  )(settings as never) as TimelineHost & { chart: TimelineCore };
  return withAPI(built)(built as unknown as Record<string, unknown>);
};

export default createTimeline;
