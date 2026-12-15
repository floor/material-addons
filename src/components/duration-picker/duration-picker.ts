import { createFieldset } from "../fieldset";

export type DurationPickerValue = number | null;

export interface DurationPickerConfig {
  label: string;
  name?: string;
  value?: DurationPickerValue;
  max?: number;
  required?: boolean;
  disabled?: boolean;
  onChange?: (value: DurationPickerValue) => void;
}

export interface DurationPickerComponent {
  element: HTMLFieldSetElement;
  getValue(): DurationPickerValue;
  setValue(value: DurationPickerValue): void;
  setDisabled(disabled: boolean): void;
  destroy(): void;
}

const secondsPerHour = 3600;
const secondsPerMinute = 60;

export function createDurationPicker({
  label,
  name,
  value = null,
  max = Number.MAX_SAFE_INTEGER,
  required = false,
  disabled = false,
  onChange,
}: DurationPickerConfig): DurationPickerComponent {
  if (!Number.isSafeInteger(max) || max < 0) {
    throw new RangeError("Duration picker max must be a nonnegative safe integer");
  }

  function parts(total: DurationPickerValue): [string, string, string] {
    if (total === null) return ["", "", ""];
    if (!Number.isSafeInteger(total) || total < 0 || total > max) {
      throw new RangeError("Duration picker value must be within its total-seconds bounds or null");
    }
    const remaining = total % secondsPerHour;
    return [String((total - remaining) / secondsPerHour),
      String(Math.floor(remaining / secondsPerMinute)), String(remaining % secondsPerMinute)];
  }

  const initial = parts(value);
  const doc = document;
  const row = doc.createElement("div");
  row.className = "mtrl-duration-picker__row";

  function addPart(label: string, maximum: number, initial: string) {
    const field = doc.createElement("label");
    field.textContent = label;
    const input = doc.createElement("input");
    input.type = "number";
    input.dir = "ltr";
    input.inputMode = "numeric";
    input.autocomplete = "off";
    input.min = "0";
    input.max = String(maximum);
    input.step = "1";
    input.defaultValue = initial;
    field.append(input);
    row.append(field);
    return input;
  }

  const hours = addPart("Hours", Math.floor(max / secondsPerHour), initial[0]);
  const minutes = addPart("Minutes", 59, initial[1]);
  const seconds = addPart("Seconds", 59, initial[2]);
  const inputs = [hours, minutes, seconds];
  const submission = doc.createElement("input");
  submission.type = "hidden";
  if (name) submission.name = name;
  const fieldset = createFieldset({ legend: label, disabled, children: [row, submission] });
  const { element } = fieldset;
  element.classList.add("mtrl-duration-picker");

  function read(): { value: DurationPickerValue; error?: [HTMLInputElement, string] } {
    const empty = inputs.find(input => input.value === "");
    if (inputs.every(input => input.value === "" && !input.validity.badInput)) {
      return required ? { value: null, error: [hours, "Enter a duration."] } : { value: null };
    }
    if (inputs.some(({ validity }) => validity.badInput || validity.rangeUnderflow
        || validity.rangeOverflow || validity.stepMismatch)) {
      return { value: null };
    }
    const fractional = inputs.find(input => input.value && !Number.isSafeInteger(input.valueAsNumber));
    if (fractional) return { value: null, error: [fractional, "Enter a whole number."] };
    if (empty) {
      return { value: null, error: [empty, "Enter all three parts of the duration. Use zero for unused units."] };
    }
    const total = hours.valueAsNumber * secondsPerHour
      + minutes.valueAsNumber * secondsPerMinute + seconds.valueAsNumber;
    if (!Number.isSafeInteger(total) || total > max) {
      return { value: null, error: [hours, `Enter a duration of at most ${max} seconds.`] };
    }
    return { value: total };
  }

  let current: DurationPickerValue = null;
  function sync(userEdit = false) {
    const state = read();
    const previous = current;
    current = state.value;
    for (const input of inputs) input.setCustomValidity("");
    if (state.error) {
      const [input, message] = state.error;
      input.setCustomValidity(message);
    }
    submission.value = current === null ? "" : String(current);
    submission.disabled = current === null;

    if (userEdit && previous !== current) onChange?.(current);
  }

  const events = new AbortController();
  const options = { signal: events.signal };
  row.addEventListener("input", () => { if (!hours.matches(":disabled")) sync(true); }, options);

  const pendingResets = new Set<number>();
  doc.addEventListener("reset", event => {
    if (hours.form !== event.target) return;
    // Read the native defaults only after the reset action and its listeners finish.
    const timer = window.setTimeout(() => {
      pendingResets.delete(timer);
      if (!event.defaultPrevented && hours.form === event.target) sync();
    }, 0);
    pendingResets.add(timer);
  }, { ...options, capture: true });

  sync();
  return {
    element,
    getValue: () => read().value,
    setValue(next) {
      const [h, m, s] = parts(next);
      hours.value = h;
      minutes.value = m;
      seconds.value = s;
      sync();
    },
    setDisabled(next) {
      element.disabled = next;
    },
    destroy() {
      events.abort();
      pendingResets.forEach(timer => window.clearTimeout(timer));
      pendingResets.clear();
      row.remove();
      submission.remove();
      fieldset.destroy();
    },
  };
}
