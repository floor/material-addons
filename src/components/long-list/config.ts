// src/components/long-list/config.ts

import type { withElement } from "material/core/compose";
import { LONG_LIST_DEFAULTS, LONG_LIST_METRICS } from "./constants";
import type {
  LongListConfig,
  LongListData,
  LongListItem,
  LongListOptions,
} from "./types";

export interface NormalizedLongListItem {
  id: string;
  headline: string;
  supportingText?: string;
  section?: string;
}

export interface NormalizedLongListData {
  items: NormalizedLongListItem[];
}

export type LongListEntry =
  | {
    kind: "row";
    id: string;
    headline: string;
    supportingText?: string;
    rowIndex: number;
  }
  | {
    kind: "heading";
    id: string;
    heading: string;
  };

export interface LongListSettings {
  data: NormalizedLongListData;
  options: ResolvedLongListOptions;
  componentName: string;
  className?: string | string[];
}

export interface ResolvedLongListOptions {
  title?: string;
  summary?: string;
  ariaLabel: string;
  headingLevel: number;
  height: number;
}

const text = (value: unknown): string | undefined => {
  if (value === undefined || value === null) return undefined;
  const string = String(value);
  return string.trim() === "" ? undefined : string;
};

/** Rows in caller order, keyed by their first occurrence of each id. */
export function normalizeData(data: LongListData | undefined): NormalizedLongListData {
  const items = Array.isArray(data?.items) ? data.items : [];
  const seen = new Set<string>();
  const rows: NormalizedLongListItem[] = [];
  for (const item of items) {
    const id = text(item?.id);
    const headline = text(item?.headline);
    if (!id || !headline || seen.has(id)) continue;
    seen.add(id);
    rows.push({
      id,
      headline,
      supportingText: text(item?.supportingText),
      section: text(item?.section),
    });
  }
  return { items: rows };
}

/**
 * Flattens rows and their section headings into keyed vlist entries. A
 * heading entry has a unique synthetic id; row entries keep the caller's id.
 * `rowToEntryIndex` maps a row's position to its entry's vlist index.
 */
export function buildEntries(rows: NormalizedLongListItem[]): {
  entries: LongListEntry[];
  rowToEntryIndex: number[];
} {
  const rowIds = new Set(rows.map((row) => row.id));
  const entries: LongListEntry[] = [];
  const rowToEntryIndex: number[] = [];
  let previousSection: string | undefined;
  let headingCount = 0;
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
    const row = rows[rowIndex];
    if (row.section && row.section !== previousSection) {
      let headingId = `__long_list_section_${++headingCount}`;
      while (rowIds.has(headingId) || entries.some((entry) => entry.id === headingId)) {
        headingId = `__long_list_section_${++headingCount}`;
      }
      entries.push({ kind: "heading", id: headingId, heading: row.section });
    }
    previousSection = row.section;
    rowToEntryIndex.push(entries.length);
    entries.push({
      kind: "row",
      id: row.id,
      headline: row.headline,
      supportingText: row.supportingText,
      rowIndex,
    });
  }
  return { entries, rowToEntryIndex };
}

export function entryHeight(entry: LongListEntry | undefined): number {
  if (!entry) return LONG_LIST_METRICS.ROW;
  if (entry.kind === "heading") return LONG_LIST_METRICS.HEADING;
  return entry.supportingText ? LONG_LIST_METRICS.ROW_TWO_LINE : LONG_LIST_METRICS.ROW;
}

const clampHeadingLevel = (value: unknown, fallback: number): number => {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(6, Math.max(1, Math.floor(number)));
};

const positiveHeight = (value: unknown, fallback: number): number => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
};

export function resolveOptions(
  patched: LongListOptions = {},
  base?: ResolvedLongListOptions,
): ResolvedLongListOptions {
  const previous = base ?? {
    ariaLabel: LONG_LIST_DEFAULTS.ARIA_LABEL,
    headingLevel: LONG_LIST_DEFAULTS.HEADING_LEVEL,
    height: LONG_LIST_DEFAULTS.HEIGHT,
  };
  return {
    title: patched.title === undefined ? previous.title : text(patched.title),
    summary: patched.summary === undefined ? previous.summary : text(patched.summary),
    ariaLabel: patched.ariaLabel === undefined
      ? previous.ariaLabel
      : text(patched.ariaLabel) ?? LONG_LIST_DEFAULTS.ARIA_LABEL,
    headingLevel: patched.headingLevel === undefined
      ? previous.headingLevel
      : clampHeadingLevel(patched.headingLevel, previous.headingLevel),
    height: patched.height === undefined
      ? previous.height
      : positiveHeight(patched.height, previous.height),
  };
}

export function createSettings(config: LongListConfig = {}): LongListSettings {
  return {
    data: normalizeData(config.data),
    options: resolveOptions(config.options),
    componentName: LONG_LIST_DEFAULTS.COMPONENT_NAME,
    className: config.className ?? config.class,
  };
}

export const getElementConfig = (settings: LongListSettings): Parameters<typeof withElement>[0] => ({
  tag: "div",
  componentName: settings.componentName,
  className: [
    "mtrl-long-list",
    settings.className,
  ].flat().filter((name): name is string => typeof name === "string" && name.length > 0),
});
