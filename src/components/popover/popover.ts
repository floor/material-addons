import { observeAnchoredSurface, positionAnchoredSurface, type FloatingPlacement } from "./position";

export type PopoverPlacement = FloatingPlacement;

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
    if (isOpen()) positionAnchoredSurface(trigger, element, placement);
  };

  let stopObserving: (() => void) | undefined;
  const stopPositioning = () => {
    stopObserving?.();
    stopObserving = undefined;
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
    stopObserving = observeAnchoredSurface(trigger, element, position);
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
