// src/core/charts/a11y.ts
//
// The accessible text alternative and the single polite status line.
//
// Every figure can carry a visible summary and a discoverable native table
// with headers, series, labels, values and units; a single-value chart shows
// its value, unit and bounds as text. Point navigation reuses one polite live
// region, de-duplicated so hover and resize never re-announce the same value
// and routine redraws announce nothing.

import type { PointDetail } from "./types";

export interface TableSeries {
  id: string;
  label?: string;
}

export interface TableRow {
  id: string;
  label?: string;
  /** Cell value by series id; null is a missing measurement. */
  cells: Record<string, number | null>;
}

export interface TableModel {
  caption?: string;
  /** The first column's heading, such as "Month". */
  rowHeader?: string;
  series: readonly TableSeries[];
  rows: readonly TableRow[];
  /** The unit appended to every value, such as "kg". */
  unit?: string;
  /** Formats a finite value for a cell; the formatter owns any unit text. */
  format?: (value: number) => string;
  /** Per-column formatters by series id, ahead of `format`; each owns its unit text. */
  formats?: Record<string, (value: number) => string>;
}

const MISSING = "—";

/** Formats a value with its unit, or the missing-measurement dash. */
export function formatValue(value: number | null | undefined, unit?: string): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return MISSING;
  return unit ? `${value} ${unit}` : String(value);
}

/**
 * Builds the native table for a multi-point chart. A real `table` keeps the
 * data navigable by screen readers and by browser find, and stays visible when
 * a reader asks for it.
 */
export function createDataTable(model: TableModel): HTMLTableElement {
  const table = document.createElement("table");
  table.className = "mtrl-chart__table";
  if (model.caption) {
    const caption = document.createElement("caption");
    caption.className = "mtrl-chart__caption";
    caption.textContent = model.caption;
    table.appendChild(caption);
  }
  const head = document.createElement("thead");
  const headRow = document.createElement("tr");
  const corner = document.createElement("th");
  corner.setAttribute("scope", "col");
  corner.textContent = model.rowHeader ?? "";
  headRow.appendChild(corner);
  for (const series of model.series) {
    const cell = document.createElement("th");
    cell.setAttribute("scope", "col");
    cell.textContent = series.label ?? series.id;
    headRow.appendChild(cell);
  }
  head.appendChild(headRow);
  table.appendChild(head);
  const body = document.createElement("tbody");
  table.appendChild(body);
  updateDataTable(table, model);
  return table;
}

/** Replaces a table's body from a new model, keeping the same table element. */
export function updateDataTable(table: HTMLTableElement, model: TableModel): void {
  if (model.caption) {
    const caption = table.caption ?? table.createCaption();
    caption.className = "mtrl-chart__caption";
    caption.textContent = model.caption;
  } else if (table.caption) {
    table.deleteCaption();
  }
  const headRow = table.tHead?.rows[0];
  if (headRow) {
    if (headRow.cells[0]) headRow.cells[0].textContent = model.rowHeader ?? "";
    while (headRow.cells.length > 1) headRow.deleteCell(1);
    for (const series of model.series) {
      const cell = document.createElement("th");
      cell.setAttribute("scope", "col");
      cell.textContent = series.label ?? series.id;
      headRow.appendChild(cell);
    }
  }
  const body = table.tBodies[0] ?? table.appendChild(document.createElement("tbody"));
  body.replaceChildren();
  for (const row of model.rows) {
    const tr = document.createElement("tr");
    const header = document.createElement("th");
    header.setAttribute("scope", "row");
    header.textContent = row.label ?? row.id;
    tr.appendChild(header);
    for (const series of model.series) {
      const cell = document.createElement("td");
      const value = row.cells[series.id];
      const format = model.formats?.[series.id] ?? model.format;
      cell.textContent = format !== undefined && value !== null && value !== undefined && Number.isFinite(value)
        ? format(value)
        : formatValue(value, model.unit);
      tr.appendChild(cell);
    }
    body.appendChild(tr);
  }
}

export interface TableHost {
  readonly element: HTMLDivElement;
  render: (model: DataTableModel | null, ariaLabel: string) => void;
}

/**
 * Creates the native table host after `figure` and owns the SVG aria switch:
 * hides the SVG when a table describes the same data, and exposes it as an
 * image otherwise.
 */
export function createTableHost(figure: HTMLElement, svg: SVGSVGElement): TableHost {
  const host = figure.ownerDocument.createElement("div");
  host.hidden = true;
  figure.after(host);
  let table: HTMLTableElement | null = null;
  return {
    element: host,
    render(model, ariaLabel) {
      if (!model) {
        host.replaceChildren();
        host.hidden = true;
        table = null;
        svg.removeAttribute("aria-hidden");
        svg.setAttribute("role", "img");
        svg.setAttribute("aria-label", ariaLabel);
        return;
      }
      host.hidden = false;
      if (table) updateDataTable(table, model);
      else host.append((table = createDataTable(model)));
      svg.setAttribute("aria-hidden", "true");
      svg.removeAttribute("role");
      svg.removeAttribute("aria-label");
    },
  };
}

/** The visible, concise summary a figure may show above the plot. */
export function createSummary(text: string): HTMLParagraphElement {
  const summary = document.createElement("p");
  summary.className = "mtrl-chart__summary";
  summary.textContent = text;
  return summary;
}

export interface LiveStatus {
  readonly element: HTMLDivElement;
  /** Announces `text`, ignoring a repeat of what was last said. */
  announce: (text: string) => void;
  clear: () => void;
  destroy: () => void;
}

/**
 * One polite live region for point navigation. Repeating the same text is a
 * no-op: moving focus between two elements of the same point, or re-rendering
 * after a resize, must not announce twice.
 */
export function createLiveStatus(label = "Chart point"): LiveStatus {
  const element = document.createElement("div");
  element.className = "mtrl-chart__status";
  element.setAttribute("role", "status");
  element.setAttribute("aria-live", "polite");
  element.setAttribute("aria-atomic", "true");
  element.setAttribute("aria-label", label);
  let last = "";
  return {
    element,
    announce(text: string) {
      if (text === last) return;
      last = text;
      element.textContent = text;
    },
    clear() {
      last = "";
      element.textContent = "";
    },
    destroy() {
      element.remove();
    },
  };
}

/** The sentence a point announcement reads: series, category and value. */
export function describePoint(
  point: PointDetail,
  options: { coordinate?: boolean; unit?: string; format?: (value: number) => string } = {},
): string {
  const parts: string[] = [];
  if (point.seriesLabel || point.seriesId) parts.push(point.seriesLabel ?? point.seriesId ?? "");
  if (point.label) parts.push(point.label);
  const value = point.value;
  parts.push(
    options.format !== undefined && value !== null && Number.isFinite(value)
      ? options.format(value)
      : formatValue(value, options.unit ?? point.unit),
  );
  return parts.filter(Boolean).join(", ");
}
