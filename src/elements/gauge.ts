import { defineElement, type DefineOptions, type ElementInstance, type ElementSpec } from "material/elements";
import { createGauge } from "../components/gauge";
import type { GaugeComponent, GaugeConfig, GaugeData, GaugeOptions } from "../components/gauge/types";

const spec = {
  name: "gauge",
  ssr: false,
  create: (config: Record<string, unknown>) => createGauge(config as GaugeConfig),
  styles: ["gauge"],
  hostStyles: ":host{display:block}",
  config: (host: HTMLElement) => {
    const options: GaugeOptions = {};
    const min = host.getAttribute("min");
    if (min) options.min = Number(min);
    const max = host.getAttribute("max");
    if (max) options.max = Number(max);
    const unit = host.getAttribute("unit");
    if (unit) options.unit = unit;
    const title = host.getAttribute("title");
    if (title) options.title = title;
    const summary = host.getAttribute("summary");
    if (summary) options.summary = summary;
    const height = host.getAttribute("height");
    if (height) options.height = Number(height);
    const ariaLabel = host.getAttribute("aria-label");
    if (ariaLabel) options.ariaLabel = ariaLabel;
    const thresholds = host.getAttribute("thresholds");
    if (thresholds) options.thresholds = thresholds.split(",").map((value) => Number(value.trim()));
    const value = host.getAttribute("value");
    const data: GaugeData = value === null ? { value: null } : { value: Number(value) };
    return { data, options };
  },
  attributes: {
    value: {
      type: "number",
      update: (c: GaugeComponent, value: unknown) =>
        c.setData({ value: typeof value === "number" ? value : null }),
    },
    min: {
      type: "number",
      update: (c: GaugeComponent, value: unknown) =>
        c.setOptions({ min: typeof value === "number" ? value : 0 }),
    },
    max: {
      type: "number",
      update: (c: GaugeComponent, value: unknown) =>
        c.setOptions({ max: typeof value === "number" ? value : 100 }),
    },
    unit: {
      type: "string",
      update: (c: GaugeComponent, value: unknown) => c.setOptions({ unit: value === null ? "" : String(value) }),
    },
    title: {
      type: "string",
      update: (c: GaugeComponent, value: unknown) => c.setOptions({ title: value === null ? "" : String(value) }),
    },
    summary: {
      type: "string",
      update: (c: GaugeComponent, value: unknown) => c.setOptions({ summary: value === null ? "" : String(value) }),
    },
    height: {
      type: "number",
      update: (c: GaugeComponent, value: unknown) =>
        c.setOptions({ height: typeof value === "number" ? value : 200 }),
    },
    "aria-label": {
      type: "string",
      update: (c: GaugeComponent, value: unknown) =>
        c.setOptions({ ariaLabel: value === null ? "Gauge" : String(value) }),
    },
    thresholds: {
      type: "string",
      update: (c: GaugeComponent, value: unknown) =>
        c.setOptions({ thresholds: value === null ? [] : String(value).split(",").map((entry) => Number(entry.trim())) }),
    },
  },
  properties: {
    data: {
      get: (c: GaugeComponent) => c.getData(),
      set: (c: GaugeComponent, value: unknown) => c.setData(value as GaugeData),
      config: "data",
    },
    options: {
      get: (c: GaugeComponent) => c.getOptions(),
      set: (c: GaugeComponent, value: unknown) => c.setOptions(value as GaugeOptions),
      config: "options",
    },
  },
  methods: ["update", "setData", "setOptions", "getData", "getOptions"] as const,
  events: {},
} satisfies ElementSpec<GaugeComponent>;

export type GaugeSpec = typeof spec;
export type GaugeElementEventMap = Record<never, never>;
export const gaugeElementEventNames = [] as const;

export interface GaugeElement extends ElementInstance<GaugeSpec, GaugeComponent> {
  data: GaugeData;
  options: GaugeOptions;
}

declare global {
  interface HTMLElementTagNameMap { "m-gauge": GaugeElement }
}

export const gaugeElement = defineElement<GaugeComponent>(spec);

export function defineGauge(options: DefineOptions = {}): string {
  return gaugeElement.define(options);
}
