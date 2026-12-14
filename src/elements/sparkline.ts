import { defineElement, type DefineOptions, type ElementInstance, type ElementSpec } from "material/elements";
import { createSparkline } from "../components/sparkline";
import type {
  SparklineComponent,
  SparklineConfig,
  SparklineData,
  SparklineOptions,
  SparklinePointDetail,
} from "../components/sparkline/types";

const spec = {
  name: "sparkline",
  ssr: false,
  create: (config: Record<string, unknown>) => createSparkline(config as SparklineConfig),
  styles: ["sparkline"],
  hostStyles: ":host{display:block}",
  config: (host: HTMLElement) => {
    const options: SparklineOptions = {};
    if (host.hasAttribute("area")) options.area = true;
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
    if (host.hasAttribute("include-zero")) options.includeZero = true;
    if (host.hasAttribute("no-table")) options.table = false;
    return { options };
  },
  attributes: {
    area: {
      type: "boolean",
      update: (c: SparklineComponent, value: unknown) => c.setOptions({ area: Boolean(value) }),
    },
    title: {
      type: "string",
      update: (c: SparklineComponent, value: unknown) => c.setOptions({ title: value === null ? "" : String(value) }),
    },
    summary: {
      type: "string",
      update: (c: SparklineComponent, value: unknown) => c.setOptions({ summary: value === null ? "" : String(value) }),
    },
    unit: {
      type: "string",
      update: (c: SparklineComponent, value: unknown) => c.setOptions({ unit: value === null ? "" : String(value) }),
    },
    height: {
      type: "number",
      update: (c: SparklineComponent, value: unknown) =>
        c.setOptions({ height: typeof value === "number" ? value : 48 }),
    },
    "aria-label": {
      type: "string",
      update: (c: SparklineComponent, value: unknown) =>
        c.setOptions({ ariaLabel: value === null ? "Sparkline" : String(value) }),
    },
    "include-zero": {
      type: "boolean",
      update: (c: SparklineComponent, value: unknown) => c.setOptions({ includeZero: Boolean(value) }),
    },
    "no-table": {
      type: "boolean",
      update: (c: SparklineComponent, value: unknown) => c.setOptions({ table: !Boolean(value) }),
    },
  },
  properties: {
    data: {
      get: (c: SparklineComponent) => c.getData(),
      set: (c: SparklineComponent, value: unknown) => c.setData(value as SparklineData),
      config: "data",
    },
    options: {
      get: (c: SparklineComponent) => c.getOptions(),
      set: (c: SparklineComponent, value: unknown) => c.setOptions(value as SparklineOptions),
      config: "options",
    },
  },
  methods: ["update", "setData", "setOptions", "getData", "getOptions"] as const,
  events: {
    pointfocus: { detail: (payload: unknown) => payload as SparklinePointDetail, state: true },
    pointactivate: { detail: (payload: unknown) => payload as SparklinePointDetail, state: true },
  },
} satisfies ElementSpec<SparklineComponent>;

export type SparklineSpec = typeof spec;
export type SparklineElementEventMap = {
  pointfocus: CustomEvent<SparklinePointDetail>;
  pointactivate: CustomEvent<SparklinePointDetail>;
};
export const sparklineElementEventNames = Object.keys(spec.events) as (keyof SparklineElementEventMap)[];

export interface SparklineElement extends ElementInstance<SparklineSpec, SparklineComponent> {
  data: SparklineData;
  options: SparklineOptions;
  addEventListener<K extends keyof SparklineElementEventMap>(type: K, listener: (this: SparklineElement, event: SparklineElementEventMap[K]) => void, options?: boolean | AddEventListenerOptions): void;
  addEventListener<K extends keyof HTMLElementEventMap>(type: K, listener: (this: SparklineElement, event: HTMLElementEventMap[K]) => void, options?: boolean | AddEventListenerOptions): void;
  addEventListener(type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | AddEventListenerOptions): void;
  removeEventListener<K extends keyof SparklineElementEventMap>(type: K, listener: (this: SparklineElement, event: SparklineElementEventMap[K]) => void, options?: boolean | EventListenerOptions): void;
  removeEventListener<K extends keyof HTMLElementEventMap>(type: K, listener: (this: SparklineElement, event: HTMLElementEventMap[K]) => void, options?: boolean | EventListenerOptions): void;
  removeEventListener(type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | EventListenerOptions): void;
}

declare global {
  interface HTMLElementTagNameMap { "m-sparkline": SparklineElement }
}

export const sparklineElement = defineElement<SparklineComponent>(spec);

export function defineSparkline(options: DefineOptions = {}): string {
  return sparklineElement.define(options);
}
