// src/components/long-list/long-list.ts

/**
 * The long list: a virtualized list for very large collections, built on
 * vlist. Rows are keyed by the caller's ids; optional section names become
 * native heading rows between runs of rows. Only the rendered window is in
 * the DOM, and the list owns a keyed focus model so the focused row stays
 * focused across updates, reorders and row recycling while scrolling.
 */

import { createBase, pipe, withElement, withLifecycle } from "material/core/compose";
import { createVList } from "vlist";
import { LONG_LIST_CLASS_PREFIX, LONG_LIST_DEFAULTS } from "./constants";
import {
  buildEntries,
  createSettings,
  entryHeight,
  getElementConfig,
  normalizeData,
  resolveOptions,
  type LongListEntry,
  type LongListSettings,
  type NormalizedLongListItem,
} from "./config";
import type {
  LongListComponent,
  LongListConfig,
  LongListData,
  LongListOptions,
} from "./types";

export type { LongListComponent };

interface LongListHost {
  element: HTMLElement;
}

interface RowInfo {
  row: NormalizedLongListItem;
  rowIndex: number;
  entryIndex: number;
}

interface LongListCore {
  update: (next: { data?: LongListData; options?: LongListOptions }) => void;
  setData: (data: LongListData) => void;
  setOptions: (options: LongListOptions) => void;
  getData: () => LongListData;
  getOptions: () => LongListOptions;
  destroy: () => void;
}

const withLongListCore =
  (settings: LongListSettings) =>
  (component: LongListHost): LongListHost & { longList: LongListCore } => {
    const root = component.element;
    const doc = root.ownerDocument;
    const prefix = LONG_LIST_CLASS_PREFIX;
    let current = settings;
    let destroyed = false;

    let entries: LongListEntry[] = [];
    let rowToEntryIndex: number[] = [];
    let normalized: NormalizedLongListItem[] = [];
    let entryById = new Map<string, LongListEntry>();
    let rowById = new Map<string, RowInfo>();

    let activeId: string | null = null;
    let pendingFocusId: string | null = null;
    let focusWithin = false;
    let frame: number | null = null;

    const title = doc.createElement("h3");
    title.className = "mtrl-long-list__title";
    const summary = doc.createElement("p");
    summary.className = "mtrl-long-list__summary";
    const empty = doc.createElement("p");
    empty.className = "mtrl-long-list__empty";
    root.append(title, summary, empty);

    const applyData = (data: { items: NormalizedLongListItem[] }): void => {
      normalized = data.items;
      const built = buildEntries(normalized);
      entries = built.entries;
      rowToEntryIndex = built.rowToEntryIndex;
      entryById = new Map(entries.map((entry) => [entry.id, entry]));
      rowById = new Map();
      normalized.forEach((row, rowIndex) => {
        rowById.set(row.id, { row, rowIndex, entryIndex: rowToEntryIndex[rowIndex] });
      });
    };
    applyData(current.data);

    const renderEntry = (entry: LongListEntry): HTMLElement => {
      if (entry.kind === "heading") {
        const level = current.options.headingLevel;
        const heading = doc.createElement(`h${level}`);
        heading.className = "mtrl-long-list__heading";
        heading.textContent = entry.heading;
        return heading;
      }
      const row = doc.createElement("div");
      row.className = "mtrl-long-list__row";
      const headline = doc.createElement("span");
      headline.className = "mtrl-long-list__headline";
      headline.textContent = entry.headline;
      row.append(headline);
      if (entry.supportingText) {
        const supporting = doc.createElement("span");
        supporting.className = "mtrl-long-list__supporting";
        supporting.textContent = entry.supportingText;
        row.append(supporting);
      }
      return row;
    };

    const list = createVList({
      container: root,
      classPrefix: prefix,
      item: {
        height: (index: number) => entryHeight(entries[index]),
        template: (entry: LongListEntry) => renderEntry(entry),
      },
      items: entries,
      overscan: LONG_LIST_DEFAULTS.OVERSCAN,
      ariaLabel: current.options.ariaLabel,
    });
    const listRoot = list.element;
    const content = listRoot.querySelector<HTMLElement>(`.${prefix}-content`);
    const viewport = listRoot.querySelector<HTMLElement>(`.${prefix}-viewport`);

    const activeElement = (): HTMLElement | null => {
      const scope = root.getRootNode() as Document | ShadowRoot;
      return (scope.activeElement as HTMLElement | null) ?? null;
    };

    const wrapperById = (id: string): HTMLElement | null => {
      for (const wrapper of Array.from(listRoot.querySelectorAll<HTMLElement>(`.${prefix}-item`))) {
        if (wrapper.getAttribute("data-id") === id) return wrapper;
      }
      return null;
    };

    const isRowWrapper = (node: HTMLElement | null): node is HTMLElement => {
      if (!node || !node.classList.contains(`${prefix}-item`)) return false;
      return entryById.get(node.getAttribute("data-id") ?? "")?.kind === "row";
    };

    // A row in the overscan band is mounted but outside the visible viewport.
    const isWithinViewport = (wrapper: HTMLElement): boolean => {
      if (!viewport) return true;
      const port = viewport.getBoundingClientRect();
      const box = wrapper.getBoundingClientRect();
      if (port.height <= 0 || box.height <= 0) return true;
      return box.top >= port.top - 1 && box.bottom <= port.bottom + 1;
    };

    const mountedRows = (): Array<{ id: string; rowIndex: number }> =>
      Array.from(listRoot.querySelectorAll<HTMLElement>(`.${prefix}-item`))
        .flatMap((wrapper) => {
          const id = wrapper.getAttribute("data-id") ?? "";
          const entry = entryById.get(id);
          return entry?.kind === "row" ? [{ id, rowIndex: entry.rowIndex }] : [];
        })
        .sort((a, b) => a.rowIndex - b.rowIndex);

    /**
     * Puts the full-list semantics on the recycled wrappers: rows are list
     * items at their position in the whole collection; heading wrappers are
     * presentational so their native heading stays its own landmark-free
     * heading role without counting as a row.
     */
    const syncWrappers = (): void => {
      if (destroyed) return;
      const total = normalized.length;
      for (const wrapper of Array.from(listRoot.querySelectorAll<HTMLElement>(`.${prefix}-item`))) {
        const id = wrapper.getAttribute("data-id") ?? "";
        const entry = entryById.get(id);
        if (!entry) continue;
        if (entry.kind === "heading") {
          wrapper.setAttribute("role", "presentation");
          wrapper.removeAttribute("aria-posinset");
          wrapper.removeAttribute("aria-setsize");
          wrapper.removeAttribute("tabindex");
        } else {
          wrapper.setAttribute("role", "listitem");
          wrapper.setAttribute("aria-posinset", String(entry.rowIndex + 1));
          wrapper.setAttribute("aria-setsize", String(total));
          wrapper.setAttribute("tabindex", "-1");
        }
      }
    };

    const focusRowElement = (wrapper: HTMLElement): void => {
      const id = wrapper.getAttribute("data-id");
      if (!id) return;
      activeId = id;
      pendingFocusId = null;
      if (!wrapper.hasAttribute("tabindex")) wrapper.setAttribute("tabindex", "-1");
      if (content) content.tabIndex = -1;
      wrapper.focus({ preventScroll: true });
    };

    const focusContent = (): void => {
      if (!content || listRoot.hidden) return;
      content.tabIndex = 0;
      content.focus({ preventScroll: true });
    };

    const restoreFocusAfterRender = (): void => {
      if (destroyed) return;
      syncWrappers();
      if (!focusWithin || !content) return;
      const active = activeElement();
      if (pendingFocusId) {
        const entry = entryById.get(pendingFocusId);
        const wrapper = wrapperById(pendingFocusId);
        if (entry?.kind === "row" && wrapper) {
          focusRowElement(wrapper);
          return;
        }
      }
      if (!activeId) return;
      const entry = entryById.get(activeId);
      if (!entry || entry.kind !== "row") return;
      const wrapper = wrapperById(activeId);
      if (wrapper) {
        if (active === wrapper) return;
        const onViewport = active === viewport;
        const onRow = active?.classList?.contains(`${prefix}-item`) ?? false;
        const detached = !active || active === doc.body || !active.isConnected;
        if (!onViewport && (active === content || detached || onRow)) focusRowElement(wrapper);
        return;
      }
      if (active === content) return;
      const onRow = active?.classList?.contains(`${prefix}-item`) ?? false;
      const detached = !active || active === doc.body || !active.isConnected;
      if ((detached || onRow) && !listRoot.hidden) focusContent();
    };

    const scheduleRestore = (frames = 3): void => {
      if (destroyed) return;
      if (frame !== null) cancelAnimationFrame(frame);
      const run = (left: number): void => {
        frame = null;
        if (destroyed) return;
        restoreFocusAfterRender();
        if (left > 1 && pendingFocusId) frame = requestAnimationFrame(() => run(left - 1));
      };
      frame = requestAnimationFrame(() => run(frames));
    };

    const applyChrome = (): void => {
      const options = current.options;
      title.hidden = !options.title;
      title.textContent = options.title ?? "";
      summary.hidden = !options.summary;
      summary.textContent = options.summary ?? "";
      const isEmpty = normalized.length === 0;
      empty.hidden = !isEmpty;
      empty.textContent = isEmpty ? LONG_LIST_DEFAULTS.EMPTY_TEXT : "";
      listRoot.hidden = isEmpty;
      listRoot.style.height = `${options.height}px`;
      root.classList.toggle("mtrl-long-list--empty", isEmpty);
      if (content) {
        content.setAttribute("aria-label", options.ariaLabel);
        if (!content.hasAttribute("tabindex")) content.setAttribute("tabindex", "0");
      }
    };

    const navigate = (id: string, align: "start" | "center" | "end"): void => {
      const info = rowById.get(id);
      if (!info) return;
      activeId = id;
      const mounted = wrapperById(id);
      if (mounted && isWithinViewport(mounted)) {
        focusRowElement(mounted);
        return;
      }
      // Either the row is not mounted yet, or it sits in the overscan band
      // outside the visible viewport: scroll it into view, then focus it.
      pendingFocusId = id;
      list.scrollToIndex(info.entryIndex, align);
      restoreFocusAfterRender();
      scheduleRestore();
    };

    const onKeyDown = (event: KeyboardEvent): void => {
      if (destroyed || event.defaultPrevented) return;
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement | null;
      if (!target) return;
      const isContent = target === content;
      const onRow = isRowWrapper(target);
      const isRoot = target === root || target === listRoot;
      if (!isContent && !onRow && !isRoot) return;
      const key = event.key;
      if (!["ArrowDown", "ArrowUp", "Home", "End", "PageDown", "PageUp"].includes(key)) return;
      const max = normalized.length - 1;
      if (max < 0) return;
      event.preventDefault();

      const rendered = mountedRows();
      const firstMounted = rendered[0]?.rowIndex ?? 0;
      const lastMounted = rendered[rendered.length - 1]?.rowIndex ?? max;
      const currentIndex = activeId !== null ? rowById.get(activeId)?.rowIndex : undefined;
      const viewportHeight = viewport?.clientHeight || current.options.height;
      const page = Math.max(1, Math.floor(viewportHeight / 56));
      let targetIndex: number;
      let align: "start" | "end";
      switch (key) {
        case "ArrowDown":
          targetIndex = currentIndex !== undefined ? Math.min(max, currentIndex + 1) : firstMounted;
          align = "end";
          break;
        case "ArrowUp":
          targetIndex = currentIndex !== undefined ? Math.max(0, currentIndex - 1) : lastMounted;
          align = "start";
          break;
        case "Home":
          targetIndex = 0;
          align = "start";
          break;
        case "End":
          targetIndex = max;
          align = "end";
          break;
        case "PageDown":
          targetIndex = currentIndex !== undefined
            ? Math.min(max, currentIndex + page)
            : Math.min(max, firstMounted + page);
          align = "end";
          break;
        default:
          targetIndex = currentIndex !== undefined
            ? Math.max(0, currentIndex - page)
            : Math.max(0, lastMounted - page);
          align = "start";
          break;
      }
      const row = normalized[targetIndex];
      if (row) navigate(row.id, align);
    };

    const onFocusIn = (event: FocusEvent): void => {
      if (destroyed) return;
      const target = event.target as HTMLElement | null;
      if (!target || !root.contains(target)) return;
      focusWithin = true;
      if (target.classList.contains(`${prefix}-item`)) {
        const id = target.getAttribute("data-id");
        if (id && entryById.get(id)?.kind === "row") {
          activeId = id;
          pendingFocusId = null;
          if (content) content.tabIndex = -1;
        }
      } else if (target === content && content) {
        content.tabIndex = 0;
      }
    };

    const onClick = (event: MouseEvent): void => {
      if (destroyed) return;
      const target = event.target as HTMLElement | null;
      if (!target) return;
      const wrapper = target.closest<HTMLElement>(`.${prefix}-item`);
      if (!wrapper || !isRowWrapper(wrapper)) return;
      focusWithin = true;
      focusRowElement(wrapper);
    };

    const onDocumentFocusIn = (event: FocusEvent): void => {
      if (event.composedPath?.().includes(root)) return;
      focusWithin = false;
      if (content) content.tabIndex = 0;
    };

    const onDocumentPointerDown = (event: Event): void => {
      if (event.composedPath?.().includes(root)) return;
      focusWithin = false;
      if (content) content.tabIndex = 0;
    };

    const offRange = list.on("range:change", () => {
      restoreFocusAfterRender();
    });
    root.addEventListener("keydown", onKeyDown);
    root.addEventListener("focusin", onFocusIn);
    root.addEventListener("click", onClick);
    doc.addEventListener("focusin", onDocumentFocusIn);
    doc.addEventListener("pointerdown", onDocumentPointerDown);

    applyChrome();
    syncWrappers();
    scheduleRestore();

    const update = (next: { data?: LongListData; options?: LongListOptions }): void => {
      if (destroyed) return;
      if (next.data === undefined && next.options === undefined) return;
      const active = activeElement();
      let focusedId: string | null = null;
      if (focusWithin) {
        if (isRowWrapper(active)) {
          const id = active.getAttribute("data-id");
          if (id && entryById.get(id)?.kind === "row") focusedId = id;
        }
        if (!focusedId && activeId && rowById.has(activeId)) focusedId = activeId;
      }
      const previousRowIndex = focusedId ? rowById.get(focusedId)?.rowIndex ?? -1 : -1;
      const previousHeadingLevel = current.options.headingLevel;
      const previousHeight = current.options.height;
      const nextData = next.data !== undefined ? normalizeData(next.data) : current.data;
      const nextOptions = next.options !== undefined ? resolveOptions(next.options, current.options) : current.options;
      const scrollTop = viewport?.scrollTop ?? 0;
      current = { ...current, data: nextData, options: nextOptions };

      let targetId: string | null = focusedId;
      if (next.data !== undefined) {
        applyData(nextData);
        if (targetId !== null) {
          if (!rowById.has(targetId)) {
            if (normalized.length > 0) {
              const fallback = normalized[Math.min(Math.max(previousRowIndex, 0), normalized.length - 1)];
              targetId = fallback.id;
            } else {
              targetId = null;
            }
          }
        } else if (activeId !== null) {
          targetId = rowById.has(activeId) ? activeId : null;
        }
        activeId = targetId;
        pendingFocusId = focusWithin ? targetId : null;
        list.setItems(entries);
        if (viewport && viewport.scrollTop !== scrollTop) viewport.scrollTop = scrollTop;
      } else if (nextOptions.headingLevel !== previousHeadingLevel) {
        activeId = focusedId ?? activeId;
        pendingFocusId = focusWithin ? activeId : null;
        // Fresh entry objects make vlist re-run the template for new heading levels.
        applyData(current.data);
        list.setItems(entries);
        if (viewport && viewport.scrollTop !== scrollTop) viewport.scrollTop = scrollTop;
      }

      applyChrome();
      syncWrappers();
      if (focusWithin && pendingFocusId) {
        const wrapper = wrapperById(pendingFocusId);
        if (!wrapper && rowById.has(pendingFocusId)) {
          const info = rowById.get(pendingFocusId) as RowInfo;
          list.scrollToIndex(info.entryIndex, "center");
        }
      }
      restoreFocusAfterRender();
      if (focusWithin && pendingFocusId) scheduleRestore();
      if (nextOptions.height !== previousHeight) scheduleRestore();
      if (normalized.length === 0 && focusWithin) {
        focusWithin = false;
        activeId = null;
        pendingFocusId = null;
      }
    };

    const core: LongListCore = {
      update,
      setData(data) {
        update({ data });
      },
      setOptions(options) {
        update({ options });
      },
      getData: () => ({ items: normalized.map((row) => ({ ...row })) }),
      getOptions: () => current.options,
      destroy() {
        if (destroyed) return;
        destroyed = true;
        if (frame !== null) cancelAnimationFrame(frame);
        frame = null;
        root.removeEventListener("keydown", onKeyDown);
        root.removeEventListener("focusin", onFocusIn);
        root.removeEventListener("click", onClick);
        doc.removeEventListener("focusin", onDocumentFocusIn);
        doc.removeEventListener("pointerdown", onDocumentPointerDown);
        offRange();
        list.destroy();
        root.replaceChildren();
      },
    };

    return { ...component, longList: core };
  };

const withAPI =
  (component: unknown) =>
  (_host: Record<string, unknown>): LongListComponent => {
    const core = (component as { longList: LongListCore }).longList;
    const element = (component as { element: HTMLElement }).element;
    // Fluent methods answer with the public API, so calls chain.
    const self = (): LongListComponent => api;
    const api: LongListComponent = {
      element,
      update: (next) => {
        core.update(next);
        return self();
      },
      setData: (data) => {
        core.setData(data);
        return self();
      },
      setOptions: (options) => {
        core.setOptions(options);
        return self();
      },
      getData: core.getData,
      getOptions: core.getOptions,
      destroy: () => {
        core.destroy();
      },
    };
    return api;
  };

export const createLongList = (config: LongListConfig = {}): LongListComponent => {
  const settings = createSettings(config);
  const built = pipe(
    createBase,
    withElement(getElementConfig(settings)),
    withLifecycle(),
    withLongListCore(settings),
  )(settings as never) as LongListHost & { longList: LongListCore };
  return withAPI(built)(built as unknown as Record<string, unknown>);
};

export default createLongList;
