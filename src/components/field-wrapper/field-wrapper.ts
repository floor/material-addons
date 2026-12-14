type FieldInput = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

export type FieldWrapperControl = FieldInput | { element: HTMLElement; input: FieldInput };

export interface FieldWrapperConfig {
  control: FieldWrapperControl;
  label: string;
  description?: string;
  error?: string;
}

export interface FieldWrapperComponent {
  element: HTMLDivElement;
  setDescription(text?: string): void;
  setError(text?: string): void;
  destroy(): void;
}

const tokens = (value: string | null) => value?.match(/\S+/g) ?? [];

const setAttribute = (element: HTMLElement, name: string, value: string | null) => {
  if (value === null) element.removeAttribute(name);
  else if (element.getAttribute(name) !== value) element.setAttribute(name, value);
};

const setMessage = (element: HTMLElement, text?: string) => {
  element.textContent = text ?? "";
  element.hidden = !text;
};

export function createFieldWrapper({
  control,
  label,
  description,
  error,
}: FieldWrapperConfig): FieldWrapperComponent {
  const input = "input" in control ? control.input : control;
  const root = "input" in control ? control.element : control;
  if (!label.trim()) throw new TypeError("Field wrapper requires a label");
  if (!root.contains(input) || !input.matches("input:not([type=hidden]), select, textarea")) {
    throw new TypeError("Field wrapper requires a labelable input, select or textarea");
  }

  const document = root.ownerDocument;
  const tree = root.getRootNode() as Element | Document | DocumentFragment;
  const originalId = input.getAttribute("id");
  let id: string;
  do {
    const suffix = (document.defaultView?.crypto ?? globalThis.crypto).getRandomValues(new Uint32Array(2)).join("-");
    id = `mtrl-field-${suffix}`;
  } while (["control", "description", "error"].some(part =>
    document.getElementById(`${id}-${part}`) || tree.querySelector(`#${id}-${part}`),
  ));

  const generatedId = !input.id ? `${id}-control` : undefined;
  if (generatedId) input.id = generatedId;

  const element = document.createElement("div");
  element.className = "mtrl-field-wrapper";
  const labelElement = document.createElement("label");
  labelElement.className = "mtrl-field-wrapper__label";
  labelElement.htmlFor = input.id;
  labelElement.textContent = label;
  const descriptionElement = document.createElement("p");
  descriptionElement.id = `${id}-description`;
  descriptionElement.className = "mtrl-field-wrapper__description";
  descriptionElement.hidden = true;
  const errorElement = document.createElement("p");
  errorElement.id = `${id}-error`;
  errorElement.className = "mtrl-field-wrapper__error";
  errorElement.hidden = true;

  // Insert at the current position when the control already belongs to a form.
  root.before(element);
  element.append(labelElement, root, descriptionElement, errorElement);

  const originalDescription = input.getAttribute("aria-describedby");
  const originalTokens = tokens(originalDescription).join(" ");
  let invalidBeforeError: string | null | undefined;
  let destroyed = false;

  const syncDescription = () => {
    const current = tokens(input.getAttribute("aria-describedby"));
    const caller = current.filter(value => value !== descriptionElement.id && value !== errorElement.id);
    const owned = [descriptionElement, errorElement].filter(message => !message.hidden).map(message => message.id);
    if (!owned.length && caller.length === current.length) return;
    const next = [...caller, ...owned].join(" ");
    setAttribute(input, "aria-describedby", next === originalTokens ? originalDescription : next || null);
  };
  const setDescription = (text?: string) => {
    if (destroyed) return;
    setMessage(descriptionElement, text);
    syncDescription();
  };
  const setError = (text?: string) => {
    if (destroyed) return;
    setMessage(errorElement, text);
    const invalid = input.getAttribute("aria-invalid");
    if (text) {
      if (invalidBeforeError === undefined || invalid !== "true") invalidBeforeError = invalid;
      setAttribute(input, "aria-invalid", "true");
    } else if (invalidBeforeError !== undefined) {
      if (invalid === "true") setAttribute(input, "aria-invalid", invalidBeforeError);
      invalidBeforeError = undefined;
    }
    syncDescription();
  };

  setMessage(descriptionElement, description);
  setError(error);
  return {
    element,
    setDescription,
    setError,
    destroy() {
      if (destroyed) return;
      descriptionElement.hidden = true;
      setError();
      destroyed = true;
      if (generatedId && input.id === generatedId) setAttribute(input, "id", originalId);
      if (root.parentNode === element) {
        if (element.parentNode) element.before(root);
        else root.remove();
      }
      element.remove();
    },
  };
}
