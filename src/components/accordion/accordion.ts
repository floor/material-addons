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
export type AccordionContent =
  | Node
  | string
  | { element: Node; destroy?: () => void };

export type AccordionSortDirection = "ascending" | "descending" | "none";

export interface AccordionColumn {
  key: string;
  title: string;
  align?: "start" | "end";
  width?: string | number;
  sortable?: boolean;
  /** Formats a cell value; total cells pass no row. */
  format?: (value: unknown, row?: AccordionRowConfig) => string | number | Node;
}

export interface AccordionRowConfig {
  /** Unique identifier used to open, close or update the row. */
  id: string;
  /** Required in sections, where it is the visible label and joins supporting text and badge in the button name; in table layout the first cell uses the first-column cell value with this as fallback. */
  title?: string;
  /** Optional secondary text shown below the title in the sections layout. */
  supportingText?: string;
  /** Optional decorative leading icon rendered at 24px in the sections layout. */
  leadingIcon?: Node;
  /** Optional trailing text, such as a count, in the sections layout. */
  badge?: string;
  /** Table cells keyed by column or in column order. */
  cells?: Record<string, unknown> | readonly unknown[];
  /** Table sub-rows revealed inside the group panel above any panel content. */
  children?: readonly AccordionRowConfig[];
  /** Whether the row exposes a disclosure control. Defaults to rows with content. */
  expandable?: boolean;
  /** Starts expanded. Defaults to false. In single-expand mode the first eligible row wins. */
  expanded?: boolean;
  /** Disables the row. Defaults to false. */
  disabled?: boolean;
  /** Panel content inserted at creation when renderContent is omitted; in table layout it renders in a spanning row below any sub-rows. */
  content?: AccordionContent;
  /** Creates content on first expansion and takes precedence over content; in table layout it renders in a spanning row below any sub-rows. */
  renderContent?: () => AccordionContent;
  /** Gives the label its own action button beside the separate disclosure button in the sections layout. */
  onAction?: () => void;
}

export interface AccordionToggleDetail {
  id: string;
  expanded: boolean;
}

export interface AccordionSortDetail {
  key: string;
  direction: AccordionSortDirection;
}

export interface AccordionEventMap {
  open: AccordionToggleDetail;
  close: AccordionToggleDetail;
  toggle: AccordionToggleDetail;
  sort: AccordionSortDetail;
}

export type AccordionItemConfig = AccordionRowConfig;

export interface AccordionConfig {
  /** Class prefix; defaults to "mtrl". */
  prefix?: string;
  /** Layout: 'sections' (one-column table) or 'table'. Defaults to 'sections'. */
  layout?: AccordionLayout;
  /** Rows in display and keyboard order. */
  rows?: readonly AccordionRowConfig[];
  /** Table columns; an empty list renders one Section column keyed title. */
  columns?: readonly AccordionColumn[];
  /** Optional table total row values. */
  total?: false | Record<string, unknown>;
  /** Table sorting: false, initial { key, direction }, or 'auto' to sort rows. */
  sort?: false | "auto" | { key: string; direction?: "ascending" | "descending" };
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
  setColumns(columns: readonly AccordionColumn[]): AccordionComponent;
  setTotal(total: false | Record<string, unknown>): AccordionComponent;
  setSort(sort: false | "auto" | { key: string; direction?: "ascending" | "descending" }): AccordionComponent;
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
  M?: Record<string, unknown> | readonly unknown[];
  K?: RowData[];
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

const cls = (prefix: string, name: string) => `${prefix}-${name}`;
let instance = 0;

function normalizeRows(
  rows: readonly AccordionRowConfig[],
  expandableOption: AccordionExpandable | "auto",
  layout: AccordionLayout,
  ids = new Set<string>(),
): RowData[] {
  if (!Array.isArray(rows)) throw new TypeError();
  return rows.map((row) => {
    const id = typeof row?.id === "string" ? row.id.trim() : "";
    if (!id || ids.has(id)) throw new TypeError();
    ids.add(id);
    const title = String(row.title ?? "");
    if (!title.trim() && (layout !== "table" || row.cells === undefined)) throw new TypeError();
    const children = row.children === undefined ? undefined : normalizeRows(row.children, expandableOption, layout, ids);
    const content = Boolean(children?.length) || row.content !== undefined || row.renderContent !== undefined;
    const expandable = row.expandable ?? (
      expandableOption === "all" ? true
        : expandableOption === "none" ? false
          : typeof expandableOption === "function" ? Boolean(expandableOption(row))
            : content
    );
    return {
      I: id, T: title, S: row.supportingText, B: row.badge, L: row.leadingIcon,
      X: Boolean(expandable), E: row.expanded, D: row.disabled, M: row.cells, K: children,
      C: row.content, R: row.renderContent, A: row.onAction, P: row,
    };
  });
}

function createElement(tag: string, className: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  return node;
}

export function createAccordion(config: AccordionConfig = {}): AccordionComponent {
  const prefix = config.prefix || "mtrl";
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
  let columns = [...(config.columns ?? [])];
  let total = config.total ?? false;
  let autoSort = config.sort === "auto";
  let sortState: { key: string; direction: "ascending" | "descending" } | null =
    config.sort && typeof config.sort === "object"
      ? { key: config.sort.key, direction: config.sort.direction ?? "ascending" }
      : null;

  let rows = normalizeRows(config.rows ?? [], expandableOption, layout);
  let destroyed = false;
  const element = document.createElement("div");
  element.className = `${cls(prefix, 'accordion')} ${cls(prefix, 'accordion')}-list ${cls(prefix, 'accordion')}--${layout} ${cls(prefix, 'accordion')}--${variant} ${cls(prefix, 'accordion')}--dividers-${dividers} ${cls(prefix, 'accordion')}--chevron-${chevronPosition}${motion ? "" : ` ${cls(prefix, 'accordion')}--no-motion`}`;
  element.style.setProperty(`--${cls(prefix, 'density')}`, String(density));

  const namespace = `${cls(prefix, 'accordion')}-${++instance}`;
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
    else if ("nodeType" in value) host.append(value as Node);
    else {
      host.append(value.element);
      if (typeof value.destroy === "function") cleanups.push(value.destroy.bind(value));
    }
  };

  const iconHTML = (node: Node | string): string =>
    typeof node === "string" ? node : "outerHTML" in node ? String((node as Element).outerHTML) : "";
  const chevronMarkup = `<span class="${cls(prefix, 'accordion')}__chevron ${cls(prefix, drawer.ITEM_CHEVRON)}" aria-hidden="true">${chevronIcon === undefined ? getIcon("expand-more", EXPAND_MORE_ICON) : iconHTML(chevronIcon)}</span>`;
  const indicatorMarkup = `<span class="${cls(prefix, 'accordion')}__indicator ${cls(prefix, drawer.ACTIVE_INDICATOR)}" aria-hidden="true"></span>`;

  const buildSection = (row: RowData): Section => {
    const uid = `${namespace}-${++sequence}`;
    const isDisabled = Boolean(row.D);
    const item = createElement("div", `${cls(prefix, 'accordion')}__item ${cls(prefix, drawer.GROUP)}`) as HTMLDivElement;
    item.dataset.id = row.I;
    if (isDisabled) item.classList.add(`${cls(prefix, 'accordion')}__item--disabled`);

    const description = row.S
      ? `<span class="${cls(prefix, 'accordion')}__description" id="${uid}-description">${esc(row.S)}</span>`
      : "";
    const badge = row.B
      ? `<span class="${cls(prefix, 'accordion')}__badge" id="${uid}-badge">${esc(row.B)}</span>`
      : "";
    const text = `<span class="${cls(prefix, 'accordion')}__text ${cls(prefix, drawer.ITEM_LABEL)}"><span class="${cls(prefix, 'accordion')}__title" id="${uid}-title">${esc(row.T)}</span>${description}</span>`;
    const icon = row.L
      ? `<span class="${cls(prefix, 'accordion')}__icon ${cls(prefix, drawer.ITEM_ICON)}" aria-hidden="true">${iconHTML(row.L)}</span>`
      : "";
    const body = (start = false, end = false): string =>
      `${indicatorMarkup}${start ? chevronMarkup : ""}${icon}${text}${badge}${end ? chevronMarkup : ""}`;

    let panel: HTMLDivElement | null = null;
    let content: HTMLDivElement | null = null;
    if (row.X) {
      panel = createElement("div", `${cls(prefix, 'accordion')}__panel ${cls(prefix, drawer.GROUP_ITEMS)}`) as HTMLDivElement;
      panel.id = `${uid}-panel`;
      panel.inert = true;
      panel.setAttribute("role", "region");
      panel.setAttribute("aria-labelledby", `${uid}-title`);
      const inner = createElement("div", `${cls(prefix, 'accordion')}__panel-inner ${cls(prefix, drawer.GROUP_ITEMS_INNER)}`);
      content = createElement("div", `${cls(prefix, 'accordion')}__content ${cls(prefix, 'accordion')}__line`) as HTMLDivElement;
      inner.append(content);
      panel.append(inner);
    }

    let header: HTMLElement;
    let toggle: HTMLButtonElement | null = null;
    let navTarget: HTMLElement | null = null;

    if (row.A) {
      const line = createElement("h3", `${cls(prefix, 'accordion')}__row ${cls(prefix, 'accordion')}__heading ${cls(prefix, 'accordion')}__line`);
      header = control(
        `${cls(prefix, 'accordion')}__header ${cls(prefix, drawer.ITEM)}${row.X ? ` ${cls(prefix, drawer.ITEM_EXPANDABLE)}` : ""}`,
        isDisabled,
        body(),
      );
      if (row.X) {
        toggle = control(
          `${cls(prefix, 'accordion')}__toggle ${cls(prefix, drawer.ITEM_TOGGLE)}`,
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
      const heading = createElement("h3", `${cls(prefix, 'accordion')}__heading ${cls(prefix, 'accordion')}__line`);
      if (row.X) {
        header = control(
          `${cls(prefix, 'accordion')}__header ${cls(prefix, drawer.ITEM)} ${cls(prefix, drawer.ITEM_EXPANDABLE)}`,
          isDisabled,
          body(chevronPosition === "start", chevronPosition === "end"),
        );
        header.setAttribute("aria-expanded", "false");
        header.setAttribute("aria-controls", panel!.id);
        toggle = header as HTMLButtonElement;
        navTarget = toggle;
      } else {
        header = createElement("span", `${cls(prefix, 'accordion')}__header ${cls(prefix, 'accordion')}__header--static`);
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
      if (row.C != null) appendValue(content, row.C);
    }
    return section;
  };

  let currentColumns: AccordionColumn[] = [];
  const cellValue = (row: RowData, column: AccordionColumn, index: number): unknown =>
    (Array.isArray(row.M) ? row.M[index] : (row.M as Record<string, unknown> | undefined)?.[column.key])
    ?? (index === 0 ? row.T : undefined);

  const formatCell = (value: unknown, column: AccordionColumn, row?: AccordionRowConfig): string | Node => {
    const out = column.format ? column.format(value, row as AccordionRowConfig) : value;
    return out instanceof Node ? out : String(out ?? "");
  };

  const put = (host: HTMLElement, value: string | Node): void => {
    typeof value === "string" ? (host.textContent = value) : host.append(value);
  };

  const pushCell = (
    host: HTMLElement, column: AccordionColumn, value: unknown,
    row?: AccordionRowConfig, className = `${cls(prefix, 'accordion')}__td`,
  ): void => {
    const cell = createElement("div", className);
    cell.setAttribute("role", "cell");
    if (column.align === "end") cell.classList.add(`${cls(prefix, 'accordion')}__cell--end`);
    put(cell, formatCell(value, column, row));
    host.append(cell);
  };

  const renderTableSubrows = (host: HTMLElement, children: RowData[]): void => {
    for (const child of children) {
      const row = createElement("div", `${cls(prefix, 'accordion')}__subrow ${cls(prefix, 'accordion')}__line`);
      row.setAttribute("role", "row");
      row.dataset.id = child.I;
      currentColumns.forEach((column, index) => pushCell(
        row, column, cellValue(child, column, index), child.P,
        `${cls(prefix, 'accordion')}__td${index === 0 ? ` ${cls(prefix, 'accordion')}__subrow-indent` : ""}`,
      ));
      host.append(row);
    }
  };

  const buildTableSection = (row: RowData): Section => {
    const uid = `${namespace}-${++sequence}`;
    const isDisabled = Boolean(row.D);
    const item = createElement("div", `${cls(prefix, 'accordion')}__item ${cls(prefix, 'accordion')}__group ${cls(prefix, drawer.GROUP)}`) as HTMLDivElement;
    item.dataset.id = row.I;
    item.setAttribute("role", "rowgroup");
    if (isDisabled) item.classList.add(`${cls(prefix, 'accordion')}__item--disabled`);

    let panel: HTMLDivElement | null = null;
    let content: HTMLDivElement | null = null;
    if (row.X) {
      panel = createElement("div", `${cls(prefix, 'accordion')}__panel ${cls(prefix, drawer.GROUP_ITEMS)}`) as HTMLDivElement;
      panel.id = `${uid}-panel`;
      panel.inert = true;
      const inner = createElement("div", `${cls(prefix, 'accordion')}__panel-inner ${cls(prefix, drawer.GROUP_ITEMS_INNER)}`);
      content = createElement("div", `${cls(prefix, 'accordion')}__content ${cls(prefix, 'accordion')}__line`) as HTMLDivElement;
      const hasRows = row.K?.length;
      const hasRich = row.C != null || row.R != null;
      panel.setAttribute("role", hasRows ? "presentation" : "row");
      inner.setAttribute("role", "presentation");
      content.setAttribute("role", hasRows && !hasRich ? "presentation" : "cell");
      if (!hasRows || hasRich) content.setAttribute("aria-colspan", String(currentColumns.length));
      if (hasRows && hasRich) {
        renderTableSubrows(inner, row.K!);
        const detail = createElement("div", "");
        detail.setAttribute("role", "row");
        detail.append(content);
        inner.append(detail);
      } else inner.append(content);
      panel.append(inner);
    }

    const tr = createElement("div", `${cls(prefix, 'accordion')}__tr ${cls(prefix, 'accordion')}__tr--group ${cls(prefix, 'accordion')}__line`);
    tr.setAttribute("role", "row");
    const firstColumn = currentColumns[0]!;
    const firstCell = createElement("div", `${cls(prefix, 'accordion')}__td${row.X ? ` ${cls(prefix, 'accordion')}__td--disclosure` : ""}`);
    firstCell.setAttribute("role", "cell");
    if (firstColumn.align === "end") firstCell.classList.add(`${cls(prefix, 'accordion')}__cell--end`);
    const firstFormatted = formatCell(cellValue(row, firstColumn, 0), firstColumn, row.P);
    let header: HTMLElement;
    let toggle: HTMLButtonElement | null = null;
    let navTarget: HTMLElement | null = null;
    if (row.X) {
      header = control(
        `${cls(prefix, 'accordion')}__header ${cls(prefix, 'accordion')}__cell-button ${cls(prefix, drawer.ITEM)} ${cls(prefix, drawer.ITEM_EXPANDABLE)}`,
        isDisabled,
        `${indicatorMarkup}${chevronPosition === "start" ? chevronMarkup : ""}<span class="${cls(prefix, 'accordion')}__cell-text"></span>${chevronPosition === "end" ? chevronMarkup : ""}`,
      );
      put(header.querySelector(`.${cls(prefix, 'accordion')}__cell-text`)!, firstFormatted);
      header.setAttribute("aria-expanded", "false");
      header.setAttribute("aria-controls", panel!.id);
      toggle = header as HTMLButtonElement;
      navTarget = toggle;
    } else {
      header = createElement("span", `${cls(prefix, 'accordion')}__td-text`);
      put(header, firstFormatted);
    }
    firstCell.append(header);
    tr.append(firstCell);
    for (let index = 1; index < currentColumns.length; index += 1) {
      const column = currentColumns[index]!;
      pushCell(tr, column, cellValue(row, column, index), row.P);
    }
    item.append(tr);
    if (panel) item.append(panel);

    const section: Section = {
      r: row, e: item, h: header, t: toggle, n: navTarget, p: panel, c: content,
      d: !row.R, o: false,
    };
    if (panel && content && !row.R) {
      if (row.C != null) appendValue(content, row.C);
      else if (row.K?.length) {
        content.classList.add(`${cls(prefix, 'accordion')}__content--rows`);
        content.classList.remove(`${cls(prefix, 'accordion')}__line`);
        renderTableSubrows(content, row.K);
      }
    }
    return section;
  };

  const sortRows = (cols: AccordionColumn[]): RowData[] => {
    if (!autoSort || !sortState) return rows;
    const index = cols.findIndex((column) => column.key === sortState!.key);
    if (index < 0) return rows;
    const column = cols[index]!;
    const sign = sortState.direction === "descending" ? -1 : 1;
    const sorted = [...rows].sort((a, b) => {
      const av = cellValue(a, column, index);
      const bv = cellValue(b, column, index);
      const left = String(av ?? "");
      const right = String(bv ?? "");
      const difference = Number(av) - Number(bv);
      return (left.trim() && right.trim() && Number.isFinite(difference)
        ? difference * sign
        : left.localeCompare(right, undefined, { numeric: true }) * sign);
    });
    return sorted;
  };

  const sortBy = (key: string): void => {
    const direction: AccordionSortDirection = sortState?.key === key
      ? (sortState.direction === "ascending" ? "descending" : "none") : "ascending";
    sortState = direction === "none" ? null : { key, direction };
    emit("sort", { key, direction });
    if (autoSort) {
      render();
      element.querySelector<HTMLButtonElement>(`[data-sort="${key}"]`)?.focus({ preventScroll: true });
    } else {
      element.querySelectorAll<HTMLElement>(`.${cls(prefix, 'accordion')}__th[data-key]`).forEach((cell) => {
        cell.setAttribute("aria-sort", sortState?.key === cell.dataset.key ? sortState!.direction : "none");
      });
    }
  };

  const renderTable = (signal: AbortSignal): void => {
    element.setAttribute("role", "table");
    currentColumns = columns.length ? [...columns] : [{ key: "title", title: "Section" }];
    element.style.setProperty(`--${cls(prefix, 'accordion')}-columns`, currentColumns.map((column) =>
      column.width != null ? (typeof column.width === "number" ? `${column.width}px` : column.width as string)
        : column.align === "end" ? "minmax(88px,max-content)" : "minmax(160px,1fr)").join(" "));
    const thead = createElement("div", `${cls(prefix, 'accordion')}__thead`);
    thead.setAttribute("role", "rowgroup");
    const headRow = createElement("div", `${cls(prefix, 'accordion')}__tr ${cls(prefix, 'accordion')}__tr--header ${cls(prefix, 'accordion')}__line`);
    headRow.setAttribute("role", "row");
    for (const column of currentColumns) {
      const cell = createElement("div", `${cls(prefix, 'accordion')}__th`);
      cell.setAttribute("role", "columnheader");
      if (column.align === "end") cell.classList.add(`${cls(prefix, 'accordion')}__cell--end`);
      if (column.sortable) {
        cell.dataset.key = column.key;
        cell.setAttribute("aria-sort", sortState?.key === column.key ? sortState.direction : "none");
        const button = createElement("button", `${cls(prefix, 'accordion')}__sort`);
        (button as HTMLButtonElement).type = "button";
        button.dataset.sort = column.key;
        button.textContent = column.title;
        button.addEventListener("click", () => sortBy(column.key), { signal });
        cell.append(button);
      } else {
        cell.textContent = column.title;
      }
      headRow.append(cell);
    }
    thead.append(headRow);
    element.append(thead);
    const ordered = sortRows(currentColumns);
    sections = ordered.map(buildTableSection);
    for (const section of sections) {
      element.append(section.e);
      if (openIds.has(section.r.I) && section.r.X && !section.r.D) paint(section, true);
      bind(section, signal);
    }
    if (total && typeof total === "object") {
      const totalGroup = createElement("div", `${cls(prefix, 'accordion')}__total`);
      totalGroup.setAttribute("role", "rowgroup");
      const row = createElement("div", `${cls(prefix, 'accordion')}__tr ${cls(prefix, 'accordion')}__tr--total`);
      row.setAttribute("role", "row");
      currentColumns.forEach((column) => {
        pushCell(row, column, (total as Record<string, unknown>)[column.key]);
      });
      totalGroup.append(row);
      element.append(totalGroup);
    }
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
    section.e.classList.toggle(`${cls(prefix, 'accordion')}__item--expanded`, open);
    section.e.classList.toggle(cls(prefix, `${drawer.GROUP}--expanded`), open);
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
    if (section.r.A && layout !== "table") {
      section.h.addEventListener("click", () => {
        if (!destroyed && !section.r.D) section.r.A?.();
      }, { signal });
    }
    section.t?.addEventListener("click", () => change(section, !section.o, "toggle"), { signal });
    if (!section.n) return;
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
    sections = [];
    if (layout === "table") {
      renderTable(events.signal);
    } else {
      sections = rows.map(buildSection);
      for (const section of sections) {
        element.append(section.e);
        if (openIds.has(section.r.I) && section.r.X && !section.r.D) paint(section, true);
        bind(section, events.signal);
      }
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
      rows = normalizeRows(rows.map((row, index) => index === at ? { ...row.P, ...patch, id } : row.P), expandableOption, layout);
      if (patch.expanded !== undefined) {
        openIds.delete(id);
        if (patch.expanded && rows[at]!.X && !rows[at]!.D) {
          if (!multiple) openIds.clear();
          openIds.add(id);
        }
      }
      render();
      return api;
    },
    setRows(next) {
      if (destroyed) return api;
      rows = normalizeRows(next, expandableOption, layout);
      for (const id of [...openIds]) if (!rows.some((row) => row.I === id)) openIds.delete(id);
      rows.forEach((row) => {
        if (row.E && row.X && !row.D && (multiple || !openIds.size)) openIds.add(row.I);
      });
      render();
      return api;
    },
    setColumns(next) {
      if (destroyed) return api;
      columns = [...next];
      render();
      return api;
    },
    setTotal(next) {
      if (destroyed) return api;
      total = next;
      render();
      return api;
    },
    setSort(next) {
      if (destroyed) return api;
      autoSort = next === "auto";
      sortState = next && typeof next === "object"
        ? { key: next.key, direction: next.direction ?? "ascending" }
        : null;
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
