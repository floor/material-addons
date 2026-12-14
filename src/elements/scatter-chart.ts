import { defineElement, type DefineOptions, type ElementInstance, type ElementSpec } from "material/elements";
import { createScatterChart } from "../components/scatter-chart";
import type {
  ScatterChartComponent,
  ScatterChartConfig,
  ScatterChartOptions,
  ScatterData,
  ScatterPointDetail,
} from "../components/scatter-chart/types";

const spec = {
  name: "scatter-chart",
  ssr: false,
  create: (config: Record<string, unknown>) => createScatterChart(config as ScatterChartConfig),
  styles: ["scatter-chart"],
  hostStyles: ":host{display:block}",
  config: (host: HTMLElement) => {
    const options: ScatterChartOptions = {};
    const title = host.getAttribute("title");
    if (title) options.title = title;
    const summary = host.getAttribute("summary");
    if (summary) options.summary = summary;
    const unit = host.getAttribute("unit");
    if (unit) options.unit = unit;
    const xLabel = host.getAttribute("x-axis-label");
    if (xLabel) options.xAxisLabel = xLabel;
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
    title: {
      type: "string",
      update: (c: ScatterChartComponent, value: unknown) => c.setOptions({ title: value === null ? "" : String(value) }),
    },
    summary: {
      type: "string",
      update: (c: ScatterChartComponent, value: unknown) => c.setOptions({ summary: value === null ? "" : String(value) }),
    },
    unit: {
      type: "string",
      update: (c: ScatterChartComponent, value: unknown) => c.setOptions({ unit: value === null ? "" : String(value) }),
    },
    "x-axis-label": {
      type: "string",
      update: (c: ScatterChartComponent, value: unknown) =>
        c.setOptions({ xAxisLabel: value === null ? "" : String(value) }),
    },
    "value-axis-label": {
      type: "string",
      update: (c: ScatterChartComponent, value: unknown) =>
        c.setOptions({ valueAxisLabel: value === null ? "" : String(value) }),
    },
    height: {
      type: "number",
      update: (c: ScatterChartComponent, value: unknown) =>
        c.setOptions({ height: typeof value === "number" ? value : 280 }),
    },
    "aria-label": {
      type: "string",
      update: (c: ScatterChartComponent, value: unknown) =>
        c.setOptions({ ariaLabel: value === null ? "Scatter chart" : String(value) }),
    },
    "no-legend": {
      type: "boolean",
      update: (c: ScatterChartComponent, value: unknown) => c.setOptions({ legend: !Boolean(value) }),
    },
    "no-table": {
      type: "boolean",
      update: (c: ScatterChartComponent, value: unknown) => c.setOptions({ table: !Boolean(value) }),
    },
  },
  properties: {
    data: {
      get: (c: ScatterChartComponent) => c.getData(),
      set: (c: ScatterChartComponent, value: unknown) => c.setData(value as ScatterData),
      config: "data",
    },
    options: {
      get: (c: ScatterChartComponent) => c.getOptions(),
      set: (c: ScatterChartComponent, value: unknown) => c.setOptions(value as ScatterChartOptions),
      config: "options",
    },
  },
  methods: ["update", "setData", "setOptions", "getData", "getOptions"] as const,
  events: {
    pointfocus: { detail: (payload: unknown) => payload as ScatterPointDetail, state: true },
    pointactivate: { detail: (payload: unknown) => payload as ScatterPointDetail, state: true },
  },
} satisfies ElementSpec<ScatterChartComponent>;

export type ScatterChartSpec = typeof spec;
export type ScatterChartElementEventMap = {
  pointfocus: CustomEvent<ScatterPointDetail>;
  pointactivate: CustomEvent<ScatterPointDetail>;
};
export const scatterChartElementEventNames = Object.keys(spec.events) as (keyof ScatterChartElementEventMap)[];

export interface ScatterChartElement extends ElementInstance<ScatterChartSpec, ScatterChartComponent> {
  data: ScatterData;
  options: ScatterChartOptions;
  addEventListener<K extends keyof ScatterChartElementEventMap>(type: K, listener: (this: ScatterChartElement, event: ScatterChartElementEventMap[K]) => void, options?: boolean | AddEventListenerOptions): void;
  addEventListener<K extends keyof HTMLElementEventMap>(type: K, listener: (this: ScatterChartElement, event: HTMLElementEventMap[K]) => void, options?: boolean | AddEventListenerOptions): void;
  addEventListener(type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | AddEventListenerOptions): void;
  removeEventListener<K extends keyof ScatterChartElementEventMap>(type: K, listener: (this: ScatterChartElement, event: ScatterChartElementEventMap[K]) => void, options?: boolean | EventListenerOptions): void;
  removeEventListener<K extends keyof HTMLElementEventMap>(type: K, listener: (this: ScatterChartElement, event: HTMLElementEventMap[K]) => void, options?: boolean | EventListenerOptions): void;
  removeEventListener(type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | EventListenerOptions): void;
}

declare global {
  interface HTMLElementTagNameMap { "m-scatter-chart": ScatterChartElement }
}

export const scatterChartElement = defineElement<ScatterChartComponent>(spec);

export function defineScatterChart(options: DefineOptions = {}): string {
  return scatterChartElement.define(options);
}
