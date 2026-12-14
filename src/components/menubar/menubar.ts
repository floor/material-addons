import { createMenu, type MenuDivider, type MenuItem } from "material/components/menu";

export type MenubarItem = Pick<MenuItem, "id" | "text" | "disabled" | "icon" | "shortcut"> | MenuDivider;

export interface MenubarGroup {
  id: string;
  label: string;
  items: readonly MenubarItem[];
  disabled?: boolean;
}

export interface MenubarConfig {
  label: string;
  groups: readonly MenubarGroup[];
  onSelect?: (groupId: string, itemId: string) => void;
}

export interface MenubarComponent {
  element: HTMLDivElement;
  destroy(): void;
}

export function createMenubar({ label, groups, onSelect }: MenubarConfig): MenubarComponent {
  if (!label.trim() || !groups.length || groups.some(group => !group.label.trim())) {
    throw new TypeError("Menubar requires a label and at least one labeled group");
  }

  const element = document.createElement("div");
  const view = element.ownerDocument.defaultView!;
  element.className = "mtrl-menubar";
  element.setAttribute("role", "menubar");
  element.setAttribute("aria-label", label);
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const id = `mtrl-menubar-${crypto.getRandomValues(new Uint32Array(2)).join("-")}`;
  let current = 0;
  let openIndex: number | null = null;

  const entries = groups.map((group, index) => {
    const trigger = document.createElement("button");
    trigger.className = "mtrl-menubar__trigger";
    trigger.type = "button";
    trigger.textContent = group.label;
    trigger.tabIndex = index === 0 ? 0 : -1;
    trigger.setAttribute("role", "menuitem");
    trigger.setAttribute("aria-haspopup", "menu");
    if (group.disabled) trigger.setAttribute("aria-disabled", "true");
    element.append(trigger);

    const menu = createMenu({
      opener: trigger,
      items: [...group.items],
      ariaLabel: group.label,
      manualOpen: true,
      layer: "top",
      on: {
        close() {
          menu.element.inert = true;
          if (openIndex === index) openIndex = null;
        },
        select({ itemId }) { onSelect?.(group.id, itemId); },
      },
    });
    menu.element.id = `${id}-${index}`;
    menu.element.setAttribute("aria-label", group.label);
    // Material exposes the surface and its list as menus. Use the labeled
    // surface as the single menu associated with this trigger.
    const list = menu.element.querySelector('[role="menu"]');
    list?.setAttribute("role", "presentation");
    list?.removeAttribute("aria-label");
    menu.element.inert = true;
    trigger.setAttribute("aria-controls", menu.element.id);
    return { trigger, menu, disabled: Boolean(group.disabled) };
  });

  const setCurrent = (index: number) => {
    if (index === current) return;
    entries[current].trigger.tabIndex = -1;
    entries[index].trigger.tabIndex = 0;
    current = index;
  };
  const focus = (index: number) => {
    setCurrent(index);
    entries[index].trigger.focus({ preventScroll: true });
  };
  const close = (event: Event) => {
    if (openIndex !== null) entries[openIndex].menu.close(event, false);
  };
  const open = (index: number, event: Event, interaction: "keyboard" | "mouse") => {
    if (openIndex === index) return;
    close(event);
    focus(index);
    const entry = entries[index];
    if (entry.disabled) return;
    entry.menu.element.inert = false;
    openIndex = index;
    entry.menu.open(event, interaction);
  };

  for (const [index, { trigger, disabled }] of entries.entries()) {
    trigger.addEventListener("focus", () => setCurrent(index), options);
    trigger.addEventListener("click", event => {
      if (disabled) return;
      if (openIndex === index) close(event);
      else open(index, event, event.detail === 0 ? "keyboard" : "mouse");
    }, options);
    trigger.addEventListener("pointerenter", event => {
      if (event.pointerType === "mouse" && !disabled && openIndex !== null) open(index, event, "mouse");
    }, options);
  }

  view.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.isComposing) return;
    const active = openIndex;
    const path = event.composedPath();
    const fromMenu = active !== null && path.includes(entries[active].menu.element);
    const index = fromMenu ? active : entries.findIndex(entry => path.includes(entry.trigger));
    if (index < 0) return;
    const horizontal = event.key === "ArrowRight" || event.key === "ArrowLeft";
    if (event.key === "Tab") {
      // Material handles Tab itself. Let native traversal start at the roving
      // trigger with the closing surface inert.
      close(event);
      if (fromMenu) {
        event.stopPropagation();
        focus(active);
      }
      return;
    }
    if (fromMenu && !horizontal) return;

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      event.stopPropagation();
      open(index, event, "keyboard");
      return;
    }

    let next: number;
    if (horizontal) {
      const rtl = view.getComputedStyle(element).direction === "rtl";
      const delta = (event.key === "ArrowRight") !== rtl ? 1 : -1;
      next = (index + delta + entries.length) % entries.length;
    } else if (event.key === "Home") {
      next = 0;
    } else if (event.key === "End") {
      next = entries.length - 1;
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (active === null) focus(next);
    else open(next, event, "keyboard");
  }, { ...options, capture: true });

  element.addEventListener("focusout", event => {
    const target = event.relatedTarget;
    if (openIndex !== null && target instanceof view.Node &&
      !element.contains(target) && !entries[openIndex].menu.element.contains(target)) close(event);
  }, options);

  return {
    element,
    destroy() {
      if (listeners.signal.aborted) return;
      listeners.abort();
      for (const { menu } of entries) menu.destroy();
      element.remove();
    },
  };
}
