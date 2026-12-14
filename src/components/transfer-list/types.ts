// src/components/transfer-list/types.ts

import type { BaseConfig } from "material/core/compose";

/** One item in either pane of the transfer list. */
export interface TransferListItem {
  /** Stable id; the key for selection and moves. */
  id: string;
  /** The item's visible text. */
  label: string;
  /** Optional supporting text shown under the label. */
  supportingText?: string;
  /** Disabled items are shown but cannot be selected or moved. */
  disabled?: boolean;
}

export interface TransferListData {
  /** Items in the source (available) pane. */
  source: TransferListItem[];
  /** Items in the target (selected) pane. */
  target: TransferListItem[];
}

/** Which pane an item or selection belongs to. */
export type TransferPane = "source" | "target";

/** A transfer's direction: source → target or target → source. */
export type TransferDirection = "to-target" | "to-source";

/** The proposed move a move control reports; the caller commits it with update/setData. */
export interface TransferChangeEvent {
  direction: TransferDirection;
  /** The keyed ids proposed to move, in their source pane's order. */
  movedIds: string[];
  /** The next source pane snapshot if the proposal is accepted. */
  source: TransferListItem[];
  /** The next target pane snapshot if the proposal is accepted. */
  target: TransferListItem[];
}

export interface TransferListEvents {
  change: (event: TransferChangeEvent) => void;
}

export interface TransferListOptions {
  /** Label for the source pane. @default "Available" */
  sourceLabel?: string;
  /** Label for the target pane. @default "Selected" */
  targetLabel?: string;
  /** Accessible name of the move-to-target control. @default "Move to selected" */
  moveToTargetLabel?: string;
  /** Accessible name of the move-to-source control. @default "Move to available" */
  moveToSourceLabel?: string;
  /** Accessible name of the whole transfer list. @default "Transfer list" */
  ariaLabel?: string;
  /** Disables selection and move controls in both panes. */
  disabled?: boolean;
  /** Visible height of each pane's list, in pixels. @default 240 */
  height?: number;
}

export interface TransferListConfig extends BaseConfig {
  data?: TransferListData;
  options?: TransferListOptions;
  /** Extra classes on the root. A string or a list of class names. */
  class?: string | string[];
  /** Alias of `class`. */
  className?: string | string[];
  onChange?: TransferListEvents["change"];
  on?: Partial<TransferListEvents>;
}

export interface TransferListComponent {
  element: HTMLElement;
  /**
   * Replaces the panes and patches supplied options; this is the only way a
   * proposed move commits. Selection is pruned to ids still present and
   * enabled. Emits no events.
   */
  update: (next: { data?: TransferListData; options?: TransferListOptions }) => TransferListComponent;
  setData: (data: TransferListData) => TransferListComponent;
  setOptions: (options: TransferListOptions) => TransferListComponent;
  getData: () => TransferListData;
  getOptions: () => TransferListOptions;
  /** Selected ids of one pane, in pane order. */
  getSelection: (pane: TransferPane) => string[];
  /** Silent selection write; ids missing from the pane or disabled are ignored. */
  setSelection: (pane: TransferPane, ids: readonly string[]) => TransferListComponent;
  on: <K extends keyof TransferListEvents>(event: K, handler: TransferListEvents[K]) => TransferListComponent;
  off: <K extends keyof TransferListEvents>(event: K, handler: TransferListEvents[K]) => TransferListComponent;
  destroy: () => void;
}
