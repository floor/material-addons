import { createMenu, type MenuDivider, type MenuItem } from "material/components/menu";

export type ContextMenuItem = Pick<MenuItem, "id" | "text" | "disabled" | "icon" | "shortcut"> | MenuDivider;

export interface ContextMenuConfig {
  /** Give the trigger or a child a tab stop so keyboard users can reach it. */
  trigger: HTMLElement;
  items: readonly ContextMenuItem[];
  ariaLabel?: string;
  onSelect?: (id: string) => void;
}

export interface ContextMenuComponent {
  element: HTMLElement;
  /** Opens beside the trigger, for a visible action button or another control. */
  open(): void;
  close(): void;
  destroy(): void;
}

const TRIGGER_CLASS = "mtrl-context-menu-trigger";
const LONG_PRESS_DELAY = 500;
const TOUCH_SLOP = 10;
const VIEWPORT_MARGIN = 8;
const EDITABLE = "input, textarea, select, [role='textbox']";
const MENU_ARIA = ["aria-haspopup", "aria-expanded", "aria-controls"];

interface Anchor {
  x: number;
  top: number;
  bottom: number;
}

const fit = (preferred: number, alternate: number, size: number, viewport: number): number => {
  const max = viewport - VIEWPORT_MARGIN - size;
  if (preferred >= VIEWPORT_MARGIN && preferred <= max) return preferred;
  if (alternate >= VIEWPORT_MARGIN && alternate <= max) return alternate;
  return Math.max(VIEWPORT_MARGIN, Math.min(preferred, max));
};

/** Adds a Material menu to one opted-in trigger. The menu mounts itself when opened. */
export function createContextMenu({ trigger, items, ariaLabel, onSelect }: ContextMenuConfig): ContextMenuComponent {
  const document = trigger.ownerDocument;
  const view = document.defaultView!;
  const signal = new AbortController();
  const listeners = { signal: signal.signal };
  const capture = { ...listeners, capture: true };
  const originalAria = MENU_ARIA.map(name => [name, trigger.getAttribute(name)] as const);
  const hadTriggerClass = trigger.classList.contains(TRIGGER_CLASS);
  let anchor: Anchor = { x: 0, top: 0, bottom: 0 };
  let focusTarget = trigger;
  let press: { id: number; x: number; y: number; timer: number } | undefined;
  let lastPointerType = "";
  let suppressClick = false;

  const restoreFocus = () => {
    const target = focusTarget.isConnected ? focusTarget : trigger;
    if (target.isConnected) target.focus({ preventScroll: true });
  };
  const opener = { element: trigger, focus: () => { if (!menu.isOpen()) restoreFocus(); } };
  const menu = createMenu({
    opener,
    items: [...items],
    ariaLabel,
    class: "mtrl-context-menu",
    layer: "top",
    manualOpen: true,
    closeOnSelect: true,
    closeOnClickOutside: true,
    closeOnEscape: true,
    on: { select: ({ itemId }) => onSelect?.(itemId) },
  });
  if (originalAria[0][1] === null) trigger.setAttribute("aria-haspopup", "menu");
  trigger.classList.add(TRIGGER_CLASS);

  const position = () => {
    if (!menu.isOpen()) return;
    const { offsetWidth: width, offsetHeight: height } = menu.element;
    const rtl = view.getComputedStyle(trigger).direction === "rtl";
    const start = rtl ? anchor.x - width : anchor.x;
    const end = rtl ? anchor.x : anchor.x - width;
    const left = fit(start, end, width, document.documentElement.clientWidth);
    const top = fit(anchor.bottom, anchor.top - height, height, document.documentElement.clientHeight);
    menu.element.style.setProperty("--mtrl-context-menu-left", `${left}px`);
    menu.element.style.setProperty("--mtrl-context-menu-top", `${top}px`);
  };
  const observer = new ResizeObserver(position);
  observer.observe(menu.element);

  const cancelPress = () => {
    if (press) view.clearTimeout(press.timer);
    press = undefined;
  };
  const activeElement = () => {
    const root = trigger.getRootNode();
    return "activeElement" in root ? (root as Document | ShadowRoot).activeElement : null;
  };
  const pointerFocus = (target: HTMLElement) => {
    const control = target.closest<HTMLElement>("button, a[href], [tabindex]");
    if (control && trigger.contains(control) && !control.matches(":disabled")) return control;
    const active = activeElement();
    return active instanceof HTMLElement && trigger.contains(active) ? active : trigger;
  };
  const targetOf = (event: Event): HTMLElement | undefined => {
    if (event.defaultPrevented) return undefined;
    const path = event.composedPath();
    const target = path.find(node => node instanceof HTMLElement);
    const scope = path.slice(0, path.indexOf(trigger) + 1);
    if (target?.isContentEditable || scope.some(node => node instanceof Element && node.matches(EDITABLE))) return undefined;
    return target;
  };
  const openAt = (next: Anchor, focus: HTMLElement, event?: Event, via: "keyboard" | "mouse" = "keyboard") => {
    if (signal.signal.aborted || !trigger.isConnected) return;
    if (menu.isOpen()) menu.close(event, false);
    anchor = next;
    focusTarget = focus;
    menu.element.inert = false;
    menu.open(event, via);
    position();
  };
  const openBeside = (target: HTMLElement, focus: HTMLElement, event?: Event) => {
    const rect = target.getBoundingClientRect();
    const x = view.getComputedStyle(trigger).direction === "rtl" ? rect.right : rect.left;
    openAt({ x, top: rect.top, bottom: rect.bottom }, focus, event);
  };

  trigger.addEventListener("contextmenu", event => {
    const target = targetOf(event);
    if (!target) {
      menu.close(event, false);
      return;
    }
    event.preventDefault();
    const pointerType = event instanceof PointerEvent ? event.pointerType : lastPointerType;
    // The timer owns touch so a native event cannot reopen a cancelled press.
    if (pointerType === "touch" || press || suppressClick) return;
    if (event.button === 0 && event.clientX === 0 && event.clientY === 0) {
      if (!menu.isOpen()) openBeside(target, target, event);
      return;
    }
    openAt({ x: event.clientX, top: event.clientY, bottom: event.clientY }, pointerFocus(target), event, "mouse");
  }, listeners);

  trigger.addEventListener("keydown", event => {
    if (event.isComposing || (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10"))) return;
    const target = targetOf(event);
    if (!target) return;
    event.preventDefault();
    cancelPress();
    if (!event.repeat) openBeside(target, target, event);
  }, listeners);

  trigger.addEventListener("pointerdown", event => {
    if (event.pointerType !== "touch" || !event.isPrimary) return;
    const target = targetOf(event);
    if (!target) return;
    const { pointerId: id, clientX: x, clientY: y } = event;
    press = { id, x, y, timer: view.setTimeout(() => {
      press = undefined;
      if (!trigger.isConnected) return;
      suppressClick = true;
      openAt({ x, top: y, bottom: y }, pointerFocus(target), event, "mouse");
    }, LONG_PRESS_DELAY) };
  }, listeners);

  view.addEventListener("pointerdown", event => {
    lastPointerType = event.pointerType;
    suppressClick = false;
    cancelPress();
  }, capture);
  view.addEventListener("pointermove", event => {
    if (press?.id === event.pointerId && Math.hypot(event.clientX - press.x, event.clientY - press.y) > TOUCH_SLOP) cancelPress();
  }, capture);
  const endPress = (event: PointerEvent) => { if (press?.id === event.pointerId) cancelPress(); };
  view.addEventListener("pointerup", endPress, capture);
  view.addEventListener("pointercancel", endPress, capture);
  view.addEventListener("keydown", event => {
    if (event.key !== "Tab" || event.defaultPrevented || !menu.isOpen()) return;
    const fromMenu = event.composedPath().includes(menu.element);
    // Let the browser tab from the invoker while the old popup animates out.
    menu.element.inert = true;
    menu.close(event, false);
    if (fromMenu) {
      event.stopPropagation();
      restoreFocus();
    }
  }, capture);
  view.addEventListener("blur", cancelPress, listeners);
  view.addEventListener("resize", position, listeners);
  view.addEventListener("scroll", event => {
    cancelPress();
    if (!event.composedPath().includes(menu.element)) menu.close(event, false);
  }, capture);
  view.addEventListener("contextmenu", event => {
    if (!event.composedPath().includes(trigger)) menu.close(event, false);
  }, capture);
  trigger.addEventListener("click", event => {
    if (suppressClick && event.detail > 0) {
      suppressClick = false;
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    menu.close(event, false);
  }, capture);

  return {
    element: menu.element,
    open() {
      const active = activeElement();
      openBeside(trigger, active instanceof HTMLElement && active !== document.body ? active : trigger);
    },
    close() { menu.close(); },
    destroy() {
      if (signal.signal.aborted) return;
      const restore = menu.element.matches(":focus-within");
      signal.abort();
      cancelPress();
      observer.disconnect();
      menu.destroy();
      if (!hadTriggerClass) trigger.classList.remove(TRIGGER_CLASS);
      for (const [name, value] of originalAria) {
        if (value === null) trigger.removeAttribute(name);
        else trigger.setAttribute(name, value);
      }
      if (restore) restoreFocus();
    },
  };
}
