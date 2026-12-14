import { defineElement, type DefineOptions, type ElementInstance, type ElementSpec } from "material/elements";
import { createPieChart } from "../components/pie-chart";
import type {
  PieChartComponent,
  PieChartConfig,
  PieChartData,
  PieChartOptions,
  PieChartPointDetail,
} from "../components/pie-chart/types";

const spec = {
  name: "pie-chart",
  ssr: false,
  create: (config: Record<string, unknown>) => createPieChart(config as PieChartConfig),
  styles: ["pie-chart"],
  hostStyles: ":host{display:block}",
  config: (host: HTMLElement) => {
    const options: PieChartOptions = {};
    if (host.hasAttribute("doughnut")) options.doughnut = true;
    const innerRadius = host.getAttribute("inner-radius");
    if (innerRadius) options.innerRadius = Number(innerRadius);
    const title = host.getAttribute("title");
    if (title) options.title = title;
    const summary = host.getAttribute("summary");
    if (summary) options.summary = summary;
    const unit = host.getAttribute("unit");
    if (unit) options.unit = unit;
    const height = host.getAttribute("height");
    if (height) options.height = Number(height);
    const ariaLabel = host.getAttribute("aria-label");
    if (ariaLabel) options.ariaLabel = ariaLabel;
    if (host.hasAttribute("no-legend")) options.legend = false;
    if (host.hasAttribute("no-table")) options.table = false;
    return { options };
  },
  attributes: {
    doughnut: {
      type: "boolean",
      update: (c: PieChartComponent, value: unknown) => c.setOptions({ doughnut: Boolean(value) }),
    },
    "inner-radius": {
      type: "number",
      update: (c: PieChartComponent, value: unknown) =>
        c.setOptions({ innerRadius: typeof value === "number" ? value : 0.55 }),
    },
    title: {
      type: "string",
      update: (c: PieChartComponent, value: unknown) => c.setOptions({ title: value === null ? "" : String(value) }),
    },
    summary: {
      type: "string",
      update: (c: PieChartComponent, value: unknown) => c.setOptions({ summary: value === null ? "" : String(value) }),
    },
    unit: {
      type: "string",
      update: (c: PieChartComponent, value: unknown) => c.setOptions({ unit: value === null ? "" : String(value) }),
    },
    height: {
      type: "number",
      update: (c: PieChartComponent, value: unknown) =>
        c.setOptions({ height: typeof value === "number" ? value : 280 }),
    },
    "aria-label": {
      type: "string",
      update: (c: PieChartComponent, value: unknown) =>
        c.setOptions({ ariaLabel: value === null ? "Pie chart" : String(value) }),
    },
    "no-legend": {
      type: "boolean",
      update: (c: PieChartComponent, value: unknown) => c.setOptions({ legend: !Boolean(value) }),
    },
    "no-table": {
      type: "boolean",
      update: (c: PieChartComponent, value: unknown) => c.setOptions({ table: !Boolean(value) }),
    },
  },
  properties: {
    data: {
      get: (c: PieChartComponent) => c.getData(),
      set: (c: PieChartComponent, value: unknown) => c.setData(value as PieChartData),
      config: "data",
    },
    options: {
      get: (c: PieChartComponent) => c.getOptions(),
      set: (c: PieChartComponent, value: unknown) => c.setOptions(value as PieChartOptions),
      config: "options",
    },
  },
  methods: ["update", "setData", "setOptions", "getData", "getOptions"] as const,
  events: {
    pointfocus: { detail: (payload: unknown) => payload as PieChartPointDetail, state: true },
    pointactivate: { detail: (payload: unknown) => payload as PieChartPointDetail, state: true },
  },
} satisfies ElementSpec<PieChartComponent>;

export type PieChartSpec = typeof spec;
export type PieChartElementEventMap = {
  pointfocus: CustomEvent<PieChartPointDetail>;
  pointactivate: CustomEvent<PieChartPointDetail>;
};
export const pieChartElementEventNames = Object.keys(spec.events) as (keyof PieChartElementEventMap)[];

export interface PieChartElement extends ElementInstance<PieChartSpec, PieChartComponent> {
  data: PieChartData;
  options: PieChartOptions;
  addEventListener<K extends keyof PieChartElementEventMap>(type: K, listener: (this: PieChartElement, event: PieChartElementEventMap[K]) => void, options?: boolean | AddEventListenerOptions): void;
  addEventListener<K extends keyof HTMLElementEventMap>(type: K, listener: (this: PieChartElement, event: HTMLElementEventMap[K]) => void, options?: boolean | AddEventListenerOptions): void;
  addEventListener(type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | AddEventListenerOptions): void;
  removeEventListener<K extends keyof PieChartElementEventMap>(type: K, listener: (this: PieChartElement, event: PieChartElementEventMap[K]) => void, options?: boolean | EventListenerOptions): void;
  removeEventListener<K extends keyof HTMLElementEventMap>(type: K, listener: (this: PieChartElement, event: HTMLElementEventMap[K]) => void, options?: boolean | EventListenerOptions): void;
  removeEventListener(type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | EventListenerOptions): void;
}

declare global {
  interface HTMLElementTagNameMap { "m-pie-chart": PieChartElement }
}

export const pieChartElement = defineElement<PieChartComponent>(spec);

export function definePieChart(options: DefineOptions = {}): string {
  return pieChartElement.define(options);
}
