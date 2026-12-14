export interface OtpFieldConfig {
  label: string;
  name?: string;
  length?: number;
  value?: string;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
}

export interface OtpFieldComponent {
  element: HTMLDivElement;
  input: HTMLInputElement;
  getValue(): string;
  setValue(value: string): void;
  destroy(): void;
}

export function createOtpField({
  label,
  name,
  length = 6,
  value = "",
  required = false,
  disabled = false,
  readOnly = false,
}: OtpFieldConfig): OtpFieldComponent {
  if (!label.trim()) throw new TypeError("OTP field requires a label");
  if (!Number.isInteger(length) || length < 1 || length > 12) {
    throw new RangeError("OTP field length must be an integer from 1 to 12");
  }

  const element = document.createElement("div");
  element.className = "mtrl-otp-field";
  const labelElement = document.createElement("label");
  labelElement.className = "mtrl-otp-field__label";
  const title = document.createElement("span");
  title.className = "mtrl-otp-field__title";
  title.textContent = label;
  const control = document.createElement("span");
  control.className = "mtrl-otp-field__control";
  control.style.setProperty("--mtrl-otp-field-length", String(length));

  const slots = document.createElement("span");
  slots.className = "mtrl-otp-field__slots";
  slots.setAttribute("aria-hidden", "true");
  for (let index = 0; index < length; index++) {
    slots.append(document.createElement("span"));
  }

  const hint = document.createElement("p");
  hint.className = "mtrl-otp-field__hint";
  hint.id = `mtrl-otp-hint-${crypto.getRandomValues(new Uint32Array(2)).join("-")}`;
  hint.textContent = length === 1 ? "Enter 1 digit." : `Enter ${length} digits.`;

  const input = document.createElement("input");
  input.className = "mtrl-otp-field__input";
  input.type = "text";
  input.dir = "ltr";
  input.inputMode = "numeric";
  input.autocomplete = "one-time-code";
  input.spellcheck = false;
  input.pattern = `[0-9]{${length}}`;
  input.defaultValue = value;
  input.required = required;
  input.disabled = disabled;
  input.readOnly = readOnly;
  if (name !== undefined) input.name = name;
  input.setAttribute("aria-describedby", hint.id);

  control.append(slots, input);
  labelElement.append(title, control);
  element.append(labelElement, hint);

  return {
    element,
    input,
    getValue: () => input.value,
    setValue(value) {
      input.value = value;
    },
    destroy() {
      element.remove();
    },
  };
}
