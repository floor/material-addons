import { createIconButton, type IconButtonComponent } from "material/components/icon-button";
import { createTextField } from "material/components/text-field";

export type NumberFieldValue = number | null;
export type NumberFieldEvent = "input" | "change";
type ValueListener = (value: NumberFieldValue) => void;

export interface NumberFieldConfig {
  label: string;
  name?: string;
  value?: NumberFieldValue;
  min?: number;
  max?: number;
  step?: number;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
}

export interface NumberFieldComponent {
  element: HTMLElement;
  getValue(): NumberFieldValue;
  setValue(value: NumberFieldValue): void;
  enable(): void;
  disable(): void;
  isDisabled(): boolean;
  setReadOnly(readOnly: boolean): void;
  on(event: NumberFieldEvent, listener: ValueListener): void;
  off(event: NumberFieldEvent, listener: ValueListener): void;
  destroy(): void;
}

const REMOVE = '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 11h14v2H5z"/></svg>';
const ADD = '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 11h6V5h2v6h6v2h-6v6h-2v-6H5z"/></svg>';

const valueString = (value: NumberFieldValue): string => {
  if (value === null) return "";
  if (!Number.isFinite(value)) throw new TypeError("Number field values must be finite numbers or null");
  return String(value);
};

/** A Material text field with native numeric semantics and separate step buttons. */
export function createNumberField(config: NumberFieldConfig): NumberFieldComponent {
  const { label, name, value = null, min, max, step = 1, required, disabled, readOnly } = config;
  const initialValue = valueString(value);
  if (!Number.isFinite(step) || step <= 0) throw new RangeError("Number field step must be positive and finite");
  if ((min !== undefined && !Number.isFinite(min)) || (max !== undefined && !Number.isFinite(max))) {
    throw new RangeError("Number field bounds must be finite");
  }
  if (min !== undefined && max !== undefined && min > max) throw new RangeError("Number field min must not exceed max");

  const field = createTextField({
    type: "number", inputMode: "decimal", label, name, value: initialValue,
    required, disabled, readonly: readOnly, class: "mtrl-number-field__field",
  });
  const input = field.input as HTMLInputElement;
  if (min !== undefined) input.min = String(min);
  if (max !== undefined) input.max = String(max);
  input.step = String(step);

  // Use the browser's decimal step algorithm on a detached input so asking
  // whether a step is possible leaves the current edit and caret alone.
  const probe = input.cloneNode() as HTMLInputElement;
  probe.disabled = false;
  probe.readOnly = false;
  const getValue = () => {
    const number = input.valueAsNumber;
    return Number.isFinite(number) ? number : null;
  };
  const nextValue = (direction: 1 | -1): string | null => {
    probe.value = input.value || "0";
    if (direction === 1) probe.stepUp();
    else probe.stepDown();
    const candidate = probe.valueAsNumber;
    return Number.isFinite(candidate) && probe.validity.valid && candidate !== getValue() ? probe.value : null;
  };

  const decrement = createIconButton({
    ariaLabel: `Decrease ${label}`, icon: REMOVE, type: "button", class: "mtrl-number-field__step",
  });
  const increment = createIconButton({
    ariaLabel: `Increase ${label}`, icon: ADD, type: "button", class: "mtrl-number-field__step",
  });
  const controls = document.createElement("div");
  controls.className = "mtrl-number-field__controls";
  controls.append(decrement.element, increment.element);
  const element = document.createElement("div");
  element.className = "mtrl-number-field";
  element.append(field.element, controls);

  const listeners = { input: new Set<ValueListener>(), change: new Set<ValueListener>() };
  const lifetime = new AbortController();
  const options = { signal: lifetime.signal };
  const updateButton = (button: IconButtonComponent, direction: 1 | -1) => {
    const locked = input.disabled || input.readOnly;
    if (locked) button.disabled.disable();
    else button.disabled.enable();
    button.element.setAttribute("aria-disabled", String(locked || nextValue(direction) === null));
  };
  const updateButtons = () => {
    updateButton(decrement, -1);
    updateButton(increment, 1);
  };
  const edit = (direction: 1 | -1) => {
    if (input.readOnly || input.matches(":disabled")) return;
    const next = nextValue(direction);
    if (next === null) return;
    field.setValue(next);
    input.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const notify = (event: NumberFieldEvent) => {
    updateButtons();
    const value = getValue();
    for (const listener of listeners[event]) listener(value);
  };

  field.on("input", () => notify("input"));
  field.on("change", () => notify("change"));
  decrement.element.addEventListener("click", () => edit(-1), options);
  increment.element.addEventListener("click", () => edit(1), options);
  input.addEventListener("keydown", event => {
    if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey || input.readOnly || input.matches(":disabled")) return;
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    edit(event.key === "ArrowUp" ? 1 : -1);
  }, options);
  // Native resets restore the input's default value without firing input or change.
  input.ownerDocument.addEventListener("reset", event => {
    if (event.target !== input.form) return;
    // The browser applies a trusted reset after the event listeners finish.
    requestAnimationFrame(() => {
      if (lifetime.signal.aborted || event.defaultPrevented) return;
      field.updatePositions();
      updateButtons();
    });
  }, { ...options, capture: true });
  updateButtons();

  return {
    element,
    getValue,
    setValue(value) { field.setValue(valueString(value)); updateButtons(); },
    enable() { field.enable(); updateButtons(); },
    disable() { field.disable(); updateButtons(); },
    isDisabled: () => input.matches(":disabled"),
    setReadOnly(readOnly) { input.readOnly = readOnly; updateButtons(); },
    on(event, listener) { listeners[event].add(listener); },
    off(event, listener) { listeners[event].delete(listener); },
    destroy() {
      if (lifetime.signal.aborted) return;
      lifetime.abort();
      listeners.input.clear();
      listeners.change.clear();
      decrement.lifecycle.destroy();
      increment.lifecycle.destroy();
      field.destroy();
      element.remove();
    },
  };
}
