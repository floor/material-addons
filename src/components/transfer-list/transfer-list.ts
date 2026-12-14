// src/components/transfer-list/transfer-list.ts

/**
 * The transfer list: two labeled panes of keyed items, each pane a Material
 * core multi-select list, with visible move controls between them. Membership
 * is caller-controlled: activating a move control emits one change event with
 * the keyed move and the next source/target snapshots; only update/setData
 * commits that membership. Selection inside each pane is local and changes
 * independently.
 */

import { createBase, pipe, withElement, withLifecycle } from "material/core/compose";
import {
  cloneData,
  createSettings,
  getElementConfig,
  normalizeData,
  orderedSelection,
  pruneSelection,
  resolveOptions,
  transferProposal,
  type NormalizedTransferListData,
  type TransferListSettings,
} from "./config";
import { TRANSFER_LIST_EVENTS } from "./constants";
import { createPane, type TransferPaneController } from "./pane";
import type {
  TransferChangeEvent,
  TransferDirection,
  TransferListComponent,
  TransferListConfig,
  TransferListData,
  TransferListEvents,
  TransferListOptions,
  TransferPane,
} from "./types";

export type { TransferListComponent };

interface TransferListHost {
  element: HTMLElement;
}

interface FocusSnapshot {
  kind: "control" | "item";
  direction?: TransferDirection;
  pane?: TransferPane;
  id?: string;
}

interface TransferListCore {
  update: (next: { data?: TransferListData; options?: TransferListOptions }) => void;
  setData: (data: TransferListData) => void;
  setOptions: (options: TransferListOptions) => void;
  getData: () => TransferListData;
  getOptions: () => TransferListOptions;
  getSelection: (pane: TransferPane) => string[];
  setSelection: (pane: TransferPane, ids: readonly string[]) => void;
  on: <K extends keyof TransferListEvents>(event: K, handler: TransferListEvents[K]) => void;
  off: <K extends keyof TransferListEvents>(event: K, handler: TransferListEvents[K]) => void;
  destroy: () => void;
}

let instances = 0;

const withTransferListCore =
  (settings: TransferListSettings, config: TransferListConfig) =>
  (component: TransferListHost): TransferListHost & { transferList: TransferListCore } => {
    const root = component.element;
    const doc = root.ownerDocument;
    let current = settings;
    let destroyed = false;
    let sourceSelection = new Set<string>();
    let targetSelection = new Set<string>();
    const handlers = new Set<TransferListEvents["change"]>();
    const directHandlers = new Set<TransferListEvents["change"]>();
    if (config.onChange) directHandlers.add(config.onChange);
    if (config.on?.change) directHandlers.add(config.on.change);

    const idPrefix = `mtrl-transfer-list-${++instances}`;

    const blockNonTabKey = (event: KeyboardEvent): void => {
      if (!current.options.disabled) return;
      if (event.key === "Tab" || event.key === "Escape") return;
      event.preventDefault();
      event.stopPropagation();
    };
    const blockClick = (event: MouseEvent): void => {
      if (!current.options.disabled) return;
      event.preventDefault();
      event.stopPropagation();
    };

    const toggleSelection = (pane: TransferPane, id: string): void => {
      if (destroyed || current.options.disabled) return;
      const items = current.data[pane];
      const item = items.find((entry) => entry.id === id);
      if (!item || item.disabled) return;
      const selection = pane === "source" ? sourceSelection : targetSelection;
      if (selection.has(id)) selection.delete(id);
      else selection.add(id);
      syncControls();
    };

    const panes: Record<TransferPane, TransferPaneController> = {
      source: createPane("source", idPrefix, toggleSelection, () => current.options.disabled),
      target: createPane("target", idPrefix, toggleSelection, () => current.options.disabled),
    };

    const controlsHost = doc.createElement("div");
    controlsHost.className = "mtrl-transfer-list__controls";

    const makeControl = (direction: TransferDirection): HTMLButtonElement => {
      const button = doc.createElement("button");
      button.type = "button";
      button.className = "mtrl-transfer-list__control";
      button.setAttribute("data-direction", direction);
      const glyph = doc.createElement("span");
      glyph.className = "mtrl-transfer-list__glyph";
      glyph.setAttribute("aria-hidden", "true");
      glyph.textContent = direction === "to-target" ? "→" : "←";
      button.append(glyph);
      button.addEventListener("click", () => {
        if (destroyed || current.options.disabled) return;
        if (button.getAttribute("aria-disabled") === "true") return;
        requestMove(direction);
      });
      return button;
    };
    const controls: Record<TransferDirection, HTMLButtonElement> = {
      "to-target": makeControl("to-target"),
      "to-source": makeControl("to-source"),
    };
    controlsHost.append(controls["to-target"], controls["to-source"]);

    root.append(panes.source.element, controlsHost, panes.target.element);
    root.setAttribute("role", "group");
    root.addEventListener("keydown", blockNonTabKey, true);
    root.addEventListener("click", blockClick, true);

    const canMove = (direction: TransferDirection): boolean => {
      if (current.options.disabled) return false;
      const items = direction === "to-target" ? current.data.source : current.data.target;
      const selection = direction === "to-target" ? sourceSelection : targetSelection;
      return items.some((item) => !item.disabled && selection.has(item.id));
    };

    const syncControls = (): void => {
      for (const direction of ["to-target", "to-source"] as const) {
        controls[direction].setAttribute("aria-disabled", String(!canMove(direction)));
      }
    };

    const emitChange = (detail: TransferChangeEvent): void => {
      for (const handler of [...directHandlers]) {
        if (destroyed) return;
        handler(detail);
      }
      for (const handler of [...handlers]) {
        if (destroyed) return;
        handler(detail);
      }
    };

    const requestMove = (direction: TransferDirection): boolean => {
      if (destroyed || current.options.disabled) return false;
      const proposal = transferProposal(current.data, sourceSelection, targetSelection, direction);
      if (!proposal) return false;
      const detail: TransferChangeEvent = {
        direction,
        movedIds: [...proposal.movedIds],
        source: proposal.source,
        target: proposal.target,
      };
      emitChange(detail);
      return true;
    };

    const refreshChrome = (): void => {
      const options = current.options;
      root.setAttribute("aria-label", options.ariaLabel);
      root.setAttribute("aria-disabled", String(options.disabled));
      root.style.setProperty("--mtrl-transfer-list-height", `${options.height}px`);
      controls["to-target"].setAttribute("aria-label", options.moveToTargetLabel);
      controls["to-source"].setAttribute("aria-label", options.moveToSourceLabel);
      panes.source.setLabel(options.sourceLabel);
      panes.target.setLabel(options.targetLabel);
      panes.source.setDisabled(options.disabled);
      panes.target.setDisabled(options.disabled);
      syncControls();
    };

    const renderPanes = (): void => {
      const options = current.options;
      panes.source.setItems(
        current.data.source,
        orderedSelection(current.data.source, sourceSelection),
        options.sourceLabel,
        options.disabled,
      );
      panes.target.setItems(
        current.data.target,
        orderedSelection(current.data.target, targetSelection),
        options.targetLabel,
        options.disabled,
      );
    };

    const captureFocus = (): FocusSnapshot | null => {
      const scope = root.getRootNode() as Document | ShadowRoot;
      const active = scope.activeElement as HTMLElement | null;
      if (!active || !root.contains(active)) return null;
      const control = active.closest<HTMLElement>(".mtrl-transfer-list__control");
      if (control) {
        const direction = control.getAttribute("data-direction");
        if (direction === "to-target" || direction === "to-source") {
          return { kind: "control", direction };
        }
      }
      const row = active.closest<HTMLElement>(".mtrl-list__item");
      const paneElement = active.closest<HTMLElement>("[data-pane]");
      const pane = paneElement?.getAttribute("data-pane");
      const id = row?.getAttribute("data-id");
      if ((pane === "source" || pane === "target") && id) {
        return { kind: "item", pane, id };
      }
      return null;
    };

    const restoreFocus = (snapshot: FocusSnapshot | null): void => {
      if (!snapshot) return;
      if (snapshot.kind === "control" && snapshot.direction) {
        controls[snapshot.direction].focus({ preventScroll: true });
        return;
      }
      if (snapshot.kind === "item" && snapshot.pane && snapshot.id) {
        const order: TransferPane[] = snapshot.pane === "source" ? ["source", "target"] : ["target", "source"];
        for (const pane of order) {
          if (panes[pane].focusItem(snapshot.id)) return;
        }
        for (const pane of order) {
          if (panes[pane].focusFirst()) return;
        }
      }
    };

    const pruneSelections = (data: NormalizedTransferListData): void => {
      sourceSelection = pruneSelection(data.source, sourceSelection);
      targetSelection = pruneSelection(data.target, targetSelection);
    };
    pruneSelections(current.data);
    renderPanes();
    refreshChrome();

    const update = (next: { data?: TransferListData; options?: TransferListOptions }): void => {
      if (destroyed) return;
      if (next.data === undefined && next.options === undefined) return;
      const snapshot = captureFocus();
      const dataChanged = next.data !== undefined;
      if (dataChanged) {
        current = { ...current, data: normalizeData(next.data) };
        pruneSelections(current.data);
      }
      if (next.options !== undefined) {
        current = { ...current, options: resolveOptions(next.options, current.options) };
      }
      if (dataChanged) {
        renderPanes();
      } else {
        panes.source.setLabel(current.options.sourceLabel);
        panes.target.setLabel(current.options.targetLabel);
        panes.source.setDisabled(current.options.disabled);
        panes.target.setDisabled(current.options.disabled);
      }
      refreshChrome();
      restoreFocus(snapshot);
    };

    const core: TransferListCore = {
      update,
      setData(data) {
        update({ data });
      },
      setOptions(options) {
        update({ options });
      },
      getData: () => cloneData(current.data),
      getOptions: () => current.options,
      getSelection(pane) {
        const items = current.data[pane];
        const selection = pane === "source" ? sourceSelection : targetSelection;
        return orderedSelection(items, selection);
      },
      setSelection(pane, ids) {
        if (destroyed) return;
        const items = current.data[pane];
        const wanted = new Set(ids.map((id) => String(id)));
        const next = pruneSelection(items, wanted);
        if (pane === "source") sourceSelection = next;
        else targetSelection = next;
        panes[pane].setSelected(orderedSelection(items, next));
        syncControls();
      },
      on(event, handler) {
        if (event === TRANSFER_LIST_EVENTS.CHANGE) {
          handlers.add(handler as TransferListEvents["change"]);
        }
      },
      off(event, handler) {
        if (event === TRANSFER_LIST_EVENTS.CHANGE) {
          handlers.delete(handler as TransferListEvents["change"]);
        }
      },
      destroy() {
        if (destroyed) return;
        destroyed = true;
        root.removeEventListener("keydown", blockNonTabKey, true);
        root.removeEventListener("click", blockClick, true);
        handlers.clear();
        directHandlers.clear();
        panes.source.destroy();
        panes.target.destroy();
        controlsHost.remove();
        root.replaceChildren();
      },
    };

    return { ...component, transferList: core };
  };

const withAPI =
  (component: unknown) =>
  (_host: Record<string, unknown>): TransferListComponent => {
    const core = (component as { transferList: TransferListCore }).transferList;
    const element = (component as { element: HTMLElement }).element;
    // Fluent methods answer with the public API, so calls chain.
    const self = (): TransferListComponent => api;
    const api: TransferListComponent = {
      element,
      update: (next) => {
        core.update(next);
        return self();
      },
      setData: (data) => {
        core.setData(data);
        return self();
      },
      setOptions: (options) => {
        core.setOptions(options);
        return self();
      },
      getData: core.getData,
      getOptions: core.getOptions,
      getSelection: core.getSelection,
      setSelection: (pane, ids) => {
        core.setSelection(pane, ids);
        return self();
      },
      on: (event, handler) => {
        core.on(event, handler);
        return self();
      },
      off: (event, handler) => {
        core.off(event, handler);
        return self();
      },
      destroy: () => {
        core.destroy();
      },
    };
    return api;
  };

export const createTransferList = (config: TransferListConfig = {}): TransferListComponent => {
  const settings = createSettings(config);
  const built = pipe(
    createBase,
    withElement(getElementConfig(settings)),
    withLifecycle(),
    withTransferListCore(settings, config),
  )(settings as never) as TransferListHost & { transferList: TransferListCore };
  return withAPI(built)(built as unknown as Record<string, unknown>);
};

export default createTransferList;
