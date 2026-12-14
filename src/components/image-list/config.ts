// src/components/image-list/config.ts

import type { withElement } from "material/core/compose";
import { IMAGE_LIST_DEFAULTS } from "./constants";
import type {
  ImageListConfig,
  ImageListData,
  ImageListItem,
  ImageListOptions,
} from "./types";

export interface NormalizedImageListItem {
  id: string;
  src: string;
  alt: string;
  caption?: string;
  href?: string;
}

export interface NormalizedImageListData {
  items: NormalizedImageListItem[];
}

export interface ImageListSettings {
  data: NormalizedImageListData;
  options: ResolvedImageListOptions;
  componentName: string;
  className?: string | string[];
}

export interface ResolvedImageListOptions {
  title?: string;
  summary?: string;
  ariaLabel: string;
}

const text = (value: unknown): string | undefined => {
  if (value === undefined || value === null) return undefined;
  const string = String(value);
  return string.trim() === "" ? undefined : string;
};

const normalizeItem = (item: ImageListItem | undefined): NormalizedImageListItem | null => {
  const id = text(item?.id);
  const src = text(item?.src);
  if (!id || !src) return null;
  // An empty alt is authored: it marks a decorative image. Such an image
  // cannot name a link, so a decorative item keeps its image and loses the link.
  const alt = typeof item?.alt === "string" ? item.alt : "";
  return {
    id,
    src,
    alt,
    caption: text(item?.caption),
    href: alt.trim() === "" ? undefined : text(item?.href),
  };
};

/** Valid items in caller order; items without an id or source are dropped. */
export function normalizeData(data: ImageListData | undefined): NormalizedImageListData {
  const items = Array.isArray(data?.items) ? data.items : [];
  return {
    items: items.flatMap((item) => {
      const normalized = normalizeItem(item);
      return normalized ? [normalized] : [];
    }),
  };
}

export function resolveOptions(
  patched: ImageListOptions = {},
  base?: ResolvedImageListOptions,
): ResolvedImageListOptions {
  const previous = base ?? { ariaLabel: IMAGE_LIST_DEFAULTS.ARIA_LABEL };
  return {
    title: patched.title === undefined ? previous.title : text(patched.title),
    summary: patched.summary === undefined ? previous.summary : text(patched.summary),
    ariaLabel: patched.ariaLabel === undefined
      ? previous.ariaLabel
      : text(patched.ariaLabel) ?? IMAGE_LIST_DEFAULTS.ARIA_LABEL,
  };
}

export function createSettings(config: ImageListConfig = {}): ImageListSettings {
  return {
    data: normalizeData(config.data),
    options: resolveOptions(config.options),
    componentName: IMAGE_LIST_DEFAULTS.COMPONENT_NAME,
    className: config.className ?? config.class,
  };
}

export const getElementConfig = (settings: ImageListSettings): Parameters<typeof withElement>[0] => ({
  tag: "div",
  componentName: settings.componentName,
  className: [
    "mtrl-image-list",
    settings.className,
  ].flat().filter((name): name is string => typeof name === "string" && name.length > 0),
});
