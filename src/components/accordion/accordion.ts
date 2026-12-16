import { DRAWER_CLASSES as drawer } from "material/components/drawer/constants";
import { createBase, withElement, withRipple } from "material/core/compose";
import { activeElementOf, setHTML } from "material/core/dom";
import { EXPAND_MORE_ICON, getIcon } from "material/core/icons";

export type AccordionVariant = "plain" | "segmented" | "outlined" | "filled" | "elevated";

export interface AccordionItemConfig {
  /** Unique identifier used to open, close or read the section state. */
  id: string;
  /** Visible label and accessible name of the section. */
  label: string;
  /** Optional secondary text. It stays visible in both states. */
  supportingText?: string;
  /** Optional decorative leading icon rendered at 24px. */
  leadingIcon?: Node;
  /** Optional trailing text, such as a count. */
  badge?: string;
  /** Text or DOM content inserted at creation when renderContent is omitted. */
  content?: string | Node;
  /** Creates the content on first expansion and takes precedence over content. */
  renderContent?: () => Node | string;
  /** Starts expanded. Defaults to false. In single-expand mode the first eligible item wins. */
  expanded?: boolean;
  /** Disables the section and any separate action. Defaults to false. */
  disabled?: boolean;
  /** Gives the label its own action button beside the separate disclosure button. */
  onAction?: () => void;
}

export interface AccordionConfig {
  /** Sections in display and keyboard order. */
  items: readonly AccordionItemConfig[];
  /** Visual treatment. Defaults to plain. */
  variant?: AccordionVariant;
  /** Allows more than one open section. Defaults to false. */
  multiple?: boolean;
  /** Material density step from 0 to -5. Omit to inherit the current density. */
  density?: 0 | -1 | -2 | -3 | -4 | -5;
  /** Paints the expanded header with the Drawer active pill. Defaults to false. */
  highlightExpanded?: boolean;
  /** Heading level for ordinary disclosure headers. Defaults to 3. */
  headingLevel?: 2 | 3 | 4 | 5 | 6;
  /** Receives the expanded section IDs after a user toggles a section. */
  onChange?: (expanded: readonly string[]) => void;
}

export interface AccordionComponent {
  element: HTMLDivElement;
  getExpanded(): string[];
  setExpanded(id: string, expanded: boolean): void;
  destroy(): void;
}

const cls = (name: string) => `mtrl-${name}`;
const activeItem = cls(`${drawer.ITEM}--active`);
const expandedGroup = cls(`${drawer.GROUP}--expanded`);
let instance = 0;

export function createAccordion({
  items,
  variant = "plain",
  multiple = false,
  density,
  highlightExpanded = false,
  headingLevel = 3,
  onChange,
}: AccordionConfig): AccordionComponent {
  const ids = new Set<string>();
  for (const { id, label } of items) {
    if (!id.trim() || !label.trim() || ids.has(id)) {
      throw new TypeError("Accordion requires non-empty labels and unique non-empty item IDs");
    }
    ids.add(id);
  }

  const element = document.createElement("div");
  element.className = `mtrl-accordion mtrl-accordion--${variant}`;
  if (density !== undefined) element.style.setProperty("--mtrl-density", String(density));
  const namespace = `mtrl-accordion-${++instance}`;
  const events = new AbortController();
  const options = { signal: events.signal };
  const dispose: Array<() => void> = [];
  const chevronMarkup = getIcon("expand-more", EXPAND_MORE_ICON);

  function control(classes: string, disabled: boolean) {
    const base = createBase({ componentName: "accordion-control" });
    const button = withElement({ tag: "button", className: classes })(base);
    const native = button.element as HTMLButtonElement;
    native.type = "button";
    native.disabled = disabled;
    native.tabIndex = disabled ? -1 : 0;
    if (!disabled) withRipple({ ripple: true })(button);
    dispose.push(() => button.destroy());
    return native;
  }

  const sections = items.map((item, index) => {
    const group = document.createElement("div");
    group.className = `mtrl-accordion__item ${cls(drawer.GROUP)}`;
    const split = !!item.onAction;
    const header = control(
      `mtrl-accordion__header ${cls(drawer.ITEM)} ${cls(drawer.ITEM_EXPANDABLE)}${split ? ` ${cls(drawer.ITEM_SELECTABLE)}` : ""}`,
      !!item.disabled,
    );
    const indicator = document.createElement("span");
    indicator.className = `mtrl-accordion__indicator ${cls(drawer.ACTIVE_INDICATOR)}`;
    indicator.setAttribute("aria-hidden", "true");
    header.append(indicator);
    if (item.leadingIcon) {
      const leading = document.createElement("span");
      leading.className = `mtrl-accordion__icon ${cls(drawer.ITEM_ICON)}`;
      leading.setAttribute("aria-hidden", "true");
      leading.append(item.leadingIcon);
      header.append(leading);
    }
    const title = document.createElement("span");
    const id = `${namespace}-${index}`;
    title.id = `${id}-label`;
    title.className = "mtrl-accordion__title";
    title.textContent = item.label;
    const describedBy: string[] = [];
    let label = title;
    if (item.supportingText) {
      label = document.createElement("span");
      const supporting = document.createElement("span");
      supporting.className = "mtrl-accordion__description";
      supporting.id = `${id}-description`;
      supporting.textContent = item.supportingText;
      label.append(title, supporting);
      describedBy.push(supporting.id);
    }
    label.classList.add("mtrl-accordion__text", cls(drawer.ITEM_LABEL));
    header.append(label);
    header.setAttribute("aria-labelledby", title.id);
    if (item.badge) {
      const badge = document.createElement("span");
      badge.className = `mtrl-accordion__badge ${cls(drawer.ITEM_BADGE)}`;
      badge.id = `${id}-badge`;
      badge.textContent = item.badge;
      header.append(badge);
      describedBy.push(badge.id);
    }
    if (describedBy.length) header.setAttribute("aria-describedby", describedBy.join(" "));

    const toggle = split ? control(`mtrl-accordion__toggle ${cls(drawer.ITEM_TOGGLE)}`, !!item.disabled) : header;
    if (split) {
      toggle.setAttribute("aria-label", `Toggle ${item.label}`);
      const row = document.createElement("div");
      row.className = `mtrl-accordion__row ${cls(drawer.ITEM_ROW)}`;
      header.addEventListener("click", () => item.onAction?.(), options);
      row.append(header, toggle);
      group.append(row);
    } else {
      const heading = document.createElement(`h${headingLevel}`);
      heading.className = "mtrl-accordion__heading";
      heading.append(header);
      group.append(heading);
    }

    const chevron = document.createElement("span");
    chevron.className = `mtrl-accordion__chevron ${cls(drawer.ITEM_CHEVRON)}`;
    chevron.setAttribute("aria-hidden", "true");
    setHTML(chevron, chevronMarkup);
    toggle.append(chevron);
    toggle.id = `${id}-toggle`;
    toggle.setAttribute("aria-expanded", "false");

    const panel = document.createElement("div");
    panel.className = `mtrl-accordion__panel ${cls(drawer.GROUP_ITEMS)}`;
    panel.id = `${id}-panel`;
    panel.inert = true;
    panel.setAttribute("role", "region");
    panel.setAttribute("aria-labelledby", title.id);
    toggle.setAttribute("aria-controls", panel.id);

    const inner = document.createElement("div");
    inner.className = `mtrl-accordion__panel-inner ${cls(drawer.GROUP_ITEMS_INNER)}`;
    const content = document.createElement("div");
    content.className = "mtrl-accordion__content";
    if (item.leadingIcon) content.classList.add("mtrl-accordion__content--with-icon");
    if (!item.renderContent && item.content !== undefined) content.append(item.content);
    inner.append(content);
    panel.append(inner);
    group.append(panel);
    element.append(group);

    return { item, group, header, toggle, panel, content, rendered: !item.renderContent, open: false };
  });

  function paint(section: (typeof sections)[number], open: boolean) {
    if (!open) {
      if (section.panel.contains(activeElementOf(section.panel))) {
        section.toggle.focus({ preventScroll: true });
      }
    }
    section.open = open;
    section.panel.inert = !open;
    section.group.classList.toggle(expandedGroup, open);
    section.group.classList.toggle("mtrl-accordion__item--expanded", open);
    section.header.classList.toggle(cls(drawer.ITEM_EXPANDED), open);
    section.header.classList.toggle(activeItem, highlightExpanded && open);
    section.toggle.setAttribute("aria-expanded", String(open));
  }

  function apply(section: (typeof sections)[number], open: boolean): boolean {
    if (section.item.disabled || section.open === open) return false;
    if (open && !section.rendered && section.item.renderContent) {
      section.content.append(section.item.renderContent());
      section.rendered = true;
    }
    if (open && !multiple) {
      for (const other of sections) if (other !== section && other.open) paint(other, false);
    }
    paint(section, open);
    return true;
  }

  const enabled = sections.filter(section => !section.item.disabled);
  const expanded = () => sections.filter(section => section.open).map(section => section.item.id);
  for (const [index, section] of enabled.entries()) {
    if (section.item.expanded && (multiple || !sections.some(item => item.open))) apply(section, true);
    section.toggle.addEventListener("click", () => {
      if (apply(section, !section.open)) onChange?.(expanded());
    }, options);
    section.toggle.addEventListener("keydown", event => {
      let next: number;
      switch (event.key) {
        case "ArrowDown": next = (index + 1) % enabled.length; break;
        case "ArrowUp": next = (index + enabled.length - 1) % enabled.length; break;
        case "Home": next = 0; break;
        case "End": next = enabled.length - 1; break;
        default: return;
      }
      event.preventDefault();
      enabled[next]?.toggle.focus();
    }, options);
  }

  return {
    element,
    getExpanded: expanded,
    setExpanded(id, open) {
      const section = sections.find(entry => entry.item.id === id);
      if (section) apply(section, open);
    },
    destroy() {
      events.abort();
      for (const fn of dispose.splice(0)) fn();
      element.remove();
    },
  };
}
