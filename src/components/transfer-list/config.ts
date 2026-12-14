// src/components/transfer-list/config.ts

import type { withElement } from "material/core/compose";
import { TRANSFER_LIST_DEFAULTS } from "./constants";
import type {
  TransferDirection,
  TransferListConfig,
  TransferListData,
  TransferListItem,
  TransferListOptions,
} from "./types";

export interface NormalizedTransferListItem {
  id: string;
  label: string;
  supportingText?: string;
  disabled?: boolean;
}

export interface NormalizedTransferListData {
  source: NormalizedTransferListItem[];
  target: NormalizedTransferListItem[];
}

export interface ResolvedTransferListOptions {
  sourceLabel: string;
  targetLabel: string;
  moveToTargetLabel: string;
  moveToSourceLabel: string;
  ariaLabel: string;
  disabled: boolean;
  height: number;
}

export interface TransferListSettings {
  data: NormalizedTransferListData;
  options: ResolvedTransferListOptions;
  componentName: string;
  className?: string | string[];
}

export interface TransferProposal {
  direction: TransferDirection;
  movedIds: string[];
  previousSource: NormalizedTransferListItem[];
  previousTarget: NormalizedTransferListItem[];
  source: NormalizedTransferListItem[];
  target: NormalizedTransferListItem[];
}

const text = (value: unknown): string | undefined => {
  if (value === undefined || value === null) return undefined;
  const string = String(value);
  return string.trim() === "" ? undefined : string;
};

const normalizeItem = (item: TransferListItem | undefined): NormalizedTransferListItem | null => {
  const id = text(item?.id);
  const label = text(item?.label);
  if (!id || !label) return null;
  return {
    id,
    label,
    ...(text(item?.supportingText) !== undefined ? { supportingText: text(item?.supportingText) } : {}),
    ...(item?.disabled === true ? { disabled: true } : {}),
  };
};

/** Valid keyed items, unique across both panes; the first occurrence wins. */
export function normalizeData(data: TransferListData | undefined): NormalizedTransferListData {
  const seen = new Set<string>();
  const pane = (items: TransferListItem[] | undefined): NormalizedTransferListItem[] => {
    if (!Array.isArray(items)) return [];
    const result: NormalizedTransferListItem[] = [];
    for (const raw of items) {
      const item = normalizeItem(raw);
      if (!item || seen.has(item.id)) continue;
      seen.add(item.id);
      result.push(item);
    }
    return result;
  };
  return {
    source: pane(data?.source),
    target: pane(data?.target),
  };
}

export function cloneItem(item: NormalizedTransferListItem): NormalizedTransferListItem {
  return {
    id: item.id,
    label: item.label,
    ...(item.supportingText !== undefined ? { supportingText: item.supportingText } : {}),
    ...(item.disabled ? { disabled: true } : {}),
  };
}

export function cloneList(items: NormalizedTransferListItem[]): NormalizedTransferListItem[] {
  return items.map(cloneItem);
}

export function cloneData(data: NormalizedTransferListData): NormalizedTransferListData {
  return { source: cloneList(data.source), target: cloneList(data.target) };
}

export function resolveOptions(
  patched: TransferListOptions = {},
  base?: ResolvedTransferListOptions,
): ResolvedTransferListOptions {
  const previous = base ?? {
    sourceLabel: TRANSFER_LIST_DEFAULTS.SOURCE_LABEL,
    targetLabel: TRANSFER_LIST_DEFAULTS.TARGET_LABEL,
    moveToTargetLabel: TRANSFER_LIST_DEFAULTS.MOVE_TO_TARGET_LABEL,
    moveToSourceLabel: TRANSFER_LIST_DEFAULTS.MOVE_TO_SOURCE_LABEL,
    ariaLabel: TRANSFER_LIST_DEFAULTS.ARIA_LABEL,
    disabled: false,
    height: TRANSFER_LIST_DEFAULTS.HEIGHT,
  };
  const height = patched.height === undefined ? previous.height : Number(patched.height);
  return {
    sourceLabel: patched.sourceLabel === undefined
      ? previous.sourceLabel
      : text(patched.sourceLabel) ?? TRANSFER_LIST_DEFAULTS.SOURCE_LABEL,
    targetLabel: patched.targetLabel === undefined
      ? previous.targetLabel
      : text(patched.targetLabel) ?? TRANSFER_LIST_DEFAULTS.TARGET_LABEL,
    moveToTargetLabel: patched.moveToTargetLabel === undefined
      ? previous.moveToTargetLabel
      : text(patched.moveToTargetLabel) ?? TRANSFER_LIST_DEFAULTS.MOVE_TO_TARGET_LABEL,
    moveToSourceLabel: patched.moveToSourceLabel === undefined
      ? previous.moveToSourceLabel
      : text(patched.moveToSourceLabel) ?? TRANSFER_LIST_DEFAULTS.MOVE_TO_SOURCE_LABEL,
    ariaLabel: patched.ariaLabel === undefined
      ? previous.ariaLabel
      : text(patched.ariaLabel) ?? TRANSFER_LIST_DEFAULTS.ARIA_LABEL,
    disabled: patched.disabled === undefined ? previous.disabled : patched.disabled === true,
    height: Number.isFinite(height) && height > 0 ? height : previous.height,
  };
}

export function createSettings(config: TransferListConfig = {}): TransferListSettings {
  return {
    data: normalizeData(config.data),
    options: resolveOptions(config.options),
    componentName: TRANSFER_LIST_DEFAULTS.COMPONENT_NAME,
    className: config.className ?? config.class,
  };
}

/** Selected ids that still exist and are enabled, in pane order. */
export function pruneSelection(
  items: NormalizedTransferListItem[],
  selected: ReadonlySet<string>,
): Set<string> {
  const valid = new Set(items.filter((item) => !item.disabled && selected.has(item.id)).map((item) => item.id));
  return valid;
}

export function orderedSelection(
  items: NormalizedTransferListItem[],
  selected: ReadonlySet<string>,
): string[] {
  return items.filter((item) => selected.has(item.id)).map((item) => item.id);
}

/**
 * Builds the proposed next panes for moving the current selection one way.
 * Moved items keep their source-pane order and append to the destination;
 * untouched items keep their own order. Returns null when nothing movable is
 * selected.
 */
export function transferProposal(
  data: NormalizedTransferListData,
  sourceSelection: ReadonlySet<string>,
  targetSelection: ReadonlySet<string>,
  direction: TransferDirection,
): TransferProposal | null {
  const fromKey = direction === "to-target" ? "source" : "target";
  const toKey = direction === "to-target" ? "target" : "source";
  const selection = direction === "to-target" ? sourceSelection : targetSelection;
  const from = data[fromKey];
  const to = data[toKey];
  const moved = from.filter((item) => !item.disabled && selection.has(item.id));
  if (moved.length === 0) return null;
  const movedIds = new Set(moved.map((item) => item.id));
  const remaining = from.filter((item) => !movedIds.has(item.id));
  const nextFrom = remaining;
  const nextTo = [...to, ...moved];
  const previousSource = cloneList(data.source);
  const previousTarget = cloneList(data.target);
  const source = cloneList(direction === "to-target" ? nextFrom : nextTo);
  const target = cloneList(direction === "to-target" ? nextTo : nextFrom);
  return {
    direction,
    movedIds: moved.map((item) => item.id),
    previousSource,
    previousTarget,
    source,
    target,
  };
}

export const getElementConfig = (settings: TransferListSettings): Parameters<typeof withElement>[0] => ({
  tag: "div",
  componentName: settings.componentName,
  className: [
    "mtrl-transfer-list",
    settings.className,
  ].flat().filter((name): name is string => typeof name === "string" && name.length > 0),
});
