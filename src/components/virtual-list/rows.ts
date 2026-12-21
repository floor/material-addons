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
  placeholder?: boolean;
  dispose?: () => void;
}

/** Class prefix for Material List classes; read from the vlist config so a custom prefix applies. */
export const prefixOf = (config: unknown): string => {
  const cfg = (typeof config === "object" && config !== null ? config : {}) as { prefix?: unknown; classPrefix?: unknown };
  if (typeof cfg.prefix === "string" && cfg.prefix) return cfg.prefix;
  // Inside plugins the vlist config carries no `prefix`; the adapter maps it to classPrefix.
  if (typeof cfg.classPrefix === "string") {
    const engine = cfg.classPrefix.match(/^(.*)-virtual-list-engine$/);
    if (engine) return engine[1];
  }
  return "mtrl";
};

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
  let prefix = "mtrl";
  const itemClass = () => `${prefix}-list__item`;
  const selectedClass = () => `${prefix}-list__item--selected`;
  const disabledClass = () => `${prefix}-list__item--disabled`;
  const placeholderClass = () => `${prefix}-list__item--placeholder`;
  const topAlignedClass = () => `${prefix}-list__item--top-aligned`;
  let previous = new Map<HTMLElement, MountedRow<T>>();
  let current = new Map<HTMLElement, MountedRow<T>>();

  function release(row: HTMLElement, entry: MountedRow<T>) {
    entry.dispose?.();
    row.classList.remove(itemClass(), selectedClass(), disabledClass(), placeholderClass(), topAlignedClass());
    row.removeAttribute("aria-disabled");
    row.removeAttribute("aria-hidden");
    row.removeAttribute("inert");
    delete row.dataset.segment;
  }

  return {
    name: "material-list",
    priority: 1,
    setup(ctx) {
      context = ctx;
      prefix = prefixOf(ctx.config);
      const { root, viewport, content } = ctx.dom;
      root.classList.add(`${prefix}-virtual-list`);
      viewport.classList.add(`${prefix}-list`);
      if (variant === "segmented") viewport.classList.add(`${prefix}-list--segmented`);
      content.classList.add(`${prefix}-list__content`);
    },
    hooks: {
      onCommit(state) {
        const { dom, items, hooks, config } = context;
        const horizontal = (config.axis as { primary?: string } | undefined)?.primary === "x";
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
          const placeholder = isItem && row.classList.contains(`${context.config.classPrefix}-item--placeholder`);
          const rowClass = isDivider ? `${prefix}-list__divider` : isHeader ? `${prefix}-list__subheader` : itemClass();
          let entry = previous.get(row);
          const sameItem = placeholder ? entry?.placeholder === true : entry?.placeholder !== true && entry?.item === item;
          if (!entry || !sameItem || entry.index !== index
            || (!isDivider && !row.firstChild) || !row.classList.contains(rowClass)) {
            if (entry) release(row, entry);
            if (isItem) row.classList.add(itemClass());
            const dispose = paint(row, item, index);
            entry = { item, index, ...(placeholder && { placeholder }), ...(dispose && { dispose }) };
          }
          if (placeholder) {
            row.classList.add(placeholderClass());
            row.classList.remove(selectedClass(), disabledClass());
            row.setAttribute("inert", "");
            row.setAttribute("aria-hidden", "true");
            row.setAttribute("aria-disabled", "true");
          } else {
            row.classList.remove(placeholderClass());
            row.removeAttribute("inert");
            row.removeAttribute("aria-hidden");
            row.classList.toggle(selectedClass(), isItem && row.classList.contains(`${config.classPrefix}-item--selected`));
            row.classList.toggle(disabledClass(), isItem && item.disabled === true);
            if (isItem && item.disabled) row.setAttribute("aria-disabled", "true");
            else row.removeAttribute("aria-disabled");
          }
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
          if (variant === "segmented" && !horizontal && isItem) {
            const height = parseFloat(row.style.height);
            row.classList.toggle(topAlignedClass(), Number.isFinite(height) && height >= 80);
          } else {
            row.classList.remove(topAlignedClass());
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
          for (const header of contentElement.querySelectorAll<HTMLElement>(`.${context.config.classPrefix}-group-header`)) {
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
