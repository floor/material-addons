// src/components/image-list/types.ts

import type { BaseConfig } from "material/core/compose";

/** One image in the gallery. */
export interface ImageListItem {
  /** Stable id for the item; an item without one is dropped. */
  id: string;
  /** Image source, handed to the native `<img>` unchanged. */
  src: string;
  /**
   * The image's alternative text. An empty string marks a decorative image;
   * a linked image needs non-empty text, because the text names its link.
   */
  alt: string;
  /** Visible caption under the image. */
  caption?: string;
  /** Link target; when set, the image is a native link. */
  href?: string;
}

export interface ImageListData {
  items: ImageListItem[];
}

export interface ImageListOptions {
  /** Visible title, set in title-small. */
  title?: string;
  /** Concise visible summary of the gallery. */
  summary?: string;
  /** Accessible name for the image list. @default "Image list" */
  ariaLabel?: string;
}

export interface ImageListConfig extends BaseConfig {
  data?: ImageListData;
  options?: ImageListOptions;
  /** Extra classes on the root. A string or a list of class names. */
  class?: string | string[];
  /** Alias of `class`. */
  className?: string | string[];
}

export interface ImageListComponent {
  element: HTMLElement;
  /**
   * Replaces the items and patches supplied options. Emits no interaction
   * events, and keeps focus on a linked item that survives the update.
   */
  update: (next: { data?: ImageListData; options?: ImageListOptions }) => ImageListComponent;
  setData: (data: ImageListData) => ImageListComponent;
  setOptions: (options: ImageListOptions) => ImageListComponent;
  getData: () => ImageListData;
  getOptions: () => ImageListOptions;
  destroy: () => void;
}
