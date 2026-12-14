import { defineElement, type DefineOptions, type ElementInstance, type ElementSpec } from "material/elements";
import { createMeter } from "../components/meter";
import type { MeterComponent, MeterConfig, MeterData, MeterOptions } from "../components/meter/types";

const spec = {
  name: "meter",
  ssr: false,
  create: (config: Record<string, unknown>) => createMeter(config as MeterConfig),
  styles: ["meter"],
  hostStyles: ":host{display:block}",
  config: (host: HTMLElement) => {
    const options: MeterOptions = {};
    const min = host.getAttribute("min");
    if (min) options.min = Number(min);
    const max = host.getAttribute("max");
    if (max) options.max = Number(max);
    const low = host.getAttribute("low");
    if (low) options.low = Number(low);
    const high = host.getAttribute("high");
    if (high) options.high = Number(high);
    const optimum = host.getAttribute("optimum");
    if (optimum) options.optimum = Number(optimum);
    const unit = host.getAttribute("unit");
    if (unit) options.unit = unit;
    const title = host.getAttribute("title");
    if (title) options.title = title;
    const summary = host.getAttribute("summary");
    if (summary) options.summary = summary;
    const ariaLabel = host.getAttribute("aria-label");
    if (ariaLabel) options.ariaLabel = ariaLabel;
    const value = host.getAttribute("value");
    const data: MeterData = value === null ? { value: null } : { value: Number(value) };
    return { data, options };
  },
  attributes: {
    value: {
      type: "number",
      update: (c: MeterComponent, value: unknown) =>
        c.setData({ value: typeof value === "number" ? value : null }),
    },
    min: {
      type: "number",
      update: (c: MeterComponent, value: unknown) => c.setOptions({ min: typeof value === "number" ? value : 0 }),
    },
    max: {
      type: "number",
      update: (c: MeterComponent, value: unknown) => c.setOptions({ max: typeof value === "number" ? value : 100 }),
    },
    low: {
      type: "number",
      update: (c: MeterComponent, value: unknown) =>
        c.setOptions({ low: typeof value === "number" ? value : undefined }),
    },
    high: {
      type: "number",
      update: (c: MeterComponent, value: unknown) =>
        c.setOptions({ high: typeof value === "number" ? value : undefined }),
    },
    optimum: {
      type: "number",
      update: (c: MeterComponent, value: unknown) =>
        c.setOptions({ optimum: typeof value === "number" ? value : undefined }),
    },
    unit: {
      type: "string",
      update: (c: MeterComponent, value: unknown) => c.setOptions({ unit: value === null ? "" : String(value) }),
    },
    title: {
      type: "string",
      update: (c: MeterComponent, value: unknown) => c.setOptions({ title: value === null ? "" : String(value) }),
    },
    summary: {
      type: "string",
      update: (c: MeterComponent, value: unknown) => c.setOptions({ summary: value === null ? "" : String(value) }),
    },
    "aria-label": {
      type: "string",
      update: (c: MeterComponent, value: unknown) =>
        c.setOptions({ ariaLabel: value === null ? "Meter" : String(value) }),
    },
  },
  properties: {
    data: {
      get: (c: MeterComponent) => c.getData(),
      set: (c: MeterComponent, value: unknown) => c.setData(value as MeterData),
      config: "data",
    },
    options: {
      get: (c: MeterComponent) => c.getOptions(),
      set: (c: MeterComponent, value: unknown) => c.setOptions(value as MeterOptions),
      config: "options",
    },
  },
  methods: ["update", "setData", "setOptions", "getData", "getOptions"] as const,
  events: {},
} satisfies ElementSpec<MeterComponent>;

export type MeterSpec = typeof spec;
export type MeterElementEventMap = Record<never, never>;
export const meterElementEventNames = [] as const;

export interface MeterElement extends ElementInstance<MeterSpec, MeterComponent> {
  data: MeterData;
  options: MeterOptions;
}

declare global {
  interface HTMLElementTagNameMap { "m-meter": MeterElement }
}

export const meterElement = defineElement<MeterComponent>(spec);

export function defineMeter(options: DefineOptions = {}): string {
  return meterElement.define(options);
}
