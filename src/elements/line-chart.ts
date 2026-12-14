import { defineElement, type DefineOptions, type ElementInstance, type ElementSpec } from "material/elements";
import { createLineChart } from "../components/line-chart";
import type {
  LineChartComponent,
  LineChartConfig,
  LineChartData,
  LineChartOptions,
  LineChartPointDetail,
  LineChartXScale,
} from "../components/line-chart/types";

const spec = {
  name: "line-chart",
  ssr: false,
  create: (config: Record<string, unknown>) => createLineChart(config as LineChartConfig),
  styles: ["line-chart"],
  hostStyles: ":host{display:block}",
  config: (host: HTMLElement) => {
    const options: LineChartOptions = {};
    if (host.hasAttribute("area")) options.area = true;
    const scale = host.getAttribute("x-scale");
    if (scale) options.xScale = scale as LineChartXScale;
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
    area: {
      type: "boolean",
      update: (c: LineChartComponent, value: unknown) => c.setOptions({ area: Boolean(value) }),
    },
    "x-scale": {
      type: "string",
      update: (c: LineChartComponent, value: unknown) =>
        c.setOptions({ xScale: value === null ? undefined : (String(value) as LineChartXScale) }),
    },
    title: {
      type: "string",
      update: (c: LineChartComponent, value: unknown) => c.setOptions({ title: value === null ? "" : String(value) }),
    },
    summary: {
      type: "string",
      update: (c: LineChartComponent, value: unknown) => c.setOptions({ summary: value === null ? "" : String(value) }),
    },
    unit: {
      type: "string",
      update: (c: LineChartComponent, value: unknown) => c.setOptions({ unit: value === null ? "" : String(value) }),
    },
    "x-axis-label": {
      type: "string",
      update: (c: LineChartComponent, value: unknown) =>
        c.setOptions({ xAxisLabel: value === null ? "" : String(value) }),
    },
    "value-axis-label": {
      type: "string",
      update: (c: LineChartComponent, value: unknown) =>
        c.setOptions({ valueAxisLabel: value === null ? "" : String(value) }),
    },
    height: {
      type: "number",
      update: (c: LineChartComponent, value: unknown) =>
        c.setOptions({ height: typeof value === "number" ? value : 280 }),
    },
    "aria-label": {
      type: "string",
      update: (c: LineChartComponent, value: unknown) =>
        c.setOptions({ ariaLabel: value === null ? "Line chart" : String(value) }),
    },
    "no-legend": {
      type: "boolean",
      update: (c: LineChartComponent, value: unknown) => c.setOptions({ legend: !Boolean(value) }),
    },
    "no-table": {
      type: "boolean",
      update: (c: LineChartComponent, value: unknown) => c.setOptions({ table: !Boolean(value) }),
    },
  },
  properties: {
    data: {
      get: (c: LineChartComponent) => c.getData(),
      set: (c: LineChartComponent, value: unknown) => c.setData(value as LineChartData),
      config: "data",
    },
    options: {
      get: (c: LineChartComponent) => c.getOptions(),
      set: (c: LineChartComponent, value: unknown) => c.setOptions(value as LineChartOptions),
      config: "options",
    },
  },
  methods: ["update", "setData", "setOptions", "getData", "getOptions"] as const,
  events: {
    pointfocus: { detail: (payload: unknown) => payload as LineChartPointDetail, state: true },
    pointactivate: { detail: (payload: unknown) => payload as LineChartPointDetail, state: true },
  },
} satisfies ElementSpec<LineChartComponent>;

export type LineChartSpec = typeof spec;
export type LineChartElementEventMap = {
  pointfocus: CustomEvent<LineChartPointDetail>;
  pointactivate: CustomEvent<LineChartPointDetail>;
};
export const lineChartElementEventNames = Object.keys(spec.events) as (keyof LineChartElementEventMap)[];

export interface LineChartElement extends ElementInstance<LineChartSpec, LineChartComponent> {
  data: LineChartData;
  options: LineChartOptions;
  addEventListener<K extends keyof LineChartElementEventMap>(type: K, listener: (this: LineChartElement, event: LineChartElementEventMap[K]) => void, options?: boolean | AddEventListenerOptions): void;
  addEventListener<K extends keyof HTMLElementEventMap>(type: K, listener: (this: LineChartElement, event: HTMLElementEventMap[K]) => void, options?: boolean | AddEventListenerOptions): void;
  addEventListener(type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | AddEventListenerOptions): void;
  removeEventListener<K extends keyof LineChartElementEventMap>(type: K, listener: (this: LineChartElement, event: LineChartElementEventMap[K]) => void, options?: boolean | EventListenerOptions): void;
  removeEventListener<K extends keyof HTMLElementEventMap>(type: K, listener: (this: LineChartElement, event: HTMLElementEventMap[K]) => void, options?: boolean | EventListenerOptions): void;
  removeEventListener(type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | EventListenerOptions): void;
}

declare global {
  interface HTMLElementTagNameMap { "m-line-chart": LineChartElement }
}

export const lineChartElement = defineElement<LineChartComponent>(spec);

export function defineLineChart(options: DefineOptions = {}): string {
  return lineChartElement.define(options);
}
