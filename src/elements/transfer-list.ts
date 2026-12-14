import { defineElement, type DefineOptions, type ElementInstance, type ElementSpec } from "material/elements";
import { createTransferList } from "../components/transfer-list";
import type {
  TransferChangeEvent,
  TransferListComponent,
  TransferListConfig,
  TransferListData,
  TransferListOptions,
  TransferPane,
} from "../components/transfer-list/types";

const spec = {
  name: "transfer-list",
  ssr: false,
  create: (config: Record<string, unknown>) => createTransferList(config as TransferListConfig),
  styles: ["transfer-list"],
  hostStyles: ":host{display:block}",
  config: (host: HTMLElement) => {
    const options: TransferListOptions = {};
    const sourceLabel = host.getAttribute("source-label");
    if (sourceLabel) options.sourceLabel = sourceLabel;
    const targetLabel = host.getAttribute("target-label");
    if (targetLabel) options.targetLabel = targetLabel;
    const moveToTargetLabel = host.getAttribute("move-to-target-label");
    if (moveToTargetLabel) options.moveToTargetLabel = moveToTargetLabel;
    const moveToSourceLabel = host.getAttribute("move-to-source-label");
    if (moveToSourceLabel) options.moveToSourceLabel = moveToSourceLabel;
    const ariaLabel = host.getAttribute("aria-label");
    if (ariaLabel) options.ariaLabel = ariaLabel;
    if (host.hasAttribute("disabled")) options.disabled = true;
    const height = host.getAttribute("height");
    if (height) options.height = Number(height);
    return { data: { source: [], target: [] }, options };
  },
  attributes: {
    "source-label": {
      type: "string",
      update: (c: TransferListComponent, value: unknown) =>
        c.setOptions({ sourceLabel: value === null ? "Available" : String(value) }),
    },
    "target-label": {
      type: "string",
      update: (c: TransferListComponent, value: unknown) =>
        c.setOptions({ targetLabel: value === null ? "Selected" : String(value) }),
    },
    "move-to-target-label": {
      type: "string",
      update: (c: TransferListComponent, value: unknown) =>
        c.setOptions({ moveToTargetLabel: value === null ? "Move to selected" : String(value) }),
    },
    "move-to-source-label": {
      type: "string",
      update: (c: TransferListComponent, value: unknown) =>
        c.setOptions({ moveToSourceLabel: value === null ? "Move to available" : String(value) }),
    },
    "aria-label": {
      type: "string",
      update: (c: TransferListComponent, value: unknown) =>
        c.setOptions({ ariaLabel: value === null ? "Transfer list" : String(value) }),
    },
    disabled: {
      type: "boolean",
      update: (c: TransferListComponent, value: unknown) => c.setOptions({ disabled: Boolean(value) }),
    },
    height: {
      type: "number",
      update: (c: TransferListComponent, value: unknown) =>
        c.setOptions({ height: typeof value === "number" ? value : 240 }),
    },
  },
  properties: {
    data: {
      get: (c: TransferListComponent) => c.getData(),
      set: (c: TransferListComponent, value: unknown) => c.setData(value as TransferListData),
      config: "data",
    },
    options: {
      get: (c: TransferListComponent) => c.getOptions(),
      set: (c: TransferListComponent, value: unknown) => c.setOptions(value as TransferListOptions),
      config: "options",
    },
  },
  methods: [
    "update",
    "setData",
    "setOptions",
    "getData",
    "getOptions",
    "getSelection",
    "setSelection",
  ] as const,
  events: {
    change: {},
  },
} satisfies ElementSpec<TransferListComponent>;

export type TransferListSpec = typeof spec;
export type TransferListElementEventMap = {
  change: CustomEvent<TransferChangeEvent>;
};
export const transferListElementEventNames = Object.keys(spec.events) as (keyof TransferListElementEventMap)[];

export interface TransferListElement extends ElementInstance<TransferListSpec, TransferListComponent> {
  data: TransferListData;
  options: TransferListOptions;
  getSelection: (pane: TransferPane) => string[];
  setSelection: (pane: TransferPane, ids: readonly string[]) => TransferListComponent;
}

declare global {
  interface HTMLElementTagNameMap { "m-transfer-list": TransferListElement }
}

export const transferListElement = defineElement<TransferListComponent>(spec);

export function defineTransferList(options: DefineOptions = {}): string {
  return transferListElement.define(options);
}
