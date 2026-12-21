import type { SearchComponent } from "material/components/search";
import {
  carousel as vlistCarousel,
  carouselKeylines,
  search as vlistSearch,
  sortable as vlistSortable,
  transition as vlistTransition,
  type CarouselMethods,
  type CarouselPluginConfig,
  type PluginContext,
  type SearchMethods,
  type SearchPluginConfig,
  type SortableMethods,
  type SortablePluginConfig,
  type TransitionPluginConfig,
  type VList,
  type VListPlugin,
} from "vlist";
import { prefixOf, type VirtualListItem } from "./rows";

type CommitHook = NonNullable<NonNullable<VListPlugin["hooks"]>["onCommit"]>;
type SearchEvent = { query: string; matches: number; total: number };

/** Material spatial spring duration used for sortable row shifts (fast spatial, 425 ms). */
export const VIRTUAL_LIST_SPATIAL_DURATION = 425;
/** Material sort handle selector understood by materialSortable(). */
export const VIRTUAL_LIST_SORT_HANDLE = ".mtrl-virtual-list__sort-handle";
/** Material sortable drag ghost class. */
export const VIRTUAL_LIST_SORT_GHOST = "mtrl-virtual-list__sort-ghost";

export interface VirtualListActionDetail<T extends VirtualListItem = VirtualListItem> {
  item: T;
  index: number;
  id: string | number;
  button: HTMLButtonElement;
  originalEvent: MouseEvent;
}

export interface MaterialActionsConfig<T extends VirtualListItem = VirtualListItem> {
  /** Called when a row's real action button is activated. */
  onAction?: (detail: VirtualListActionDetail<T>) => void;
  /** Optional pressed state for the row's real action button. */
  pressed?: (item: T) => boolean;
}

const FOCUSABLE = 'a[href],button,input,select,textarea,[tabindex]:not([tabindex="-1"])';
const actionClass = (prefix: string) => `.${prefix}-list__action`;

const controlsIn = (row: HTMLElement): HTMLElement[] =>
  Array.from(row.querySelectorAll<HTMLElement>(FOCUSABLE));

/**
 * Action/control mode for Material virtual lists. Adds a real core-style row
 * action button over each item, leaves real controls in slots independent,
 * delegates action activation once on the content, and parks focus on the
 * viewport when a focused control leaves the mounted window. Restores focus
 * by stable item ID and control order only while focus is still parked in the
 * same document or shadow root.
 */
export function materialActions<T extends VirtualListItem = VirtualListItem>(
  config: MaterialActionsConfig<T> = {},
): VListPlugin<T> {
  let commit: CommitHook | null = null;
  let prefix = "mtrl";
  let actionSel = ".mtrl-list__action";
  return {
    name: "material-actions",
    priority: 2,
    conflicts: ["selection", "a11y"],
    setup(ctx: PluginContext<T>) {
      prefix = prefixOf(ctx.config);
      actionSel = actionClass(prefix);
      const { root, viewport, content } = ctx.dom;
      const doc = root.ownerDocument;
      const rowInfo = new WeakMap<HTMLElement, { item: T; index: number }>();
      let focused: { id: string; ordinal: number; control: HTMLElement } | null = null;
      let parked = false;
      let parkedRoot: Document | ShadowRoot | null = null;
      let parkedId = "";
      let parkedOrdinal = -1;

      const ownerRoot = (): Document | ShadowRoot => root.getRootNode() as Document | ShadowRoot;
      const activeIn = (node: Document | ShadowRoot): HTMLElement | null =>
        node.activeElement as HTMLElement | null;
      const isShadow = (node: Document | ShadowRoot): node is ShadowRoot => "host" in node;

      const findControl = (id: string, ordinal: number): HTMLElement | null => {
        const rows = content.querySelectorAll<HTMLElement>(`.${ctx.config.classPrefix}-item`);
        for (let i = 0; i < rows.length; i++) {
          const row = rows[i]!;
          if (row.parentElement !== content || row.getAttribute("data-id") !== id) continue;
          if (row.closest(`.${ctx.config.classPrefix}-item--placeholder`)) continue;
          const control = controlsIn(row)[ordinal];
          if (control && !(control as HTMLButtonElement).disabled) return control;
        }
        return null;
      };

      const onFocusIn = (event: Event) => {
        const target = event.target as HTMLElement | null;
        if (!target || target === viewport) return;
        if (root.contains(target)) {
          const row = target.closest<HTMLElement>(`.${ctx.config.classPrefix}-item`);
          if (!row || row.parentElement !== content) return;
          const ordinal = controlsIn(row).indexOf(target);
          if (ordinal < 0) return;
          focused = { id: row.getAttribute("data-id") ?? "", ordinal, control: target };
          parked = false;
          parkedRoot = null;
          parkedId = "";
          parkedOrdinal = -1;
          return;
        }
        if (target !== doc.body) {
          // Events inside a shadow root also reach the document retargeted to
          // its host; that is still focus inside this list.
          const currentOwner = ownerRoot();
          if (isShadow(currentOwner) && target === currentOwner.host && activeIn(currentOwner)) return;
          focused = null;
          parked = false;
          parkedRoot = null;
        }
      };

      const ensureAction = (row: HTMLElement, item: T, index: number, placeholder: boolean) => {
        const structural = item.kind === "divider" || item.kind === "subheader";
        let action = row.querySelector<HTMLButtonElement>(`:scope > ${actionSel}`);
        if (structural || placeholder) {
          action?.remove();
          row.classList.remove(`${prefix}-list__item--interactive`);
          return;
        }
        rowInfo.set(row, { item, index });
        if (!action) {
          action = doc.createElement("button");
          action.type = "button";
          action.className = `${prefix}-list__action`;
          row.prepend(action);
        }
        row.classList.add(`${prefix}-list__item--interactive`);
        action.disabled = item.disabled === true;
        const headline = row.querySelector<HTMLElement>(`.${prefix}-list__headline`);
        const supporting = row.querySelector<HTMLElement>(`.${prefix}-list__supporting`);
        if (headline?.id && headline.textContent) {
          action.setAttribute("aria-labelledby", headline.id);
          action.removeAttribute("aria-label");
        } else {
          action.removeAttribute("aria-labelledby");
          const label = String(item.headline ?? item.text ?? item.title ?? item.name ?? item.id ?? "");
          action.setAttribute("aria-label", label || "Activate item");
        }
        if (supporting?.id) action.setAttribute("aria-describedby", supporting.id);
        else action.removeAttribute("aria-describedby");
        if (config.pressed) action.setAttribute("aria-pressed", String(config.pressed(item)));
        else action.removeAttribute("aria-pressed");
      };

      commit = (state) => {
        const groupLayout = ctx.hooks.get("getGroupLayout")?.() as { dataToLayoutIndex(index: number): number } | undefined;
        const carousel = Boolean(ctx.hooks.get("getCarouselState"));
        for (let position = 0; position < state.visibleCount; position++) {
          const dataIndex = state.visibleIndices[position];
          if (dataIndex === undefined) continue;
          const row = ctx.dom.renderedElement(groupLayout?.dataToLayoutIndex(dataIndex) ?? dataIndex);
          const item = ctx.items.at(dataIndex);
          if (!row || !item) continue;
          const placeholder = row.classList.contains(`${prefix}-list__item--placeholder`)
            || row.classList.contains(`${ctx.config.classPrefix}-item--placeholder`);
          const index = carousel ? Number(row.dataset.index ?? dataIndex) : dataIndex;
          ensureAction(row, item, index, placeholder);
        }
        const rootNow = ownerRoot();
        const active = activeIn(rootNow);
        if (parked) {
          if (active !== viewport || parkedRoot !== rootNow) {
            parked = false;
            parkedRoot = null;
            return;
          }
          const restored = findControl(parkedId, parkedOrdinal);
          if (!restored) return;
          parked = false;
          parkedRoot = null;
          parkedId = "";
          parkedOrdinal = -1;
          restored.focus({ preventScroll: true });
          return;
        }
        if (!focused) return;
        const { id, ordinal, control } = focused;
        const replacement = findControl(id, ordinal);
        if (replacement === control && control.isConnected) return;
        focused = null;
        queueMicrotask(() => {
          if (ctx.getState().destroyed) return;
          const rootAfter = ownerRoot();
          const now = activeIn(rootAfter);
          if (replacement?.isConnected) {
            if (now !== viewport && (!now || !content.contains(now))) {
              replacement.focus({ preventScroll: true });
            }
            return;
          }
          if (now && content.contains(now)) return;
          if (control.isConnected) return;
          if (findControl(id, ordinal) && now && content.contains(now)) return;
          parked = true;
          parkedRoot = rootAfter;
          parkedId = id;
          parkedOrdinal = ordinal;
          viewport.focus({ preventScroll: true });
        });
      };

      const onClick = (event: MouseEvent) => {
        const target = event.target as Element | null;
        const button = target?.closest<HTMLButtonElement>(actionSel);
        if (!button || button.disabled) return;
        const row = button.parentElement;
        if (!row || row.parentElement !== content) return;
        if (button !== row.querySelector(`:scope > ${actionSel}`)) return;
        const info = rowInfo.get(row);
        if (!info) return;
        config.onAction?.({
          item: info.item,
          index: info.index,
          id: info.item.id,
          button,
          originalEvent: event,
        });
      };

      const owner = ownerRoot();
      owner.addEventListener("focusin", onFocusIn);
      const documentRoot = doc;
      if (owner !== documentRoot) doc.addEventListener("focusin", onFocusIn);
      content.addEventListener("click", onClick);
      ctx.hooks.onDestroy(() => {
        owner.removeEventListener("focusin", onFocusIn);
        if (owner !== documentRoot) doc.removeEventListener("focusin", onFocusIn);
        content.removeEventListener("click", onClick);
        commit = null;
      });
    },
    hooks: {
      onCommit(state) {
        commit?.(state);
      },
    },
  };
}

/**
 * A 24 dp drag handle icon with a 48 dp pointer target for materialSortable().
 * It is decorative: the listbox row owns keyboard focus and announces reorder
 * instructions, so the handle adds no second tab stop or nested control.
 */
export function createVirtualListSortHandle(label = "Reorder item", prefix = "mtrl"): HTMLSpanElement {
  const handle = document.createElement("span");
  handle.className = `${prefix}-virtual-list__sort-handle`;
  handle.setAttribute("aria-hidden", "true");
  if (label) handle.title = label;
  handle.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">'
    + '<path fill="currentColor" d="M9 5h2v2H9zM13 5h2v2h-2zM9 9h2v2H9zM13 9h2v2h-2zM9 13h2v2H9zM13 13h2v2h-2zM9 17h2v2H9zM13 17h2v2h-2z"/></svg>';
  return handle;
}

export interface MaterialSortableConfig extends SortablePluginConfig {}

/** Material sortable(): scoped Material handle and ghost, spatial spring timing. */
export function materialSortable<T extends VirtualListItem = VirtualListItem>(
  config: MaterialSortableConfig = {},
): VListPlugin<T, SortableMethods> {
  let handle = config.handle;
  let ghostClass = config.ghostClass;
  let inner: VListPlugin<T, SortableMethods> | null = null;
  return {
    name: "sortable",
    priority: 30,
    conflicts: ["grid", "masonry", "table", "tree", "carousel"],
    setup(ctx) {
      const prefix = prefixOf(ctx.config);
      handle ??= `.${prefix}-virtual-list__sort-handle`;
      ghostClass ??= `${prefix}-virtual-list__sort-ghost`;
      const ghostContainer = config.ghostContainer ?? ctx.dom.root;
      inner = vlistSortable<T>({
        ...config,
        handle,
        ghostClass,
        ghostContainer,
        shiftDuration: config.shiftDuration ?? VIRTUAL_LIST_SPATIAL_DURATION,
      });
      inner.setup?.(ctx);
      const off = ctx.emitter.on("sort:start", () => {
        const source = ctx.dom.content.querySelector<HTMLElement>(`.${ctx.config.classPrefix}-item--drag-source`);
        const ghostName = (ghostClass ?? "").trim().split(/\s+/)[0];
        const ghost = ghostContainer.querySelector<HTMLElement>(`.${ghostName}`);
        if (!source || !ghost) return;
        const horizontal = ctx.config.axis.primary === "x";
        const inlineSize = parseFloat(horizontal ? source.style.width : source.style.height);
        if (Number.isFinite(inlineSize) && inlineSize > 0) {
          const rect = source.getBoundingClientRect();
          const zoom = (horizontal ? rect.width : rect.height) / inlineSize;
          if (Number.isFinite(zoom) && zoom > 0 && Math.abs(zoom - 1) > 0.001) {
            ghost.style.zoom = String(1 / zoom);
          }
        }
        for (const name of (source.getAttribute("class") ?? "").split(/\s+/)) {
          if (name.startsWith(`${prefix}-list__item`)) ghost.classList.add(name);
        }
        ghost.classList.add(`${prefix}-virtual-list__sort-ghost`);
        ghost.removeAttribute("aria-label");
        ghost.removeAttribute("aria-labelledby");
        ghost.removeAttribute("aria-describedby");
        ghost.removeAttribute("aria-roledescription");
        for (const node of ghost.querySelectorAll<HTMLElement>("[id],[aria-labelledby],[aria-describedby],[aria-label]")) {
          node.removeAttribute("id");
          node.removeAttribute("aria-labelledby");
          node.removeAttribute("aria-describedby");
          node.removeAttribute("aria-label");
        }
      });
      ctx.hooks.onDestroy(off);
    },
    hooks: {
      onAfterScroll(position, direction) { inner?.hooks?.onAfterScroll?.(position, direction); },
      onIdle() { inner?.hooks?.onIdle?.(); },
      onCommit(state) { inner?.hooks?.onCommit?.(state); },
    },
    destroy() { inner?.destroy?.(); },
  };
}

export interface MaterialCarouselConfig extends CarouselPluginConfig {}

/** Material carousel(): core preset names, gaps and snap defaults with vlist keylines. */
export function materialCarousel<T extends VirtualListItem = VirtualListItem>(
  config: MaterialCarouselConfig = {},
): VListPlugin<T, CarouselMethods> {
  const variant = config.variant ?? "multi";
  const name = typeof variant === "string" ? variant : "custom";
  const merged: CarouselPluginConfig = {
    ...config,
    variant,
    gap: config.gap ?? (name === "full" ? 16 : 8),
    snap: config.snap ?? name !== "uncontained",
    features: config.features ?? [carouselKeylines()],
  };
  let inner: VListPlugin<T, CarouselMethods> | null = null;
  return {
    name: "carousel",
    priority: 10,
    conflicts: ["groups", "grid", "table", "masonry", "tree", "autosize", "page"],
    setup(ctx) {
      const prefix = prefixOf(ctx.config);
      ctx.dom.root.classList.add(`${prefix}-virtual-list--carousel`, `${prefix}-virtual-list--carousel-${name}`);
      ctx.dom.content.removeAttribute("aria-orientation");
      inner = vlistCarousel<T>(merged);
      inner.setup?.(ctx);
    },
    hooks: {
      onCommit(state) { inner?.hooks?.onCommit?.(state); },
      onResize(width, height) { inner?.hooks?.onResize?.(width, height); },
      onAfterScroll(position, direction) { inner?.hooks?.onAfterScroll?.(position, direction); },
      onIdle() { inner?.hooks?.onIdle?.(); },
    },
    destroy() { inner?.destroy?.(); },
  };
}

/** Material transition timings for insert (enter) and remove (exit). */
export function materialTransition<T extends VirtualListItem = VirtualListItem>(
  config: TransitionPluginConfig = {},
): VListPlugin<T> {
  const reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced) return vlistTransition<T>({ ...config, insert: false, remove: false });
  const base = {
    duration: config.duration ?? 200,
    easing: config.easing ?? "cubic-bezier(0.2, 0, 0, 1)",
  };
  return vlistTransition<T>({
    ...config,
    insert: config.insert === undefined
      ? { ...base, easing: "cubic-bezier(0, 0, 0.2, 1)" }
      : config.insert,
    remove: config.remove === undefined
      ? { ...base, easing: "cubic-bezier(0.3, 0, 0, 1)" }
      : config.remove,
  });
}

/** Material search(): no plugin bar, core Search bar outside the list, highlight in row text. */
export function materialSearch<T extends VirtualListItem = VirtualListItem>(
  config: SearchPluginConfig<T> & { prefix?: string } = {},
): VListPlugin<T, SearchMethods> {
  const { prefix = "mtrl", ...rest } = config;
  return vlistSearch<T>({
    position: "none",
    highlight: { within: `.${prefix}-list__text` },
    ...rest,
  });
}

export interface VirtualListSearchText {
  results?: (count: number) => string;
  noResults?: string;
}

export interface VirtualListSearchBindingOptions {
  /** Live region to announce counts in; false omits announcements. */
  status?: HTMLElement | false;
  text?: VirtualListSearchText;
}

export interface VirtualListSearchBinding {
  destroy(): void;
}

/**
 * Bind a core Material Search component to a virtual list with Material
 * search(): applies setQuery on input and clear, preserves the input caret and
 * IME composition, and announces result counts and no results once.
 */
export function bindVirtualListSearch<T extends VirtualListItem>(
  list: VList<T> & SearchMethods,
  search: SearchComponent,
  options: VirtualListSearchBindingOptions & { prefix?: string } = {},
): VirtualListSearchBinding {
  if (typeof list.setQuery !== "function") {
    throw new Error("bindVirtualListSearch requires a list with the search plugin");
  }
  const doc = search.element.ownerDocument;
  const createdStatus = options.status === undefined;
  const status = options.status === false
    ? null
    : options.status ?? doc.createElement("div");
  const prefix = options.prefix || "mtrl";
  if (status && createdStatus) {
    status.className = `${prefix}-virtual-list__search-status`;
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    status.setAttribute("aria-atomic", "true");
    if (search.element.parentElement) search.element.after(status);
    else list.element.append(status);
  }
  const resultsText = options.text?.results ?? ((count: number) => `${count} result${count === 1 ? "" : "s"}`);
  const noResultsText = options.text?.noResults ?? "No results";
  const input = search.element.querySelector<HTMLInputElement>("input");
  let composing = false;
  let applied = "";
  let announced = "";

  const apply = (value: string) => {
    if (value === applied) return;
    applied = value;
    list.setQuery(value);
  };
  const announce = (event: SearchEvent) => {
    if (!status) return;
    if (!event.query) {
      status.textContent = "";
      announced = "";
      return;
    }
    const message = event.matches === 0 ? noResultsText : resultsText(event.matches);
    if (message === announced) return;
    announced = message;
    status.textContent = message;
  };
  const onInput = (event: { value: string }) => {
    if (composing) return;
    apply(event.value);
  };
  const onClear = () => {
    if (!composing) apply("");
  };
  const onCompositionStart = () => { composing = true; };
  const onCompositionEnd = () => {
    composing = false;
    if (input) apply(input.value);
  };
  search.on("input", onInput).on("clear", onClear);
  const offChange = list.on("search:change", announce);
  input?.addEventListener("compositionstart", onCompositionStart);
  input?.addEventListener("compositionend", onCompositionEnd);
  if (search.getValue()) apply(search.getValue());

  return {
    destroy() {
      search.off("input", onInput).off("clear", onClear);
      offChange();
      input?.removeEventListener("compositionstart", onCompositionStart);
      input?.removeEventListener("compositionend", onCompositionEnd);
      if (status) {
        status.textContent = "";
        if (createdStatus) status.remove();
      }
    },
  };
}
