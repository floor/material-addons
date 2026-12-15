import { renderListRow } from "material/components/list";
import type { PluginMethods, VList, VListPlugin } from "vlist";
import { createVirtualListAdapter, type VirtualListConfig } from "./adapter";
import type { VirtualListItem } from "./rows";

export type { VirtualListConfig, VirtualListItem };

/** Creates a Material virtual list. Pass vlist plugins to enable their native methods. */
export function createVirtualList<T extends VirtualListItem>(
  config: VirtualListConfig<T>,
): VList<T>;
export function createVirtualList<T extends VirtualListItem, const P extends readonly VListPlugin<T, unknown>[]>(
  config: VirtualListConfig<T>,
  plugins: P,
): VList<T> & PluginMethods<P>;
export function createVirtualList<T extends VirtualListItem>(
  config: VirtualListConfig<T>,
  plugins: readonly VListPlugin<T, unknown>[] = [],
): VList<T> {
  return createVirtualListAdapter((row, item) => {
    const classes = new Set(row.classList);
    const role = row.getAttribute("role");
    renderListRow(item, row);
    if (role === null) row.removeAttribute("role");
    else if (row.getAttribute("role") !== role) row.setAttribute("role", role);

    const rowClasses = Array.from(row.classList).filter((name) => !classes.has(name));
    return () => row.classList.remove(...rowClasses);
  }, config, plugins);
}
