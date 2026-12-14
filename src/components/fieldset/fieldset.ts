export interface FieldsetConfig {
  legend: string;
  description?: string;
  disabled?: boolean;
  children?: readonly Node[];
}

export interface FieldsetComponent {
  element: HTMLFieldSetElement;
  destroy(): void;
}

export function createFieldset({
  legend,
  description,
  disabled = false,
  children = [],
}: FieldsetConfig): FieldsetComponent {
  if (!legend.trim()) throw new TypeError("Fieldset requires a non-empty legend");

  const element = document.createElement("fieldset");
  element.className = "mtrl-fieldset";
  element.disabled = disabled;

  const title = document.createElement("legend");
  title.className = "mtrl-fieldset__legend";
  title.textContent = legend;
  element.append(title);

  let details: HTMLParagraphElement | undefined;
  if (description) {
    details = document.createElement("p");
    details.className = "mtrl-fieldset__description";
    details.id = `mtrl-fieldset-description-${crypto.getRandomValues(new Uint32Array(2)).join("-")}`;
    details.textContent = description;
    element.setAttribute("aria-describedby", details.id);
    element.append(details);
  }
  element.append(...children);
  const descriptionId = details?.id;

  let destroyed = false;
  return {
    element,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      title.remove();
      if (details) {
        const ids = element.getAttribute("aria-describedby")?.match(/\S+/g) ?? [];
        const remaining = ids.filter(id => id !== descriptionId);
        if (remaining.length !== ids.length) {
          if (remaining.length) element.setAttribute("aria-describedby", remaining.join(" "));
          else element.removeAttribute("aria-describedby");
        }
        details.remove();
      }

      // Unwrap live controls in place so their form and DOM order are preserved.
      if (element.parentNode) element.replaceWith(...element.childNodes);
      else element.replaceChildren();
    },
  };
}
