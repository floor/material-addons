import { PREFIX } from "material/core";
import { renderListRow, type ListItem } from "material/components/list";
import type { PluginMethods, VList, VListPlugin } from "vlist";
import { createVirtualListAdapter, type VirtualListConfig } from "./adapter";
import type { VirtualListItem } from "./rows";
import {
  restoreVirtualListSnapshot,
  virtualListSnapshotKey,
  type RestoreVirtualListSnapshotOptions,
  type VirtualListSnapshotScope,
} from "./snapshot";
import type { VirtualListStatusConfig } from "./status";

export {
  restoreVirtualListSnapshot,
  virtualListSnapshotKey,
  type RestoreVirtualListSnapshotOptions,
  type VirtualListConfig,
  type VirtualListItem,
  type VirtualListSnapshotScope,
  type VirtualListStatusConfig,
};

/**
 * vlist data() placeholders carry masked copies of the first batch's fields;
 * an object slot becomes a masked string. Drop the fields core List expects
 * as structures and keep the masked text until the real row loads.
 */
const placeholderItem = (item: VirtualListItem): ListItem => ({
  ...item,
  kind: "item",
  leading: undefined,
  trailing: undefined,
  lines: undefined,
  disabled: false,
  selected: false,
});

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
    const placeholder = row.classList.contains(`${PREFIX}-virtual-list-engine-item--placeholder`);
    renderListRow(placeholder ? placeholderItem(item) : item, row);

    const rowClasses = Array.from(row.classList).filter((name) => !classes.has(name));
    return () => {
      row.classList.remove(...rowClasses);
      row.removeAttribute("data-lines");
    };
  }, config, plugins);
}
