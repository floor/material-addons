import type { ListItem, ListVariant } from "material/components/list";
import type { PluginContext, VListPlugin } from "vlist";

export type VirtualListItem = ListItem & { id: string | number };

type Segment = "only" | "first" | "middle" | "last";

interface GroupLayout {
  dataToLayoutIndex(index: number): number;
  getGroupAtDataIndex(index: number): { firstDataIndex: number; count: number };
}

/** Paints Material anatomy into a pooled row. The disposer clears painter-owned bindings. */
export type PaintListRow<T extends VirtualListItem> = (
  row: HTMLElement,
  item: T,
  index: number,
) => (() => void) | void;

interface MountedRow<T> {
  item: T;
  index: number;
  dispose?: () => void;
}

const itemClass = "mtrl-list__item";
const selectedClass = "mtrl-list__item--selected";
const disabledClass = "mtrl-list__item--disabled";

const segmentAt = (index: number, first: number, count: number): Segment => {
  if (count === 1) return "only";
  if (index === first) return "first";
  return index === first + count - 1 ? "last" : "middle";
};

/** Material row commit hook. vlist owns row nodes, indices, geometry and selection. */
export function materialRows<T extends VirtualListItem>(
  variant: ListVariant,
  paint: PaintListRow<T>,
): VListPlugin<T> {
  let context: PluginContext<T>;
  let previous = new Map<HTMLElement, MountedRow<T>>();
  let current = new Map<HTMLElement, MountedRow<T>>();

  function release(row: HTMLElement, entry: MountedRow<T>) {
    entry.dispose?.();
    row.classList.remove(itemClass, selectedClass, disabledClass);
    row.removeAttribute("aria-disabled");
    delete row.dataset.segment;
  }

  return {
    name: "material-list",
    priority: 1,
    setup(ctx) {
      context = ctx;
      const { root, viewport, content } = ctx.dom;
      root.classList.add("mtrl-virtual-list");
      viewport.classList.add("mtrl-list");
      if (variant === "segmented") viewport.classList.add("mtrl-list--segmented");
      content.classList.add("mtrl-list__content");
    },
    hooks: {
      onCommit(state) {
        const { dom, items, hooks, config } = context;
        // Groups reports data indices in its commit state and layout indices in the DOM.
        const groupLayout = hooks.get("getGroupLayout")?.() as GroupLayout | undefined;
        for (let position = 0; position < state.visibleCount; position++) {
          const index = state.visibleIndices[position];
          if (index === undefined) continue;
          const row = dom.renderedElement(groupLayout?.dataToLayoutIndex(index) ?? index);
          const item = items.at(index);
          if (!row || !item) continue;

          const isDivider = item.kind === "divider";
          const isHeader = item.kind === "subheader";
          const isItem = !isDivider && !isHeader;
          const rowClass = isDivider ? "mtrl-list__divider" : isHeader ? "mtrl-list__subheader" : itemClass;
          let entry = previous.get(row);
          if (!entry || entry.item !== item || entry.index !== index
            || (!isDivider && !row.firstChild) || !row.classList.contains(rowClass)) {
            if (entry) release(row, entry);
            if (isItem) row.classList.add(itemClass);
            const dispose = paint(row, item, index);
            entry = { item, index, ...(dispose && { dispose }) };
          }
          row.classList.toggle(selectedClass, isItem && row.classList.contains(`${config.classPrefix}-item--selected`));
          row.classList.toggle(disabledClass, isItem && item.disabled === true);
          if (isItem && item.disabled) row.setAttribute("aria-disabled", "true");
          else row.removeAttribute("aria-disabled");
          if (isDivider) row.setAttribute("role", "separator");
          else if (isHeader) row.setAttribute("role", "presentation");
          else if (row.getAttribute("role") === "separator" || row.getAttribute("role") === "presentation"
            || !row.hasAttribute("role")) {
            row.setAttribute("role", context.dom.content.getAttribute("role") === "listbox" ? "option" : "listitem");
          }

          if (isItem && variant === "segmented") {
            const group = groupLayout?.getGroupAtDataIndex(index);
            const segment = segmentAt(index, group?.firstDataIndex ?? 0, group?.count ?? state.totalItems);
            if (row.dataset.segment !== segment) row.dataset.segment = segment;
          }
          current.set(row, entry);
        }
        for (const [row, entry] of previous) {
          if (!current.has(row)) release(row, entry);
        }
        const contentElement = context.dom.content;
        const listboxMode = contentElement.getAttribute("role") === "listbox";
        if (!listboxMode && contentElement.getAttribute("tabindex") !== "0") {
          contentElement.setAttribute("tabindex", "0");
        }
        if (groupLayout) {
          for (const header of contentElement.querySelectorAll<HTMLElement>(".mtrl-virtual-list-engine-group-header")) {
            if (listboxMode) {
              header.setAttribute("role", "presentation");
              for (const heading of header.querySelectorAll<HTMLElement>("h1,h2,h3,h4,h5,h6,[role='heading']")) {
                heading.setAttribute("role", "presentation");
              }
            } else {
              header.setAttribute("role", "listitem");
            }
          }
        }
        previous.clear();
        [previous, current] = [current, previous];
      },
    },
    destroy() {
      for (const [row, entry] of previous) release(row, entry);
      previous.clear();
      current.clear();
    },
  };
}
