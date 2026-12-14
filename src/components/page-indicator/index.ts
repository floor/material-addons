export interface PageIndicatorConfig {
  label: string;
  current: number;
  total: number;
}

export interface PageIndicatorComponent {
  element: HTMLSpanElement;
  setPosition(current: number, total?: number): void;
}

const MAX_DOTS = 7;

export function createPageIndicator({ label, current, total }: PageIndicatorConfig): PageIndicatorComponent {
  if (!label.trim()) throw new TypeError("Page indicator requires an accessible label");

  const element = document.createElement("span");
  element.className = "mtrl-page-indicator";
  element.setAttribute("role", "status");
  element.setAttribute("aria-label", label);
  const position = document.createElement("span");
  const dots = document.createElement("span");
  dots.className = "mtrl-page-indicator__dots";
  dots.setAttribute("aria-hidden", "true");
  element.append(dots, position);

  const setPosition = (next: number, count = total) => {
    if (!Number.isSafeInteger(next) || !Number.isSafeInteger(count) || next < 1 || next > count) {
      throw new RangeError("Page indicator requires a position from 1 through the total page count");
    }
    total = count;
    const text = `Page ${next} of ${count}`;
    if (position.textContent === text) return;
    position.textContent = text;
    dots.hidden = count > MAX_DOTS;
    dots.replaceChildren(...Array.from({ length: dots.hidden ? 0 : count }, (_, index) => {
      const dot = document.createElement("span");
      dot.className = "mtrl-page-indicator__dot";
      if (index + 1 === next) dot.dataset.current = "";
      return dot;
    }));
  };

  setPosition(current);
  return { element, setPosition };
}
