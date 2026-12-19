// src/components/transfer-list/pane.ts
//
// One labeled pane of the transfer list. The rows are Material core's
// multi-select list (`createList` with multiSelect), so keyed selection,
// pressable row buttons and the list's own semantics and styles are reused.

import { createList, type ListComponent, type ListItem } from "material/components/list";
import type { NormalizedTransferListItem } from "./config";
import type { TransferPane } from "./types";

export interface TransferPaneController {
  element: HTMLElement;
  listElement: HTMLElement | null;
  /** Replaces the rows and their selection, rebuilding the core list. */
  setItems: (
    items: NormalizedTransferListItem[],
    selected: readonly string[],
    label: string,
    disabled: boolean,
  ) => void;
  /** Updates the label without rebuilding the rows. */
  setLabel: (label: string) => void;
  /** Silent selection write onto the core list. */
  setSelected: (ids: readonly string[]) => void;
  /** Marks the pane interactive content unavailable. */
  setDisabled: (disabled: boolean) => void;
  /** Focuses the row action for a keyed item, when it exists and is enabled. */
  focusItem: (id: string) => boolean;
  /** Focuses the first enabled row action, if any. */
  focusFirst: () => boolean;
  destroy: () => void;
}

export function createPane(
  pane: TransferPane,
  idPrefix: string,
  onToggle: (pane: TransferPane, id: string) => void,
  shouldBlock: () => boolean,
): TransferPaneController {
  const labelId = `${idPrefix}-${pane}-label`;
  const element = document.createElement("div");
  element.className = "mtrl-transfer-list__pane";
  element.setAttribute("data-pane", pane);
  element.setAttribute("role", "group");
  element.setAttribute("aria-labelledby", labelId);

  const labelElement = document.createElement("h3");
  labelElement.className = "mtrl-transfer-list__label";
  labelElement.id = labelId;

  const body = document.createElement("div");
  body.className = "mtrl-transfer-list__body";

  element.append(labelElement, body);

  let list: ListComponent<ListItem> | null = null;
  let destroyed = false;

  const rows = (): HTMLElement[] =>
    Array.from(body.querySelectorAll<HTMLElement>(".mtrl-list__item"));

  const actionFor = (id: string): HTMLButtonElement | null => {
    for (const row of rows()) {
      if (row.getAttribute("data-id") !== id) continue;
      const action = row.querySelector<HTMLButtonElement>(".mtrl-list__action");
      return action && !action.disabled ? action : null;
    }
    return null;
  };

  const focusAction = (action: HTMLButtonElement | null): boolean => {
    if (!action) return false;
    action.focus({ preventScroll: true });
    return true;
  };

  const controller: TransferPaneController = {
    element,
    get listElement() {
      return list?.element ?? null;
    },
    setItems(items, selected, label, disabled) {
      if (destroyed) return;
      labelElement.textContent = label;
      if (list) {
        list.destroy();
        list = null;
      }
      body.replaceChildren();
      const mapped: ListItem[] = items.map((item) => ({
        id: item.id,
        headline: item.label,
        ...(item.supportingText !== undefined ? { supportingText: item.supportingText } : {}),
        ...(item.disabled ? { disabled: true } : {}),
      }));
      const created = createList({
        items: mapped,
        multiSelect: true,
        trackSelection: true,
        ariaLabel: label,
        initialSelection: [...selected],
      });
      created.element.classList.add("mtrl-transfer-list__list");
      list = created;
      created.on("select", (event) => {
        if (destroyed || shouldBlock()) {
          event.preventDefault();
          return;
        }
        onToggle(pane, String(event.value));
      });
      body.append(created.element);
      controller.setDisabled(disabled);
    },
    setLabel(label) {
      if (destroyed) return;
      labelElement.textContent = label;
      if (!list) return;
      const content = list.element.querySelector<HTMLElement>(".mtrl-list__content");
      (content ?? list.element).setAttribute("aria-label", label);
    },
    setSelected(ids) {
      if (destroyed || !list) return;
      list.setSelection([...ids]);
    },
    setDisabled(disabled) {
      if (destroyed) return;
      if (disabled) {
        element.setAttribute("aria-disabled", "true");
        body.setAttribute("inert", "");
      } else {
        element.removeAttribute("aria-disabled");
        body.removeAttribute("inert");
      }
    },
    focusItem(id) {
      return focusAction(actionFor(id));
    },
    focusFirst() {
      for (const row of rows()) {
        const action = row.querySelector<HTMLButtonElement>(".mtrl-list__action");
        if (action && !action.disabled) return focusAction(action);
      }
      return false;
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      list?.destroy();
      list = null;
      body.replaceChildren();
      element.remove();
    },
  };
  return controller;
}
