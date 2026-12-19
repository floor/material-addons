// src/components/accordion/accordion.ts

import { DRAWER_CLASSES as drawer } from "material/components/drawer/constants";
import { withRipple } from "material/core/compose";
import { activeElementOf, setHTML } from "material/core/dom";
import { EXPAND_MORE_ICON, getIcon } from "material/core/icons";

export type AccordionLayout = "sections" | "table";
export type AccordionVariant = "plain" | "surface" | "surface-container";
export type AccordionDividers = "full" | "inset" | "none";
export type AccordionChevronPosition = "start" | "end";
export type AccordionChevron =
  | AccordionChevronPosition
  | { position?: AccordionChevronPosition; icon?: Node | string };
export type AccordionExpandable =
  | "all"
  | "none"
  | ((row: AccordionRowConfig) => boolean);
export type AccordionContent = Node | string;

export interface AccordionRowConfig {
  /** Unique identifier used to open, close or update the row. */
  id: string;
  /** Visible label and accessible name of the row. */
  title?: string;
  /** Optional secondary text shown below the title. */
  supportingText?: string;
  /** Optional decorative leading icon rendered at 24px. */
  leadingIcon?: Node;
  /** Optional trailing text, such as a count. */
  badge?: string;
  /** Whether the row exposes a disclosure control. Defaults to rows with content. */
  expandable?: boolean;
  /** Starts expanded. Defaults to false. In single-expand mode the first eligible row wins. */
  expanded?: boolean;
  /** Disables the row. Defaults to false. */
  disabled?: boolean;
  /** Panel content inserted at creation when renderContent is omitted. */
  content?: AccordionContent;
  /** Creates panel content on first expansion and takes precedence over content. */
  renderContent?: () => AccordionContent;
  /** Gives the label its own action button beside the separate disclosure button. */
  onAction?: () => void;
}

export interface AccordionToggleDetail {
  id: string;
  expanded: boolean;
}

export interface AccordionSortDetail {
  key: string;
  direction: "ascending" | "descending" | "none";
}

export interface AccordionEventMap {
  open: AccordionToggleDetail;
  close: AccordionToggleDetail;
  toggle: AccordionToggleDetail;
  sort: AccordionSortDetail;
}

export type AccordionItemConfig = AccordionRowConfig;

export interface AccordionConfig {
  /** Layout: 'sections' (one-column table) or 'table'. Defaults to 'sections'. */
  layout?: AccordionLayout;
  /** Rows in display and keyboard order. */
  rows?: readonly AccordionRowConfig[];
  /** Which rows expand: all, none, or a predicate. Defaults to rows with content or children. */
  expandable?: AccordionExpandable;
  /** Allows more than one open row. Defaults to false. */
  multiple?: boolean;
  /** Material density step from 0 to -3. Defaults to 0. */
  density?: 0 | -1 | -2 | -3;
  /** Surface treatment. Defaults to 'surface'. */
  variant?: AccordionVariant;
  /** Divider treatment. Defaults to 'full'. */
  dividers?: AccordionDividers;
  /** Chevron position ('start' or 'end') and optional custom icon. Defaults to 'end' with expand_more. */
  chevron?: AccordionChevron;
  /** Enables or disables the motion transitions. Defaults to true. */
  motion?: boolean;
  onOpen?: (detail: AccordionToggleDetail) => void;
  onClose?: (detail: AccordionToggleDetail) => void;
  onToggle?: (detail: AccordionToggleDetail) => void;
  onSort?: (detail: AccordionSortDetail) => void;
}

export interface AccordionComponent {
  element: HTMLDivElement;
  open(id: string): AccordionComponent;
  close(id: string): AccordionComponent;
  toggle(id: string): AccordionComponent;
  openAll(): AccordionComponent;
  closeAll(): AccordionComponent;
  isOpen(id: string): boolean;
  getExpanded(): string[];
  setExpanded(id: string, expanded: boolean): AccordionComponent;
  updateRow(id: string, patch: Partial<AccordionRowConfig>): AccordionComponent;
  setRows(rows: readonly AccordionRowConfig[]): AccordionComponent;
  on<K extends keyof AccordionEventMap>(
    event: K,
    handler: (detail: AccordionEventMap[K]) => void,
  ): AccordionComponent;
  off<K extends keyof AccordionEventMap>(
    event: K,
    handler: (detail: AccordionEventMap[K]) => void,
  ): AccordionComponent;
  destroy(): void;
}

interface RowData {
  I: string;
  T: string;
  S?: string;
  B?: string;
  L?: Node;
  X: boolean;
  E?: boolean;
  D?: boolean;
  C?: AccordionContent;
  R?: () => AccordionContent;
  A?: () => void;
  P: AccordionRowConfig;
}

interface Section {
  r: RowData;
  e: HTMLDivElement;
  h: HTMLElement;
  t: HTMLButtonElement | null;
  n: HTMLElement | null;
  p: HTMLDivElement | null;
  c: HTMLDivElement | null;
  d: boolean;
  o: boolean;
}

const cls = (name: string) => `mtrl-${name}`;
const groupExpanded = cls(`${drawer.GROUP}--expanded`);
let instance = 0;

function normalizeRows(
  rows: readonly AccordionRowConfig[],
  expandableOption: AccordionExpandable | "auto",
  ids = new Set<string>(),
): RowData[] {
  if (!Array.isArray(rows)) throw new TypeError();
  return rows.map((row) => {
    const id = typeof row?.id === "string" ? row.id.trim() : "";
    if (!id || ids.has(id)) throw new TypeError();
    ids.add(id);
    if (!String(row.title ?? "").trim()) throw new TypeError();
    const content = row.content !== undefined || row.renderContent !== undefined;
    const expandable = row.expandable ?? (
      expandableOption === "all" ? true
        : expandableOption === "none" ? false
          : typeof expandableOption === "function" ? Boolean(expandableOption(row))
            : content
    );
    return {
      I: id, T: String(row.title), S: row.supportingText, B: row.badge, L: row.leadingIcon,
      X: Boolean(expandable), E: row.expanded, D: row.disabled, C: row.content,
      R: row.renderContent, A: row.onAction, K: row.children, P: row,
    };
  });
}

function createElement(tag: string, className: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  return node;
}

export function createAccordion(config: AccordionConfig = {}): AccordionComponent {
  const layout = config.layout ?? "sections";
  const multiple = config.multiple ?? false;
  const density = config.density ?? 0;
  const variant = config.variant ?? "surface";
  const dividers = config.dividers ?? "full";
  const motion = config.motion ?? true;
  const expandableOption = config.expandable ?? "auto";
  const chevron = config.chevron ?? "end";
  const chevronPosition = typeof chevron === "string" ? chevron : chevron.position ?? "end";
  const chevronIcon = typeof chevron === "string" ? undefined : chevron.icon;

  let rows = normalizeRows(config.rows ?? [], expandableOption);
  let destroyed = false;
  const element = document.createElement("div");
  element.className = `mtrl-accordion mtrl-accordion--${layout} mtrl-accordion--${variant} mtrl-accordion--dividers-${dividers} mtrl-accordion--chevron-${chevronPosition}${motion ? "" : " mtrl-accordion--no-motion"}`;
  element.style.setProperty("--mtrl-density", String(density));

  const namespace = `mtrl-accordion-${++instance}`;
  let sequence = 0;
  let sections: Section[] = [];
  let cleanups: Array<() => void> = [];
  let events = new AbortController();
  const openIds = new Set<string>();
  for (const row of rows) {
    if (!row.E || row.D || !row.X) continue;
    if (!multiple && openIds.size) continue;
    openIds.add(row.I);
  }
  const listeners: Record<string, Set<(detail: unknown) => void>> = {};
  const emit = (name: string, detail: unknown): void => {
    if (destroyed) return;
    const callback = config[`on${name[0]!.toUpperCase()}${name.slice(1)}` as keyof AccordionConfig];
    if (typeof callback === "function") (callback as (value: unknown) => void)(detail);
    listeners[name]?.forEach((handler) => handler(detail));
  };

  const cleanup = (): void => {
    cleanups.splice(0).forEach((fn) => fn());
    events.abort();
  };

  const esc = (value: string): string => value.replace(/</g, "&lt;");

  const control = (className: string, disabled: boolean, markup = ""): HTMLButtonElement => {
    const button = document.createElement("button");
    button.className = className;
    button.type = "button";
    button.disabled = disabled;
    if (disabled) button.tabIndex = -1;
    if (markup) setHTML(button, markup);
    if (!disabled) {
      const holder = { element: button };
      withRipple({ ripple: true })(holder as never);
      cleanups.push(() => (holder as { resources?: { destroy: () => void } }).resources?.destroy());
    }
    return button;
  };

  const appendValue = (host: HTMLElement, value: AccordionContent | undefined): void => {
    if (value === undefined || value === null) return;
    if (typeof value === "string") host.textContent += value;
    else host.append(value as Node);
  };

  const iconHTML = (node: Node | string): string =>
    typeof node === "string" ? node : "outerHTML" in node ? String((node as Element).outerHTML) : "";
  const chevronMarkup = `<span class="mtrl-accordion__chevron ${cls(drawer.ITEM_CHEVRON)}" aria-hidden="true">${chevronIcon === undefined ? getIcon("expand-more", EXPAND_MORE_ICON) : iconHTML(chevronIcon)}</span>`;

  const buildSection = (row: RowData): Section => {
    const uid = `${namespace}-${++sequence}`;
    const isDisabled = Boolean(row.D);
    const item = createElement("div", `mtrl-accordion__item ${cls(drawer.GROUP)}`) as HTMLDivElement;
    item.dataset.id = row.I;
    if (isDisabled) item.classList.add("mtrl-accordion__item--disabled");

    const description = row.S
      ? `<span class="mtrl-accordion__description" id="${uid}-description" aria-hidden="true">${esc(row.S)}</span>`
      : "";
    const badge = row.B
      ? `<span class="mtrl-accordion__badge" id="${uid}-badge" aria-hidden="true">${esc(row.B)}</span>`
      : "";
    const text = `<span class="mtrl-accordion__text ${cls(drawer.ITEM_LABEL)}"><span class="mtrl-accordion__title" id="${uid}-title">${esc(row.T)}</span>${description}</span>`;
    const icon = row.L
      ? `<span class="mtrl-accordion__icon ${cls(drawer.ITEM_ICON)}" aria-hidden="true">${iconHTML(row.L)}</span>`
      : "";
    const indicator = `<span class="mtrl-accordion__indicator ${cls(drawer.ACTIVE_INDICATOR)}" aria-hidden="true"></span>`;
    const described = [description && `${uid}-description`, badge && `${uid}-badge`].filter(Boolean).join(" ");
    const body = (start = false, end = false): string =>
      `${indicator}${start ? chevronMarkup : ""}${icon}${text}${badge}${end ? chevronMarkup : ""}`;

    let panel: HTMLDivElement | null = null;
    let content: HTMLDivElement | null = null;
    if (row.X) {
      panel = createElement("div", `mtrl-accordion__panel ${cls(drawer.GROUP_ITEMS)}`) as HTMLDivElement;
      panel.id = `${uid}-panel`;
      panel.inert = true;
      panel.setAttribute("role", "region");
      panel.setAttribute("aria-labelledby", `${uid}-title`);
      const inner = createElement("div", `mtrl-accordion__panel-inner ${cls(drawer.GROUP_ITEMS_INNER)}`);
      content = createElement("div", "mtrl-accordion__content mtrl-accordion__line") as HTMLDivElement;
      inner.append(content);
      panel.append(inner);
    }

    let header: HTMLElement;
    let toggle: HTMLButtonElement | null = null;
    let navTarget: HTMLElement | null = null;

    const labelHeader = (button: HTMLButtonElement): HTMLButtonElement => {
      button.setAttribute("aria-labelledby", `${uid}-title`);
      if (described) button.setAttribute("aria-describedby", described);
      return button;
    };

    if (row.A) {
      const line = createElement("div", "mtrl-accordion__row mtrl-accordion__line");
      header = labelHeader(control(
        `mtrl-accordion__header ${cls(drawer.ITEM)}${row.X ? ` ${cls(drawer.ITEM_EXPANDABLE)}` : ""}`,
        isDisabled,
        body(),
      ));
      if (row.X) {
        toggle = control(
          `mtrl-accordion__toggle ${cls(drawer.ITEM_TOGGLE)}`,
          isDisabled,
          chevronMarkup,
        );
        toggle.setAttribute("aria-label", `Toggle ${row.T}`);
        toggle.setAttribute("aria-expanded", "false");
        toggle.setAttribute("aria-controls", panel!.id);
        if (chevronPosition === "start") line.append(toggle);
      }
      line.append(header);
      if (toggle && chevronPosition === "end") line.append(toggle);
      item.append(line);
      navTarget = toggle ?? header;
    } else {
      const heading = createElement("h3", "mtrl-accordion__heading mtrl-accordion__line");
      if (row.X) {
        header = labelHeader(control(
          `mtrl-accordion__header ${cls(drawer.ITEM)} ${cls(drawer.ITEM_EXPANDABLE)}`,
          isDisabled,
          body(chevronPosition === "start", chevronPosition === "end"),
        ));
        header.setAttribute("aria-expanded", "false");
        header.setAttribute("aria-controls", panel!.id);
        toggle = header as HTMLButtonElement;
        navTarget = toggle;
      } else {
        header = createElement("span", "mtrl-accordion__header mtrl-accordion__header--static");
        setHTML(header, `${icon}${text}${badge}`);
      }
      heading.append(header);
      item.append(heading);
    }
    if (panel) item.append(panel);

    const section: Section = {
      r: row, e: item, h: header, t: toggle, n: navTarget, p: panel, c: content,
      d: !row.R, o: false,
    };
    if (panel && content && !row.R) {
      if (row.C !== undefined) appendValue(content, row.C);
    }
    return section;
  };

  const paint = (section: Section, open: boolean): void => {
    if (!section.p) return;
    if (!open && section.p.contains(activeElementOf(section.p))) {
      (section.t ?? section.h)?.focus({ preventScroll: true });
    }
    if (open && !section.d && section.r.R && section.c) {
      section.d = true;
      appendValue(section.c, section.r.R());
    }
    section.o = open;
    section.p.inert = !open;
    section.e.classList.toggle("mtrl-accordion__item--expanded", open);
    section.e.classList.toggle(groupExpanded, open);
    section.t?.setAttribute("aria-expanded", String(open));
  };

  const expanded = (): string[] => sections.filter((section) => section.o).map((section) => section.r.I);

  const change = (section: Section, open: boolean, via: "api" | "toggle" | "silent"): boolean => {
    if (destroyed || section.r.D || !section.r.X || section.o === open) return false;
    if (open && !multiple) {
      for (const other of sections) {
        if (other === section || !other.o) continue;
        paint(other, false);
        openIds.delete(other.r.I);
        if (via !== "silent") emit("close", { id: other.r.I, expanded: false });
      }
    }
    paint(section, open);
    if (open) openIds.add(section.r.I);
    else openIds.delete(section.r.I);
    if (via !== "silent") {
      const detail = { id: section.r.I, expanded: open };
      emit(open ? "open" : "close", detail);
      if (via === "toggle") emit("toggle", detail);
    }
    return true;
  };

  const navigate = (section: Section, key: string): boolean => {
    const enabled = sections.filter((entry) => !entry.r.D && entry.n);
    const at = enabled.indexOf(section);
    const step = ({ ArrowDown: 1, ArrowUp: -1, Home: -999, End: 999 } as Record<string, number>)[key];
    if (at < 0 || step === undefined) return false;
    const next = step === -999 ? 0 : step === 999 ? enabled.length - 1 : (at + step + enabled.length) % enabled.length;
    enabled[next]!.n!.focus();
    return true;
  };

  const bind = (section: Section, signal: AbortSignal): void => {
    if (section.r.A) {
      section.h.addEventListener("click", () => {
        if (!destroyed && !section.r.D) section.r.A?.();
      }, { signal });
    }
    if (!section.r.X) return;
    section.t?.addEventListener("click", () => change(section, !section.o, "toggle"), { signal });
    for (const target of [section.h, section.t]) {
      target?.addEventListener("keydown", (event) => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
        if (navigate(section, event.key)) event.preventDefault();
      }, { signal });
    }
  };

  const render = (): void => {
    cleanup();
    events = new AbortController();
    element.replaceChildren();
    sections = rows.map(buildSection);
    for (const section of sections) {
      element.append(section.e);
      if (openIds.has(section.r.I) && section.r.X && !section.r.D) paint(section, true);
      bind(section, events.signal);
    }
    openIds.clear();
    for (const section of sections) if (section.o) openIds.add(section.r.I);
  };

  render();

  const find = (id: string): Section | undefined => sections.find((section) => section.r.I === id);
  const set = (id: string, open: boolean, via: "api" | "silent" = "api"): AccordionComponent => {
    const section = find(id);
    if (section) change(section, open, via);
    return api;
  };
  const api: AccordionComponent = {
    element,
    open: (id) => set(id, true),
    close: (id) => set(id, false),
    toggle(id) {
      const section = find(id);
      if (section) change(section, !section.o, "toggle");
      return api;
    },
    openAll() {
      const targets = sections.filter((section) => !section.r.D && section.r.X);
      if (!targets.length) return api;
      if (!multiple) return set(targets[0]!.r.I, true);
      targets.forEach((section) => change(section, true, "api"));
      return api;
    },
    closeAll() {
      sections.forEach((section) => {
        if (section.o) change(section, false, "api");
      });
      return api;
    },
    isOpen: (id) => find(id)?.o ?? false,
    getExpanded: expanded,
    setExpanded: (id, open) => set(id, open, "silent"),
    updateRow(id, patch) {
      const at = rows.findIndex((row) => row.I === id);
      if (destroyed || at < 0) return api;
      rows = normalizeRows(rows.map((row, index) => index === at ? { ...row.P, ...patch, id } : row.P), expandableOption);
      if (patch.expanded !== undefined) {
        openIds.delete(id);
        if (patch.expanded) openIds.add(id);
      }
      render();
      return api;
    },
    setRows(next) {
      if (destroyed) return api;
      rows = normalizeRows(next, expandableOption);
      for (const id of [...openIds]) if (!rows.some((row) => row.I === id)) openIds.delete(id);
      rows.forEach((row) => {
        if (row.E && row.X && !row.D && (multiple || !openIds.size)) openIds.add(row.I);
      });
      render();
      return api;
    },
    on(event, handler) {
      (listeners[event] ??= new Set()).add(handler as never);
      return api;
    },
    off(event, handler) {
      listeners[event]?.delete(handler as never);
      return api;
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      for (const set of Object.values(listeners)) set.clear();
      cleanup();
      element.remove();
      sections = [];
      openIds.clear();
    },
  };
  return api;
}

export default createAccordion;
