import { defineElement, type DefineOptions, type ElementInstance, type ElementSpec } from "material/elements";
import { createBarChart } from "../components/bar-chart";
import type {
  BarChartComponent,
  BarChartConfig,
  BarChartData,
  BarChartOptions,
  BarChartOrientation,
  BarChartPointDetail,
} from "../components/bar-chart/types";

const spec = {
  name: "bar-chart",
  ssr: false,
  create: (config: Record<string, unknown>) => createBarChart(config as BarChartConfig),
  styles: ["bar-chart"],
  hostStyles: ":host{display:block}",
  config: (host: HTMLElement) => {
    const options: BarChartOptions = {};
    const orientation = host.getAttribute("orientation");
    if (orientation) options.orientation = orientation as BarChartOrientation;
    if (host.hasAttribute("stacked")) options.stacked = true;
    const title = host.getAttribute("title");
    if (title) options.title = title;
    const summary = host.getAttribute("summary");
    if (summary) options.summary = summary;
    const unit = host.getAttribute("unit");
    if (unit) options.unit = unit;
    const categoryLabel = host.getAttribute("category-axis-label");
    if (categoryLabel) options.categoryAxisLabel = categoryLabel;
    const valueLabel = host.getAttribute("value-axis-label");
    if (valueLabel) options.valueAxisLabel = valueLabel;
    const height = host.getAttribute("height");
    if (height) options.height = Number(height);
    const ariaLabel = host.getAttribute("aria-label");
    if (ariaLabel) options.ariaLabel = ariaLabel;
    if (host.hasAttribute("no-legend")) options.legend = false;
    if (host.hasAttribute("no-table")) options.table = false;
    return { options };
  },
  attributes: {
    orientation: {
      type: "string",
      update: (c: BarChartComponent, value: unknown) =>
        c.setOptions({ orientation: value === null ? "vertical" : (String(value) as BarChartOrientation) }),
    },
    stacked: {
      type: "boolean",
      update: (c: BarChartComponent, value: unknown) => c.setOptions({ stacked: Boolean(value) }),
    },
    title: {
      type: "string",
      update: (c: BarChartComponent, value: unknown) => c.setOptions({ title: value === null ? "" : String(value) }),
    },
    summary: {
      type: "string",
      update: (c: BarChartComponent, value: unknown) => c.setOptions({ summary: value === null ? "" : String(value) }),
    },
    unit: {
      type: "string",
      update: (c: BarChartComponent, value: unknown) => c.setOptions({ unit: value === null ? "" : String(value) }),
    },
    "category-axis-label": {
      type: "string",
      update: (c: BarChartComponent, value: unknown) =>
        c.setOptions({ categoryAxisLabel: value === null ? "" : String(value) }),
    },
    "value-axis-label": {
      type: "string",
      update: (c: BarChartComponent, value: unknown) =>
        c.setOptions({ valueAxisLabel: value === null ? "" : String(value) }),
    },
    height: {
      type: "number",
      update: (c: BarChartComponent, value: unknown) =>
        c.setOptions({ height: typeof value === "number" ? value : 280 }),
    },
    "aria-label": {
      type: "string",
      update: (c: BarChartComponent, value: unknown) =>
        c.setOptions({ ariaLabel: value === null ? "Bar chart" : String(value) }),
    },
    "no-legend": {
      type: "boolean",
      update: (c: BarChartComponent, value: unknown) => c.setOptions({ legend: !Boolean(value) }),
    },
    "no-table": {
      type: "boolean",
      update: (c: BarChartComponent, value: unknown) => c.setOptions({ table: !Boolean(value) }),
    },
  },
  properties: {
    data: {
      get: (c: BarChartComponent) => c.getData(),
      set: (c: BarChartComponent, value: unknown) => c.setData(value as BarChartData),
      config: "data",
    },
    options: {
      get: (c: BarChartComponent) => c.getOptions(),
      set: (c: BarChartComponent, value: unknown) => c.setOptions(value as BarChartOptions),
      config: "options",
    },
  },
  methods: ["update", "setData", "setOptions", "getData", "getOptions"] as const,
  events: {
    pointfocus: { detail: (payload: unknown) => payload as BarChartPointDetail, state: true },
    pointactivate: { detail: (payload: unknown) => payload as BarChartPointDetail, state: true },
  },
} satisfies ElementSpec<BarChartComponent>;

export type BarChartSpec = typeof spec;
export type BarChartElementEventMap = {
  pointfocus: CustomEvent<BarChartPointDetail>;
  pointactivate: CustomEvent<BarChartPointDetail>;
};
export const barChartElementEventNames = Object.keys(spec.events) as (keyof BarChartElementEventMap)[];

export interface BarChartElement extends ElementInstance<BarChartSpec, BarChartComponent> {
  data: BarChartData;
  options: BarChartOptions;
  addEventListener<K extends keyof BarChartElementEventMap>(type: K, listener: (this: BarChartElement, event: BarChartElementEventMap[K]) => void, options?: boolean | AddEventListenerOptions): void;
  addEventListener<K extends keyof HTMLElementEventMap>(type: K, listener: (this: BarChartElement, event: HTMLElementEventMap[K]) => void, options?: boolean | AddEventListenerOptions): void;
  addEventListener(type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | AddEventListenerOptions): void;
  removeEventListener<K extends keyof BarChartElementEventMap>(type: K, listener: (this: BarChartElement, event: BarChartElementEventMap[K]) => void, options?: boolean | EventListenerOptions): void;
  removeEventListener<K extends keyof HTMLElementEventMap>(type: K, listener: (this: BarChartElement, event: HTMLElementEventMap[K]) => void, options?: boolean | EventListenerOptions): void;
  removeEventListener(type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | EventListenerOptions): void;
}

declare global {
  interface HTMLElementTagNameMap { "m-bar-chart": BarChartElement }
}

export const barChartElement = defineElement<BarChartComponent>(spec);

export function defineBarChart(options: DefineOptions = {}): string {
  return barChartElement.define(options);
}
