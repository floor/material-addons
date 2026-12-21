import type { ScrollSnapshot, VList } from "vlist";
import type { VirtualListItem } from "./rows";

/** The data identity a saved snapshot belongs to. */
export interface VirtualListSnapshotScope {
  dataset: string;
  order?: string;
  filter?: string;
  revision?: string | number;
}

/**
 * Scope a snapshots() autoSave key to the dataset, order, filter and revision.
 * A different scope reads a different key, so stale state is not restored.
 */
export const virtualListSnapshotKey = (scope: VirtualListSnapshotScope): string =>
  `mtrl-virtual-list:${JSON.stringify([
    scope.dataset,
    scope.order ?? "",
    scope.filter ?? "",
    scope.revision ?? "",
  ])}`;

type SnapshotList<T extends VirtualListItem> = VList<T> & {
  restoreScroll?: (snapshot: ScrollSnapshot, restoreSelection?: boolean) => Promise<void>;
};

export interface RestoreVirtualListSnapshotOptions {
  /** Whether a selected or focused ID still belongs to the current dataset. */
  isValidId?: (id: string | number) => boolean;
}

/**
 * Restore an anchor snapshot with Material guards: obsolete selection and
 * focus IDs are dropped, and list motion is suppressed while rows settle.
 * Returns false when the list has no snapshots() plugin.
 */
export async function restoreVirtualListSnapshot<T extends VirtualListItem>(
  list: SnapshotList<T>,
  snapshot: ScrollSnapshot,
  options: RestoreVirtualListSnapshotOptions = {},
): Promise<boolean> {
  const restore = list.restoreScroll;
  if (!restore) return false;
  const valid = options.isValidId ?? ((id: string | number) => list.getIndexById(id) >= 0);
  const next: ScrollSnapshot = { ...snapshot };
  if (snapshot.selectedIds) {
    next.selectedIds = snapshot.selectedIds.filter((id) => valid(id));
    if (!next.selectedIds.length) delete next.selectedIds;
  }
  if (next.focusedId !== undefined && !valid(next.focusedId)) delete next.focusedId;
  const root = list.element;
  const rootClass = Array.from(root.classList).find((name) => name.endsWith("-virtual-list"));
  const restoring = `${rootClass ? rootClass.slice(0, -"-virtual-list".length) : "mtrl"}-virtual-list--restoring`;
  root.classList.add(restoring);
  try {
    await restore.call(list, next, true);
  } finally {
    root.classList.remove(restoring);
  }
  return true;
}
