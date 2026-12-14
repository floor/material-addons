import { defineElement, type DefineOptions, type ElementInstance, type ElementSpec } from "material/elements";
import { createImageList } from "../components/image-list";
import type {
  ImageListComponent,
  ImageListConfig,
  ImageListData,
  ImageListOptions,
} from "../components/image-list/types";

const spec = {
  name: "image-list",
  ssr: false,
  create: (config: Record<string, unknown>) => createImageList(config as ImageListConfig),
  styles: ["image-list"],
  hostStyles: ":host{display:block}",
  config: (host: HTMLElement) => {
    const options: ImageListOptions = {};
    const title = host.getAttribute("title");
    if (title) options.title = title;
    const summary = host.getAttribute("summary");
    if (summary) options.summary = summary;
    const ariaLabel = host.getAttribute("aria-label");
    if (ariaLabel) options.ariaLabel = ariaLabel;
    return { data: { items: [] }, options };
  },
  attributes: {
    title: {
      type: "string",
      update: (c: ImageListComponent, value: unknown) => c.setOptions({ title: value === null ? "" : String(value) }),
    },
    summary: {
      type: "string",
      update: (c: ImageListComponent, value: unknown) => c.setOptions({ summary: value === null ? "" : String(value) }),
    },
    "aria-label": {
      type: "string",
      update: (c: ImageListComponent, value: unknown) =>
        c.setOptions({ ariaLabel: value === null ? "Image list" : String(value) }),
    },
  },
  properties: {
    data: {
      get: (c: ImageListComponent) => c.getData(),
      set: (c: ImageListComponent, value: unknown) => c.setData(value as ImageListData),
      config: "data",
    },
    options: {
      get: (c: ImageListComponent) => c.getOptions(),
      set: (c: ImageListComponent, value: unknown) => c.setOptions(value as ImageListOptions),
      config: "options",
    },
  },
  methods: ["update", "setData", "setOptions", "getData", "getOptions"] as const,
  events: {},
} satisfies ElementSpec<ImageListComponent>;

export type ImageListSpec = typeof spec;
export type ImageListElementEventMap = Record<never, never>;
export const imageListElementEventNames = [] as const;

export interface ImageListElement extends ElementInstance<ImageListSpec, ImageListComponent> {
  data: ImageListData;
  options: ImageListOptions;
}

declare global {
  interface HTMLElementTagNameMap { "m-image-list": ImageListElement }
}

export const imageListElement = defineElement<ImageListComponent>(spec);

export function defineImageList(options: DefineOptions = {}): string {
  return imageListElement.define(options);
}
