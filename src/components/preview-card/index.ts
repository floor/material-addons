import { observeAnchoredSurface, positionAnchoredSurface } from "../popover/position";

export interface PreviewCardConfig {
  trigger: HTMLAnchorElement;
  title?: string;
  description: string;
}

export interface PreviewCardComponent {
  element: HTMLDivElement;
  destroy(): void;
}

// Allow a diagonal pointer move between the link and the preview.
const POINTER_GRACE_MS = 180;
let nextId = 0;
const tokens = (value: string | null): string[] => value?.match(/\S+/g) ?? [];

export function createPreviewCard({ trigger, title, description }: PreviewCardConfig): PreviewCardComponent {
  if (!trigger.hasAttribute("href")) throw new TypeError("Preview card requires a link with an href");
  if (!description.trim()) throw new TypeError("Preview card requires a description");

  const document = trigger.ownerDocument;
  const view = document.defaultView!;
  const element = document.createElement("div");
  const descriptionAttribute = "aria-describedby";
  const originalDescription = trigger.getAttribute(descriptionAttribute);
  const originalTokens = tokens(originalDescription).join(" ");
  const root = trigger.getRootNode();
  do {
    element.id = `mtrl-preview-card-${++nextId}`;
  } while (document.getElementById(element.id) || root instanceof view.ShadowRoot && root.getElementById(element.id));

  element.className = "mtrl-preview-card";
  element.popover = "manual";
  element.setAttribute("role", "tooltip");
  if (title) {
    const heading = document.createElement("div");
    heading.className = "mtrl-preview-card__title";
    heading.textContent = title;
    element.append(heading);
  }
  const text = document.createElement("div");
  text.textContent = description;
  element.append(text);
  trigger.after(element);
  trigger.setAttribute(descriptionAttribute, [...tokens(originalDescription), element.id].join(" "));

  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  let linkHovered = false;
  let previewHovered = false;
  let focused = false;
  let dismissed = false;
  let closeTimer: number | undefined;
  let stopObserving: (() => void) | undefined;
  let escapeListener: AbortController | undefined;

  const isOpen = () => element.matches(":popover-open");
  const position = () => {
    if (isOpen()) positionAnchoredSurface(trigger, element, "bottom-start", 0);
  };
  const cancelClose = () => view.clearTimeout(closeTimer);
  const anchorVisibility = new view.IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) dismiss();
  });
  const close = () => {
    cancelClose();
    stopObserving?.();
    anchorVisibility.disconnect();
    escapeListener?.abort();
    stopObserving = undefined;
    escapeListener = undefined;
    if (isOpen()) element.hidePopover();
  };
  const dismiss = () => {
    dismissed = linkHovered || focused;
    previewHovered = false;
    close();
  };
  const closeWhenIdle = () => {
    if (linkHovered || previewHovered || focused) return;
    dismissed = false;
    close();
  };
  const scheduleClose = () => {
    cancelClose();
    if (dismissed) {
      closeWhenIdle();
      return;
    }
    closeTimer = view.setTimeout(closeWhenIdle, POINTER_GRACE_MS);
  };
  const open = () => {
    cancelClose();
    if (dismissed || isOpen() || !trigger.isConnected) return;
    if (trigger.nextSibling !== element) trigger.after(element);
    element.showPopover();
    position();
    stopObserving = observeAnchoredSurface(trigger, element, position);
    anchorVisibility.observe(trigger);
    escapeListener = new AbortController();
    document.addEventListener("keydown", event => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      dismiss();
    }, { capture: true, signal: escapeListener.signal });
  };

  trigger.addEventListener("pointerenter", event => {
    if (event.pointerType === "touch") return;
    linkHovered = true;
    open();
  }, options);
  trigger.addEventListener("pointerleave", () => {
    linkHovered = false;
    scheduleClose();
  }, options);
  element.addEventListener("pointerenter", () => {
    previewHovered = true;
    cancelClose();
  }, options);
  element.addEventListener("pointerleave", () => {
    previewHovered = false;
    scheduleClose();
  }, options);
  trigger.addEventListener("click", dismiss, options);
  trigger.addEventListener("focus", () => {
    focused = true;
    open();
  }, options);
  trigger.addEventListener("blur", () => {
    focused = false;
    closeWhenIdle();
  }, options);
  if (trigger.matches(":focus")) {
    focused = true;
    open();
  }

  return {
    element,
    destroy() {
      if (listeners.signal.aborted) return;
      listeners.abort();
      close();
      element.remove();
      const current = tokens(trigger.getAttribute(descriptionAttribute));
      if (!current.includes(element.id)) return;
      const remaining = current.filter(id => id !== element.id).join(" ");
      const restored = remaining === originalTokens ? originalDescription : remaining || null;
      if (restored === null) trigger.removeAttribute(descriptionAttribute);
      else trigger.setAttribute(descriptionAttribute, restored);
    },
  };
}
