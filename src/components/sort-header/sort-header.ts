import { createButton } from "material/components/button";

export type SortDirection = "ascending" | "descending";

export interface SortHeaderConfig {
  /** Visible column label and accessible name of the sort button. */
  label: string;
  /** Current sort direction. Defaults to null for an unsorted column. */
  direction?: SortDirection | null;
  /** Receives the requested direction when the user activates the button. */
  onSort: (direction: SortDirection) => void;
}

export interface SortHeaderComponent {
  element: HTMLTableCellElement;
  setDirection(direction: SortDirection | null): void;
  destroy(): void;
}

const paths = {
  none: "M8 3 4 7h3v3h2V7h3L8 3Zm8 18 4-4h-3v-3h-2v3h-3l4 4Z",
  ascending: "M12 4 6 10l1.4 1.4L11 7.8V20h2V7.8l3.6 3.6L18 10l-6-6Z",
  descending: "M12 20 6 14l1.4-1.4 3.6 3.6V4h2v12.2l3.6-3.6L18 14l-6 6Z",
};

function icon(direction: SortDirection | null): string {
  return `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="${paths[direction ?? "none"]}"/></svg>`;
}

/** A controlled, sortable column heading for a native table. */
export function createSortHeader({
  label,
  direction: initialDirection = null,
  onSort,
}: SortHeaderConfig): SortHeaderComponent {
  if (!label.trim()) throw new TypeError("Sort header requires a non-empty label");

  const element = document.createElement("th");
  element.className = "mtrl-sort-header";
  element.scope = "col";
  const button = createButton({
    text: document.createTextNode(label),
    icon: icon(initialDirection),
    variant: "text",
    type: "button",
    class: "mtrl-sort-header__button",
  });
  button.icon.getElement()?.setAttribute("aria-hidden", "true");
  element.append(button.element);

  let direction = initialDirection;
  function setDirection(next: SortDirection | null) {
    direction = next;
    if (next === null) element.removeAttribute("aria-sort");
    else element.setAttribute("aria-sort", next);
    button.icon.setIcon(icon(next));
  }
  if (direction !== null) element.setAttribute("aria-sort", direction);

  const request = () => onSort(direction === "ascending" ? "descending" : "ascending");
  button.element.addEventListener("click", request);
  return {
    element,
    setDirection,
    destroy() {
      button.element.removeEventListener("click", request);
      button.destroy();
      element.remove();
    },
  };
}
