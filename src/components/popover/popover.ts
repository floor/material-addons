export type PopoverPlacement = "bottom-start" | "bottom-end" | "top-start" | "top-end";

export interface PopoverConfig {
  /** An accessible button that invokes the surface. */
  trigger: HTMLButtonElement;
  label: string;
  content: Node;
  placement?: PopoverPlacement;
}

export interface PopoverComponent {
  element: HTMLDivElement;
  open(): void;
  close(): void;
  isOpen(): boolean;
  destroy(): void;
}

const GAP = 8;
const MARGIN = 8;
const TRIGGER_ATTRIBUTES = ["type", "popovertarget", "popovertargetaction", "aria-haspopup", "aria-controls", "aria-expanded"];
let nextId = 0;

export function createPopover({ trigger, label, content, placement = "bottom-start" }: PopoverConfig): PopoverComponent {
  const document = trigger.ownerDocument;
  const view = document.defaultView!;
  const element = document.createElement("div");
  const originalAttributes = TRIGGER_ATTRIBUTES.map(name => [name, trigger.getAttribute(name)] as const);
  const originalTargetId = trigger.getAttribute("popovertarget");
  const originalTarget = trigger.popoverTargetElement;
  const listeners = new AbortController();
  const isOpen = () => element.matches(":popover-open");
  let openListeners: AbortController | undefined;

  const root = trigger.getRootNode();
  const shadowRoot = root instanceof view.ShadowRoot ? root : null;
  do {
    element.id = `mtrl-popover-${++nextId}`;
  } while (document.getElementById(element.id) || shadowRoot?.getElementById(element.id));
  element.className = "mtrl-popover";
  element.popover = "auto";
  element.tabIndex = -1;
  element.autofocus = true;
  element.setAttribute("role", "dialog");
  element.setAttribute("aria-label", label);
  element.append(content);
  trigger.type = "button";
  trigger.setAttribute("popovertarget", element.id);
  trigger.setAttribute("popovertargetaction", "toggle");
  trigger.setAttribute("aria-haspopup", "dialog");
  trigger.setAttribute("aria-controls", element.id);
  trigger.setAttribute("aria-expanded", "false");

  const mount = () => {
    if (trigger.nextSibling !== element) trigger.after(element);
  };
  mount();

  const position = () => {
    if (!isOpen()) return;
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

    const below = Math.min(maxY, Math.max(minY, anchor.bottom + GAP));
    const above = Math.min(maxY, Math.max(minY, anchor.top - GAP));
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
  };

  const observer = new view.ResizeObserver(position);
  const stopPositioning = () => {
    openListeners?.abort();
    openListeners = undefined;
    observer.disconnect();
  };

  trigger.addEventListener("click", event => {
    if (event.defaultPrevented || isOpen()) return;
    mount();
    // Some browsers leave focus unchanged when a pointer activates a button.
    trigger.focus({ preventScroll: true });
  }, { signal: listeners.signal });

  element.addEventListener("toggle", () => {
    const open = isOpen();
    trigger.setAttribute("aria-expanded", String(open));
    stopPositioning();
    if (!open) return;

    position();
    observer.observe(trigger);
    observer.observe(element);
    openListeners = new AbortController();
    const capture = { signal: openListeners.signal, capture: true };
    const root = trigger.getRootNode();
    if (root !== document) root.addEventListener("scroll", position, capture);
    view.addEventListener("scroll", position, capture);
    view.addEventListener("resize", position, capture);
    view.visualViewport?.addEventListener("scroll", position, capture);
    view.visualViewport?.addEventListener("resize", position, capture);
  }, { signal: listeners.signal });

  const close = () => {
    if (isOpen()) element.hidePopover();
  };

  return {
    element,
    open() {
      if (listeners.signal.aborted || !trigger.isConnected || trigger.matches(":disabled") || isOpen()) return;
      mount();
      trigger.focus({ preventScroll: true });
      // Older versions of the DOM types omit the optional native invoker.
      (element.showPopover as (options: { source: HTMLElement }) => void)({ source: trigger });
      position();
    },
    close,
    isOpen,
    destroy() {
      if (listeners.signal.aborted) return;
      close();
      stopPositioning();
      listeners.abort();
      element.remove();
      for (const [name, value] of originalAttributes) {
        if (value === null) trigger.removeAttribute(name);
        else trigger.setAttribute(name, value);
      }
      if (originalTarget && originalTargetId === "") trigger.popoverTargetElement = originalTarget;
    },
  };
}
