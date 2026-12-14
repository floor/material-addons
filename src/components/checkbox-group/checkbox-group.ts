import { createCheckbox } from "material/components/checkbox";

export interface CheckboxGroupOption {
  label: string;
  value: string;
  disabled?: boolean;
}

export interface CheckboxGroupConfig {
  label: string;
  name?: string;
  options: readonly CheckboxGroupOption[];
  value?: readonly string[];
  selectAllLabel?: string;
  disabled?: boolean;
  onChange?: (values: string[]) => void;
}

export interface CheckboxGroupComponent {
  element: HTMLFieldSetElement;
  getValue(): string[];
  setValue(values: readonly string[]): void;
  setDisabled(disabled: boolean): void;
  destroy(): void;
}

export function createCheckboxGroup({
  label,
  name,
  options,
  value = [],
  selectAllLabel,
  disabled = false,
  onChange,
}: CheckboxGroupConfig): CheckboxGroupComponent {
  if (new Set(options.map(option => option.value)).size !== options.length) {
    throw new RangeError("Checkbox group option values must be unique");
  }

  const element = document.createElement("fieldset");
  element.className = "mtrl-checkbox-group";
  const legend = document.createElement("legend");
  legend.textContent = label;
  element.append(legend);

  const initial = new Set(value);
  const items = options.map(option => {
    const checked = initial.has(option.value);
    const checkbox = createCheckbox({
      label: option.label,
      checked,
      disabled: Boolean(option.disabled),
      indeterminate: false,
      required: false,
      enterToggles: false,
    });
    checkbox.input.name = name ?? "";
    checkbox.input.value = option.value;
    checkbox.input.defaultChecked = checked;
    return { checkbox, value: option.value, disabled: Boolean(option.disabled) };
  });
  const selectable = items.filter(item => !item.disabled);
  const selectAll = selectAllLabel === undefined ? undefined : createCheckbox({
    label: selectAllLabel,
    checked: false,
    indeterminate: false,
    required: false,
    enterToggles: false,
  });
  if (selectAll) {
    selectAll.input.removeAttribute("name");
    element.append(selectAll.element);
  }
  element.append(...items.map(item => item.checkbox.element));

  const getValue = () => items.filter(item => item.checkbox.isChecked()).map(item => item.value);
  const syncSelectAll = () => {
    if (!selectAll) return;
    const count = selectable.filter(item => item.checkbox.isChecked()).length;
    selectAll.setValue(count > 0 && count === selectable.length);
    selectAll.setIndeterminate(count > 0 && count < selectable.length);
  };

  const setDisabled = (state: boolean) => {
    element.disabled = state;
    for (const item of items) {
      if (state || item.disabled) item.checkbox.disable();
      else item.checkbox.enable();
    }
    if (state || selectable.length === 0) selectAll?.disable();
    else selectAll?.enable();
  };

  const listeners = new AbortController();
  const { signal } = listeners;
  for (const { checkbox } of items) {
    checkbox.input.addEventListener("change", () => {
      syncSelectAll();
      onChange?.(getValue());
    }, { signal });
  }
  selectAll?.input.addEventListener("change", () => {
    const checked = selectable.some(item => !item.checkbox.isChecked());
    for (const item of selectable) item.checkbox.setValue(checked);
    syncSelectAll();
    onChange?.(getValue());
  }, { signal });

  let resetTask: ReturnType<typeof setTimeout> | undefined;
  element.ownerDocument.addEventListener("reset", event => {
    if (!items.some(item => item.checkbox.input.form === event.target)) return;
    clearTimeout(resetTask);
    // The form's default reset action runs after the reset event. Read the
    // resulting native state in a task, including when reset was canceled.
    resetTask = setTimeout(() => {
      for (const { checkbox } of items) checkbox.setValue(checkbox.isChecked());
      syncSelectAll();
    }, 0);
  }, { capture: true, signal });

  setDisabled(disabled);
  syncSelectAll();

  return {
    element,
    getValue,
    setValue(values) {
      const selected = new Set(values);
      for (const item of items) item.checkbox.setValue(selected.has(item.value));
      syncSelectAll();
    },
    setDisabled,
    destroy() {
      listeners.abort();
      clearTimeout(resetTask);
      selectAll?.destroy();
      for (const { checkbox } of items) checkbox.destroy();
      element.remove();
    },
  };
}
