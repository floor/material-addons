export interface NavigationMenuLink {
  label: string;
  href: string;
}

export interface NavigationMenuDisclosure {
  label: string;
  links: readonly NavigationMenuLink[];
}

export type NavigationMenuItem = NavigationMenuLink | NavigationMenuDisclosure;

export interface NavigationMenuConfig {
  label: string;
  items: readonly NavigationMenuItem[];
  current?: string | null;
}

export interface NavigationMenuComponent {
  element: HTMLElement;
  setCurrent(href: string | null): void;
  destroy(): void;
}

export function createNavigationMenu({ label, items, current = null }: NavigationMenuConfig): NavigationMenuComponent {
  if (!label.trim()) throw new TypeError("Navigation menu requires a label");

  const element = document.createElement("nav");
  element.className = "mtrl-navigation-menu";
  element.setAttribute("aria-label", label);
  const list = document.createElement("ul");
  list.className = "mtrl-navigation-menu__list";
  element.append(list);

  const id = `mtrl-navigation-menu-${crypto.getRandomValues(new Uint32Array(2)).join("-")}`;
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const links: HTMLAnchorElement[] = [];
  let open: { trigger: HTMLButtonElement; panel: HTMLUListElement } | undefined;

  const close = () => {
    if (!open) return;
    const { trigger, panel } = open;
    open = undefined;
    trigger.setAttribute("aria-expanded", "false");
    panel.hidden = true;
  };

  const makeLink = ({ label, href }: NavigationMenuLink) => {
    const link = document.createElement("a");
    link.className = "mtrl-navigation-menu__link";
    link.setAttribute("href", href);
    link.textContent = label;
    links.push(link);
    return link;
  };

  items.forEach((item, index) => {
    const row = document.createElement("li");
    list.append(row);
    if ("href" in item) {
      row.append(makeLink(item));
      return;
    }

    const trigger = document.createElement("button");
    trigger.className = "mtrl-navigation-menu__trigger";
    trigger.type = "button";
    trigger.textContent = item.label;
    trigger.setAttribute("aria-expanded", "false");
    const panel = document.createElement("ul");
    panel.className = "mtrl-navigation-menu__panel";
    panel.id = `${id}-${index}`;
    panel.hidden = true;
    trigger.setAttribute("aria-controls", panel.id);

    for (const link of item.links) {
      const row = document.createElement("li");
      row.append(makeLink(link));
      panel.append(row);
    }
    row.append(trigger, panel);
    trigger.addEventListener("click", () => {
      const wasOpen = open?.trigger === trigger;
      close();
      if (wasOpen) return;
      panel.hidden = false;
      trigger.setAttribute("aria-expanded", "true");
      open = { trigger, panel };
    }, options);
  });

  element.addEventListener("keydown", event => {
    if (!open || event.key !== "Escape" || event.defaultPrevented) return;
    const { trigger } = open;
    event.preventDefault();
    event.stopPropagation();
    close();
    trigger.focus({ preventScroll: true });
  }, options);

  element.addEventListener("focusout", event => {
    if (!(event.relatedTarget instanceof Node) || !element.contains(event.relatedTarget)) close();
  }, options);

  element.ownerDocument.addEventListener("pointerdown", event => {
    if (open && !event.composedPath().includes(element)) close();
  }, { ...options, capture: true });

  const setCurrent = (href: string | null) => {
    const currentLink = href === null ? undefined : links.find(link => link.getAttribute("href") === href);
    for (const link of links) {
      if (link === currentLink) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
  };
  setCurrent(current);

  return {
    element,
    setCurrent,
    destroy() {
      if (listeners.signal.aborted) return;
      listeners.abort();
      close();
      element.remove();
    },
  };
}
