export type TableCellValue = string | number | Node | null | undefined;

export interface TableColumn<Row> {
  label: string;
  cell: (row: Row) => TableCellValue;
  align?: "start" | "end";
  rowHeader?: boolean;
}

export type TableConfig<Row> = {
  columns: readonly TableColumn<Row>[];
  rows: readonly Row[];
  emptyText?: string;
} & (
  | { caption: string; ariaLabel?: never }
  | { caption?: never; ariaLabel: string }
);

export function createTable<Row>({
  caption,
  ariaLabel,
  columns,
  rows,
  emptyText = "No data",
}: TableConfig<Row>): HTMLTableElement {
  if (!(caption ?? ariaLabel)?.trim()) {
    throw new TypeError("Table requires a non-empty caption or accessible name");
  }
  if (columns.length === 0) {
    throw new RangeError("Table requires at least one column");
  }

  const table = document.createElement("table");
  table.className = "mtrl-table";
  if (caption !== undefined) table.createCaption().textContent = caption;
  else if (ariaLabel !== undefined) table.setAttribute("aria-label", ariaLabel);

  const header = table.createTHead().insertRow();
  for (const column of columns) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = column.label;
    if (column.align === "end") cell.className = "mtrl-table__cell--end";
    header.append(cell);
  }

  const body = table.createTBody();
  for (const row of rows) {
    const line = body.insertRow();
    for (const column of columns) {
      const cell = document.createElement(column.rowHeader ? "th" : "td");
      if (column.rowHeader) cell.setAttribute("scope", "row");
      if (column.align === "end") cell.className = "mtrl-table__cell--end";
      const value = column.cell(row);
      if (typeof value === "string" || typeof value === "number") cell.textContent = String(value);
      else if (value) cell.append(value);
      line.append(cell);
    }
  }

  if (rows.length === 0) {
    const cell = body.insertRow().insertCell();
    cell.className = "mtrl-table__empty";
    cell.colSpan = columns.length;
    cell.textContent = emptyText;
  }

  return table;
}
