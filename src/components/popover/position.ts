export type FloatingPlacement = "bottom-start" | "bottom-end" | "top-start" | "top-end";

const MARGIN = 8;

export function positionAnchoredSurface(
  trigger: HTMLElement,
  element: HTMLElement,
  placement: FloatingPlacement = "bottom-start",
  gap = 8,
): void {
  const document = trigger.ownerDocument;
  const view = document.defaultView!;
  const viewport = view.visualViewport;
  const minX = (viewport?.offsetLeft ?? 0) + MARGIN;
  const minY = (viewport?.offsetTop ?? 0) + MARGIN;
  const maxX = minX + Math.max(0, (viewport?.width ?? document.documentElement.clientWidth) - MARGIN * 2);
  const maxY = minY + Math.max(0, (viewport?.height ?? document.documentElement.clientHeight) - MARGIN * 2);
  const anchor = trigger.getBoundingClientRect();
  const rtl = view.getComputedStyle(trigger).direction === "rtl";
  const alignRight = rtl === placement.endsWith("-start");

  element.dir = rtl ? "rtl" : "ltr";
  element.style.maxWidth = `${maxX - minX}px`;

  const below = Math.min(maxY, Math.max(minY, anchor.bottom + gap));
  const above = Math.min(maxY, Math.max(minY, anchor.top - gap));
  const belowSpace = maxY - below;
  const aboveSpace = above - minY;
  const height = element.scrollHeight + element.offsetHeight - element.clientHeight;
  const preferBelow = placement.startsWith("bottom");
  const preferredSpace = preferBelow ? belowSpace : aboveSpace;
  const oppositeSpace = preferBelow ? aboveSpace : belowSpace;
  const useBelow = height <= preferredSpace || preferredSpace >= oppositeSpace ? preferBelow : !preferBelow;
  element.style.maxHeight = `${useBelow ? belowSpace : aboveSpace}px`;

  const width = element.getBoundingClientRect().width;
  const left = alignRight ? anchor.right - width : anchor.left;
  element.style.left = `${Math.max(minX, Math.min(left, maxX - width))}px`;
  element.style.top = `${useBelow ? below : above - element.getBoundingClientRect().height}px`;
}

export function observeAnchoredSurface(
  trigger: HTMLElement,
  element: HTMLElement,
  position: () => void,
): () => void {
  const document = trigger.ownerDocument;
  const view = document.defaultView!;
  const observer = new view.ResizeObserver(position);
  observer.observe(trigger);
  observer.observe(element);
  const listeners = new AbortController();
  const capture = { signal: listeners.signal, capture: true };
  const root = trigger.getRootNode();
  if (root !== document) root.addEventListener("scroll", position, capture);
  view.addEventListener("scroll", position, capture);
  view.addEventListener("resize", position, capture);
  view.visualViewport?.addEventListener("scroll", position, capture);
  view.visualViewport?.addEventListener("resize", position, capture);

  return () => {
    listeners.abort();
    observer.disconnect();
  };
}
