export interface ScrollAreaConfig {
  label: string;
  children?: readonly (Node | string)[];
}

export function createScrollArea({ label, children = [] }: ScrollAreaConfig): HTMLDivElement {
  if (!label.trim()) throw new TypeError("Scroll area requires an accessible label");

  const area = document.createElement("div");
  area.className = "mtrl-scroll-area";
  area.tabIndex = 0;
  area.setAttribute("role", "region");
  area.setAttribute("aria-label", label);
  area.append(...children);
  return area;
}
