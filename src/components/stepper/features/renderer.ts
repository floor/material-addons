// src/components/stepper/features/renderer.ts

import { setHTML } from "material/core/dom";
import { STEPPER_CLASSES, STEPPER_ICONS, STEPPER_MODIFIERS } from "../constants";
import { canReach, type StepperSettings } from "../config";
import type { StepState, StepperComponent } from "../types";

/** What every feature after the renderer reads */
export interface Renderer {
  list: HTMLOListElement;
  live: HTMLElement;
  /** The panel body of each step, by index */
  bodies: HTMLElement[];
  /** The header button of each step, by index */
  headers: HTMLButtonElement[];
  /** The `.mtrl-stepper__panel` of each step, by index */
  panelElements: HTMLElement[];
  render: (steps: StepState[], contents?: Array<unknown>) => void;
  sync: (steps: StepState[]) => void;
  destroy: () => void;
}

/**
 * Every match of a selector in a panel, the panel's own and the content its
 * slots assigned: a form inside a slotted `<m-step>` is the panel's content.
 */
export const queryPanel = <T extends Element>(panel: HTMLElement | null, selector: string): T[] => {
  if (!panel) return [];
  const matches = Array.from(panel.querySelectorAll<T>(selector));
  for (const slot of Array.from(panel.querySelectorAll("slot"))) {
    const assigned = (slot as HTMLSlotElement).assignedElements?.({ flatten: true }) ?? [];
    for (const root of assigned) {
      if (root.matches(selector)) matches.push(root as unknown as T);
      matches.push(...Array.from(root.querySelectorAll<T>(selector)));
    }
  }
  return matches;
};

export interface StepperHost {
  element: HTMLElement;
  getClass: (name: string) => string;
  emit: (event: string, data?: unknown) => void;
}

/** The step status spoken as part of the header's name */
const statusText = (
  step: StepState,
  settings: StepperSettings,
): string => {
  if (step.error) return step.supportingText ? `, Error: ${step.supportingText}` : ", Error";
  if (step.completed) return step.editable ? ", Completed, Editable" : ", Completed";
  if (step.optional) return ", Optional";
  return "";
};

/** The supporting line under the label: the step's own text, the error copy, or the optional caption */
export const supportingTextOf = (
  step: StepState,
  settings: StepperSettings,
): string => {
  if (step.error) return step.supportingText ?? "";
  if (step.supportingText) return step.supportingText;
  if (step.optional) return settings.optionalSupportingText;
  return "";
};

/** Builds the stepper's own DOM: live region, header list, panels */
export const withRenderer = (settings: StepperSettings) => (component: StepperHost): Renderer => {
  const cls = (name: string): string => component.getClass(name);
  const element = component.element;

  element.replaceChildren();

  const live = document.createElement("div");
  live.className = cls(STEPPER_CLASSES.LIVE);
  live.setAttribute("aria-live", "polite");
  live.setAttribute("aria-atomic", "true");
  element.appendChild(live);

  // The compact read-out is always built and shown by the `hidden` attribute:
  // with no stylesheet at all, a hidden list is out of the tab order and out
  // of the accessibility tree, which CSS alone cannot promise.
  const progress = document.createElement("div");
  progress.className = cls(STEPPER_CLASSES.PROGRESS);
  progress.setAttribute("role", "progressbar");
  progress.setAttribute("aria-label", settings.ariaLabel);
  progress.setAttribute("aria-valuemin", "0");
  progress.hidden = true;
  const progressBar = document.createElement("div");
  progressBar.className = cls(STEPPER_CLASSES.PROGRESS_BAR);
  const progressFill = document.createElement("span");
  progressFill.setAttribute("aria-hidden", "true");
  progressBar.appendChild(progressFill);
  const progressLabel = document.createElement("span");
  progressLabel.className = cls(STEPPER_CLASSES.PROGRESS_LABEL);
  // The bar's aria-valuetext carries the step text; the visible copy repeats it
  progressLabel.setAttribute("aria-hidden", "true");
  progress.append(progressBar, progressLabel);
  element.appendChild(progress);

  const list = document.createElement("ol");
  list.className = cls(STEPPER_CLASSES.LIST);
  list.setAttribute("role", "list");
  element.appendChild(list);

  const bodies: HTMLElement[] = [];
  const headers: HTMLButtonElement[] = [];
  const connectors: HTMLElement[] = [];
  const panelElements: HTMLElement[] = [];
  let pendingContents: Array<unknown> = [];
  let filled: boolean[] = [];

  const stepContent = (): HTMLElement => {
    const body = document.createElement("div");
    body.className = cls(STEPPER_CLASSES.PANEL_BODY);
    bodies.push(body);
    return body;
  };

  const fillContent = (step: StepState, body: HTMLElement, content: unknown): void => {
    if (!content) return;
    if (typeof content === "string") setHTML(body, content);
    else if (typeof content === "function") (content as (panel: HTMLElement, step: StepState) => void)(body, step);
    else if (content instanceof HTMLElement || (typeof DocumentFragment !== "undefined" && content instanceof DocumentFragment)) {
      body.appendChild(content);
    }
  };

  const render = (steps: StepState[], contents: Array<unknown> = []): void => {
    list.replaceChildren();
    list.dataset.steps = String(steps.length);
    list.style.setProperty("--_stepper-gaps", String(Math.max(1, steps.length - 1)));
    bodies.length = 0;
    headers.length = 0;
    connectors.length = 0;
    panelElements.length = 0;
    pendingContents = contents.slice();
    filled = steps.map(() => false);

    steps.forEach((step, index) => {
      const item = document.createElement("li");
      item.className = cls(STEPPER_CLASSES.ITEM);
      item.setAttribute("role", "listitem");
      item.dataset.stepIndex = String(index);
      item.dataset.stepValue = step.value;

      const header = document.createElement("button");
      header.type = "button";
      header.className = cls(STEPPER_CLASSES.HEADER);
      header.id = `${element.id || cls(STEPPER_CLASSES.ROOT)}-header-${index}`;
      header.dataset.stepIndex = String(index);

      // The M3 state layer and ripple surface, as in every interactive surface
      const ripple = document.createElement("span");
      ripple.className = cls(STEPPER_CLASSES.RIPPLE);
      ripple.setAttribute("aria-hidden", "true");
      header.appendChild(ripple);

      const indicator = document.createElement("span");
      indicator.className = cls(STEPPER_CLASSES.INDICATOR);
      indicator.setAttribute("aria-hidden", "true");
      header.appendChild(indicator);

      const group = document.createElement("span");
      group.className = cls(STEPPER_CLASSES.LABEL_GROUP);
      const label = document.createElement("span");
      label.className = cls(STEPPER_CLASSES.LABEL);
      label.textContent = step.label;
      const supporting = document.createElement("span");
      supporting.className = cls(STEPPER_CLASSES.SUPPORTING_TEXT);
      supporting.id = `${header.id}-supporting`;
      group.append(label, supporting);

      const sr = document.createElement("span");
      sr.className = cls(STEPPER_CLASSES.SR_STATUS);
      group.appendChild(sr);

      header.appendChild(group);
      item.appendChild(header);

      const connector = document.createElement("div");
      connector.className = cls(STEPPER_CLASSES.CONNECTOR);
      connector.setAttribute("aria-hidden", "true");
      item.appendChild(connector);
      connectors.push(connector);

      const panel = document.createElement("section");
      panel.className = cls(STEPPER_CLASSES.PANEL);
      panel.id = `${element.id || cls(STEPPER_CLASSES.ROOT)}-panel-${index}`;
      panel.setAttribute("aria-labelledby", header.id);
      panel.setAttribute("role", "region");
      panel.hidden = true;
      panel.inert = true;

      panelElements.push(panel);
      const inner = document.createElement("div");
      inner.className = cls(STEPPER_CLASSES.PANEL_INNER);
      const body = stepContent();
      inner.appendChild(body);
      panel.appendChild(inner);
      item.appendChild(panel);

      header.setAttribute("aria-controls", panel.id);
      headers.push(header);
      list.appendChild(item);
    });
  };

  const sync = (steps: StepState[]): void => {
    const vertical = settings.orientation === "vertical";
    const auto = settings.orientation === "auto";
    element.classList.toggle(cls(STEPPER_MODIFIERS.VERTICAL), vertical);
    element.classList.toggle(cls(STEPPER_MODIFIERS.HORIZONTAL), !vertical);
    element.classList.toggle(cls(STEPPER_MODIFIERS.AUTO), auto);
    element.classList.toggle(cls(STEPPER_MODIFIERS.VALIDATING), steps.some((step) => step.validating));
    const active = steps.find((step) => step.active);
    const readout = active ? `Step ${active.index + 1} of ${steps.length}: ${active.label}` : "";
    progress.setAttribute("aria-valuemax", String(steps.length));
    progress.setAttribute("aria-valuenow", String(active ? active.index + 1 : 0));
    progress.setAttribute("aria-valuetext", readout);
    progressLabel.textContent = readout;
    progressFill.style.width = active ? `${((active.index + 1) / Math.max(steps.length, 1)) * 100}%` : "0%";
    // A bottom label is a horizontal arrangement; vertical reads it as end.
    // Under orientation: "auto", the @container query switches bottom to end below 600px.
    const labelPlacement = vertical && settings.labelPlacement === "bottom" ? "end" : settings.labelPlacement;
    element.classList.toggle(
      cls(STEPPER_MODIFIERS.LABEL_BOTTOM),
      labelPlacement === "bottom",
    );
    element.classList.toggle(
      cls(STEPPER_MODIFIERS.LABEL_END),
      labelPlacement !== "bottom",
    );
    element.classList.toggle(cls(STEPPER_MODIFIERS.DISPLAY_LABELS), settings.display === "labels");
    element.classList.toggle(cls(STEPPER_MODIFIERS.DISPLAY_PROGRESS), settings.display === "progress");
    const compactDisplay = settings.display === "progress";
    list.setAttribute("role", compactDisplay ? "presentation" : "list");
    progress.hidden = !compactDisplay;
    const off = element.getAttribute("aria-disabled") === "true";

    steps.forEach((step, index) => {
      const item = list.children[index] as HTMLElement | undefined;
      const header = headers[index];
      const connector = connectors[index];
      const panel = panelElements[index];
      const body = bodies[index];
      if (!item || !header || !panel || !body) return;

      item.setAttribute("role", compactDisplay ? "presentation" : "listitem");
      header.hidden = compactDisplay;
      if (connector) connector.hidden = compactDisplay;

      const indicator = header.querySelector(`.${cls(STEPPER_CLASSES.INDICATOR)}`) as HTMLElement;
      const supporting = header.querySelector(`.${cls(STEPPER_CLASSES.SUPPORTING_TEXT)}`) as HTMLElement;
      const sr = header.querySelector(`.${cls(STEPPER_CLASSES.SR_STATUS)}`) as HTMLElement;

      item.classList.toggle(cls(STEPPER_MODIFIERS.ACTIVE), step.active);
      item.classList.toggle(cls(STEPPER_MODIFIERS.COMPLETED), step.completed);
      item.classList.toggle(cls(STEPPER_MODIFIERS.EDITABLE), step.editable);
      item.classList.toggle(cls(STEPPER_MODIFIERS.OPTIONAL), step.optional);
      item.classList.toggle(cls(STEPPER_MODIFIERS.ERROR), step.error);
      item.classList.toggle(cls(STEPPER_MODIFIERS.DISABLED_ITEM), step.disabled);
      item.classList.toggle(cls(STEPPER_MODIFIERS.VALIDATING_ITEM), step.validating);

      if (step.active) header.setAttribute("aria-current", "step");
      else header.removeAttribute("aria-current");
      if (step.error) {
        header.setAttribute("aria-invalid", "true");
        if (supporting.textContent) header.setAttribute("aria-errormessage", supporting.id);
        else header.removeAttribute("aria-errormessage");
      } else {
        header.removeAttribute("aria-invalid");
        header.removeAttribute("aria-errormessage");
      }
      if (step.disabled) {
        header.disabled = true;
        header.setAttribute("aria-disabled", "true");
      } else {
        header.disabled = false;
        // A linear-locked step stays in the sequence but cannot be activated
        if (settings.linear && !canReach(steps, index, true)) header.setAttribute("aria-disabled", "true");
        else header.removeAttribute("aria-disabled");
      }
      // One tab stop, on the active header; a disabled stepper has none
      header.tabIndex = !off && step.active ? 0 : -1;
      if (step.validating) header.setAttribute("aria-busy", "true");
      else header.removeAttribute("aria-busy");

      const glyph = step.error
        ? settings.icons?.error ?? STEPPER_ICONS.ERROR
        : step.completed
          ? settings.icons?.check ?? STEPPER_ICONS.CHECK
          : step.icon ?? String(index + 1);
      if (glyph.trim().startsWith("<")) setHTML(indicator, glyph);
      else indicator.textContent = glyph;
      indicator.setAttribute("aria-hidden", "true");

      supporting.textContent = supportingTextOf(step, settings);
      sr.textContent = statusText(step, settings);

      if (step.active && !filled[index]) {
        filled[index] = true;
        fillContent(step, body, pendingContents[index]);
      }

      panel.hidden = !step.active;
      panel.inert = !step.active;
    });
  };

  return {
    list,
    live,
    bodies,
    headers,
    panelElements,
    render,
    sync,
    destroy: () => {
      element.replaceChildren();
    },
  };
};
