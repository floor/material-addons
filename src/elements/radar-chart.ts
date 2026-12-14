import { defineElement, type DefineOptions, type ElementInstance, type ElementSpec } from "material/elements";
import { createRadarChart } from "../components/radar-chart";
import type {
  RadarChartComponent,
  RadarChartConfig,
  RadarChartOptions,
  RadarData,
  RadarPointDetail,
} from "../components/radar-chart/types";

const spec = {
  name: "radar-chart",
  ssr: false,
  create: (config: Record<string, unknown>) => createRadarChart(config as RadarChartConfig),
  styles: ["radar-chart"],
  hostStyles: ":host{display:block}",
  config: (host: HTMLElement) => {
    const options: RadarChartOptions = {};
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
    title: {
      type: "string",
      update: (c: RadarChartComponent, value: unknown) => c.setOptions({ title: value === null ? "" : String(value) }),
    },
    summary: {
      type: "string",
      update: (c: RadarChartComponent, value: unknown) => c.setOptions({ summary: value === null ? "" : String(value) }),
    },
    unit: {
      type: "string",
      update: (c: RadarChartComponent, value: unknown) => c.setOptions({ unit: value === null ? "" : String(value) }),
    },
    height: {
      type: "number",
      update: (c: RadarChartComponent, value: unknown) =>
        c.setOptions({ height: typeof value === "number" ? value : 320 }),
    },
    "aria-label": {
      type: "string",
      update: (c: RadarChartComponent, value: unknown) =>
        c.setOptions({ ariaLabel: value === null ? "Radar chart" : String(value) }),
    },
    "no-legend": {
      type: "boolean",
      update: (c: RadarChartComponent, value: unknown) => c.setOptions({ legend: !Boolean(value) }),
    },
    "no-table": {
      type: "boolean",
      update: (c: RadarChartComponent, value: unknown) => c.setOptions({ table: !Boolean(value) }),
    },
  },
  properties: {
    data: {
      get: (c: RadarChartComponent) => c.getData(),
      set: (c: RadarChartComponent, value: unknown) => c.setData(value as RadarData),
      config: "data",
    },
    options: {
      get: (c: RadarChartComponent) => c.getOptions(),
      set: (c: RadarChartComponent, value: unknown) => c.setOptions(value as RadarChartOptions),
      config: "options",
    },
  },
  methods: ["update", "setData", "setOptions", "getData", "getOptions"] as const,
  events: {
    pointfocus: { detail: (payload: unknown) => payload as RadarPointDetail, state: true },
    pointactivate: { detail: (payload: unknown) => payload as RadarPointDetail, state: true },
  },
} satisfies ElementSpec<RadarChartComponent>;

export type RadarChartSpec = typeof spec;
export type RadarChartElementEventMap = {
  pointfocus: CustomEvent<RadarPointDetail>;
  pointactivate: CustomEvent<RadarPointDetail>;
};
export const radarChartElementEventNames = Object.keys(spec.events) as (keyof RadarChartElementEventMap)[];

export interface RadarChartElement extends ElementInstance<RadarChartSpec, RadarChartComponent> {
  data: RadarData;
  options: RadarChartOptions;
  addEventListener<K extends keyof RadarChartElementEventMap>(type: K, listener: (this: RadarChartElement, event: RadarChartElementEventMap[K]) => void, options?: boolean | AddEventListenerOptions): void;
  addEventListener<K extends keyof HTMLElementEventMap>(type: K, listener: (this: RadarChartElement, event: HTMLElementEventMap[K]) => void, options?: boolean | AddEventListenerOptions): void;
  addEventListener(type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | AddEventListenerOptions): void;
  removeEventListener<K extends keyof RadarChartElementEventMap>(type: K, listener: (this: RadarChartElement, event: RadarChartElementEventMap[K]) => void, options?: boolean | EventListenerOptions): void;
  removeEventListener<K extends keyof HTMLElementEventMap>(type: K, listener: (this: RadarChartElement, event: HTMLElementEventMap[K]) => void, options?: boolean | EventListenerOptions): void;
  removeEventListener(type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | EventListenerOptions): void;
}

declare global {
  interface HTMLElementTagNameMap { "m-radar-chart": RadarChartElement }
}

export const radarChartElement = defineElement<RadarChartComponent>(spec);

export function defineRadarChart(options: DefineOptions = {}): string {
  return radarChartElement.define(options);
}
