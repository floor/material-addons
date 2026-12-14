import { defineElement, type DefineOptions, type ElementInstance, type ElementSpec } from "material/elements";
import { createLongList } from "../components/long-list";
import type {
  LongListComponent,
  LongListConfig,
  LongListData,
  LongListOptions,
} from "../components/long-list/types";

const spec = {
  name: "long-list",
  ssr: false,
  create: (config: Record<string, unknown>) => createLongList(config as LongListConfig),
  styles: ["long-list"],
  hostStyles: ":host{display:block}",
  config: (host: HTMLElement) => {
    const options: LongListOptions = {};
    const title = host.getAttribute("title");
    if (title) options.title = title;
    const summary = host.getAttribute("summary");
    if (summary) options.summary = summary;
    const ariaLabel = host.getAttribute("aria-label");
    if (ariaLabel) options.ariaLabel = ariaLabel;
    const headingLevel = host.getAttribute("heading-level");
    if (headingLevel) options.headingLevel = Number(headingLevel);
    const height = host.getAttribute("height");
    if (height) options.height = Number(height);
    return { data: { items: [] }, options };
  },
  attributes: {
    title: {
      type: "string",
      update: (c: LongListComponent, value: unknown) => c.setOptions({ title: value === null ? "" : String(value) }),
    },
    summary: {
      type: "string",
      update: (c: LongListComponent, value: unknown) => c.setOptions({ summary: value === null ? "" : String(value) }),
    },
    "aria-label": {
      type: "string",
      update: (c: LongListComponent, value: unknown) =>
        c.setOptions({ ariaLabel: value === null ? "Long list" : String(value) }),
    },
    "heading-level": {
      type: "number",
      update: (c: LongListComponent, value: unknown) =>
        c.setOptions({ headingLevel: typeof value === "number" ? value : 3 }),
    },
    height: {
      type: "number",
      update: (c: LongListComponent, value: unknown) =>
        c.setOptions({ height: typeof value === "number" ? value : 360 }),
    },
  },
  properties: {
    data: {
      get: (c: LongListComponent) => c.getData(),
      set: (c: LongListComponent, value: unknown) => c.setData(value as LongListData),
      config: "data",
    },
    options: {
      get: (c: LongListComponent) => c.getOptions(),
      set: (c: LongListComponent, value: unknown) => c.setOptions(value as LongListOptions),
      config: "options",
    },
  },
  methods: ["update", "setData", "setOptions", "getData", "getOptions"] as const,
  events: {},
} satisfies ElementSpec<LongListComponent>;

export type LongListSpec = typeof spec;
export type LongListElementEventMap = Record<never, never>;
export const longListElementEventNames = [] as const;

export interface LongListElement extends ElementInstance<LongListSpec, LongListComponent> {
  data: LongListData;
  options: LongListOptions;
}

declare global {
  interface HTMLElementTagNameMap { "m-long-list": LongListElement }
}

export const longListElement = defineElement<LongListComponent>(spec);

export function defineLongList(options: DefineOptions = {}): string {
  return longListElement.define(options);
}
