// src/components/image-list/image-list.ts

/**
 * The image list: a labelled, responsive gallery. Items are a native unordered
 * list, each holding a figure with an `<img>` and an optional caption; an item
 * with a link target wraps its image in a native `<a>`. Layout is CSS Grid, so
 * the gallery reflows at narrow widths without script. Images use the
 * platform's own loading and decoding.
 */

import { createBase, pipe, withElement, withLifecycle } from "material/core/compose";
import { IMAGE_LIST_DEFAULTS } from "./constants";
import {
  createSettings,
  getElementConfig,
  normalizeData,
  resolveOptions,
  type ImageListSettings,
  type NormalizedImageListItem,
} from "./config";
import type {
  ImageListComponent,
  ImageListConfig,
  ImageListData,
  ImageListOptions,
} from "./types";

export type { ImageListComponent };

interface ImageListHost {
  element: HTMLElement;
}

interface ImageListCore {
  settings: ImageListSettings;
  render: () => void;
  update: (next: { data?: ImageListData; options?: ImageListOptions }) => void;
  setData: (data: ImageListData) => void;
  setOptions: (options: ImageListOptions) => void;
  getData: () => ImageListData;
  getOptions: () => ImageListOptions;
  destroy: () => void;
}

const createNode = <K extends keyof HTMLElementTagNameMap>(
  document: Document,
  tag: K,
  className: string,
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  node.className = className;
  return node;
};

const withImageListCore =
  (settings: ImageListSettings) =>
  (component: ImageListHost): ImageListHost & { imageList: ImageListCore } => {
    const root = component.element;
    const doc = root.ownerDocument;
    let current = settings;
    let destroyed = false;

    const title = createNode(doc, "h3", "mtrl-image-list__title");
    const summary = createNode(doc, "p", "mtrl-image-list__summary");
    const empty = createNode(doc, "p", "mtrl-image-list__empty");
    const list = createNode(doc, "ul", "mtrl-image-list__grid");
    root.append(title, summary, empty, list);

    const renderItem = (entry: NormalizedImageListItem): HTMLLIElement => {
      const item = createNode(doc, "li", "mtrl-image-list__item");
      item.setAttribute("data-item", entry.id);
      const figure = createNode(doc, "figure", "mtrl-image-list__figure");
      const image = createNode(doc, "img", "mtrl-image-list__image");
      image.src = entry.src;
      image.alt = entry.alt;
      if (entry.href) {
        // The alt text names the link; normalizeData drops a link that has none.
        const link = createNode(doc, "a", "mtrl-image-list__link");
        link.href = entry.href;
        link.append(image);
        figure.append(link);
      } else {
        figure.append(image);
      }
      if (entry.caption) {
        const caption = createNode(doc, "figcaption", "mtrl-image-list__caption");
        caption.textContent = entry.caption;
        figure.append(caption);
      }
      item.append(figure);
      return item;
    };

    // A linked item that survives an update keeps the keyboard focus. The
    // active element is read from the root's own tree: inside a shadow root
    // the document's activeElement is the host, not the focused link.
    const focusedItem = (): string | null => {
      const scope = root.getRootNode() as Document | ShadowRoot;
      const active = scope.activeElement as HTMLElement | null;
      if (!active || active.tagName !== "A" || !list.contains(active)) return null;
      return active.closest("[data-item]")?.getAttribute("data-item") ?? null;
    };

    const render = (): void => {
      if (destroyed) return;
      const options = current.options;
      title.hidden = !options.title;
      title.textContent = options.title ?? "";
      summary.hidden = !options.summary;
      summary.textContent = options.summary ?? "";

      const items = current.data.items;
      empty.hidden = items.length > 0;
      empty.textContent = items.length === 0 ? IMAGE_LIST_DEFAULTS.EMPTY_TEXT : "";
      list.hidden = items.length === 0;
      list.setAttribute("aria-label", options.ariaLabel);

      const focusId = focusedItem();
      list.replaceChildren(...items.map(renderItem));
      if (focusId) {
        const next = Array.from(list.children)
          .find((node) => node.getAttribute("data-item") === focusId)
          ?.querySelector<HTMLAnchorElement>("a");
        next?.focus({ preventScroll: true });
      }
    };

    render();

    const api: ImageListCore = {
      get settings() {
        return current;
      },
      render,
      update(next) {
        current = {
          ...current,
          data: next.data !== undefined ? normalizeData(next.data) : current.data,
          options: next.options !== undefined ? resolveOptions(next.options, current.options) : current.options,
        };
        render();
      },
      setData(data) {
        current = { ...current, data: normalizeData(data) };
        render();
      },
      setOptions(options) {
        current = { ...current, options: resolveOptions(options, current.options) };
        render();
      },
      getData: () => current.data,
      getOptions: () => current.options,
      destroy() {
        if (destroyed) return;
        destroyed = true;
        root.replaceChildren();
      },
    };

    return { ...component, imageList: api };
  };

const withAPI =
  (component: unknown) =>
  (_host: Record<string, unknown>): ImageListComponent => {
    const imageList = (component as { imageList: ImageListCore }).imageList;
    const element = (component as { element: HTMLElement }).element;
    // Fluent methods answer with the public API, so calls chain.
    const self = (): ImageListComponent => api;
    const api: ImageListComponent = {
      element,
      update: (next) => {
        imageList.update(next);
        return self();
      },
      setData: (data) => {
        imageList.setData(data);
        return self();
      },
      setOptions: (options) => {
        imageList.setOptions(options);
        return self();
      },
      getData: imageList.getData,
      getOptions: imageList.getOptions,
      destroy: () => {
        imageList.destroy();
      },
    };
    return api;
  };

export const createImageList = (config: ImageListConfig = {}): ImageListComponent => {
  const settings = createSettings(config);
  const built = pipe(
    createBase,
    withElement(getElementConfig(settings)),
    withLifecycle(),
    withImageListCore(settings),
  )(settings as never) as ImageListHost & { imageList: ImageListCore };
  return withAPI(built)(built as unknown as Record<string, unknown>);
};

export default createImageList;
