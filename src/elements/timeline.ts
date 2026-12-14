import { defineElement, type DefineOptions, type ElementInstance, type ElementSpec } from "material/elements";
import { createTimeline } from "../components/timeline";
import type { TimelineComponent, TimelineConfig, TimelineData, TimelineOptions, TimelineOrder } from "../components/timeline/types";

const spec = {
  name: "timeline",
  ssr: false,
  create: (config: Record<string, unknown>) => createTimeline(config as TimelineConfig),
  styles: ["timeline"],
  hostStyles: ":host{display:block}",
  config: (host: HTMLElement) => {
    const options: TimelineOptions = {};
    const title = host.getAttribute("title");
    if (title) options.title = title;
    const summary = host.getAttribute("summary");
    if (summary) options.summary = summary;
    const locale = host.getAttribute("locale");
    if (locale) options.locale = locale;
    const order = host.getAttribute("order");
    if (order === "ascending" || order === "descending") options.order = order;
    const ariaLabel = host.getAttribute("aria-label");
    if (ariaLabel) options.ariaLabel = ariaLabel;
    return { options };
  },
  attributes: {
    title: {
      type: "string",
      update: (c: TimelineComponent, value: unknown) => c.setOptions({ title: value === null ? "" : String(value) }),
    },
    summary: {
      type: "string",
      update: (c: TimelineComponent, value: unknown) => c.setOptions({ summary: value === null ? "" : String(value) }),
    },
    locale: {
      type: "string",
      update: (c: TimelineComponent, value: unknown) =>
        c.setOptions({ locale: value === null ? "" : String(value) }),
    },
    order: {
      type: "string",
      update: (c: TimelineComponent, value: unknown) =>
        c.setOptions({ order: (value === "descending" ? "descending" : "ascending") as TimelineOrder }),
    },
    "aria-label": {
      type: "string",
      update: (c: TimelineComponent, value: unknown) =>
        c.setOptions({ ariaLabel: value === null ? "Timeline" : String(value) }),
    },
  },
  properties: {
    data: {
      get: (c: TimelineComponent) => c.getData(),
      set: (c: TimelineComponent, value: unknown) => c.setData(value as TimelineData),
      config: "data",
    },
    options: {
      get: (c: TimelineComponent) => c.getOptions(),
      set: (c: TimelineComponent, value: unknown) => c.setOptions(value as TimelineOptions),
      config: "options",
    },
  },
  methods: ["update", "setData", "setOptions", "getData", "getOptions"] as const,
  events: {},
} satisfies ElementSpec<TimelineComponent>;

export type TimelineSpec = typeof spec;
export type TimelineElementEventMap = Record<never, never>;
export const timelineElementEventNames = [] as const;

export interface TimelineElement extends ElementInstance<TimelineSpec, TimelineComponent> {
  data: TimelineData;
  options: TimelineOptions;
}

declare global {
  interface HTMLElementTagNameMap { "m-timeline": TimelineElement }
}

export const timelineElement = defineElement<TimelineComponent>(spec);

export function defineTimeline(options: DefineOptions = {}): string {
  return timelineElement.define(options);
}
