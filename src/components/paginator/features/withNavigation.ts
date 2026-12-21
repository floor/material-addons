// src/components/paginator/features/withNavigation.ts

import { createIconButton, type IconButtonComponent } from "material/components/icon-button";
import { getIcon } from "material/core/icons";
import { PAGINATOR_CLASSES, PAGINATOR_ICONS } from "../constants";
import type { PaginatorSettings } from "../config";

export interface NavigationFeature {
  prev: IconButtonComponent;
  next: IconButtonComponent;
  /** Draws the disabled states for the current page and page count */
  sync: (page: number, pageCount: number, disabled: boolean) => void;
  /** Removes the listeners the two buttons added */
  destroy: () => void;
}

/**
 * The paginator's glyphs are semantic names too. material's registry type
 * names the four its own components ship; the same registry answers any name,
 * so an application that adds these overrides them like the rest.
 */
const glyph = (name: keyof typeof PAGINATOR_ICONS): string =>
  getIcon(name as Parameters<typeof getIcon>[0], PAGINATOR_ICONS[name]);

/**
 * Previous and next: material's standard icon buttons, each with a real
 * accessible name and material's 48px touch target. The core decides whether
 * a move is one the model can take.
 */
export const withNavigation = (
  settings: PaginatorSettings,
  getClass: (name: string) => string,
  livePage: () => number,
  goTo: (target: number) => void,
): NavigationFeature => {
  const prev = createIconButton({
    ariaLabel: settings.prevLabel,
    icon: glyph("chevron-left"),
    type: "button",
    variant: "standard",
    tooltip: false,
    class: `${getClass(PAGINATOR_CLASSES.BUTTON)} ${getClass(PAGINATOR_CLASSES.BUTTON_PREV)}`,
  });
  const next = createIconButton({
    ariaLabel: settings.nextLabel,
    icon: glyph("chevron-right"),
    type: "button",
    variant: "standard",
    tooltip: false,
    class: `${getClass(PAGINATOR_CLASSES.BUTTON)} ${getClass(PAGINATOR_CLASSES.BUTTON_NEXT)}`,
  });
  const lifetime = new AbortController();
  const { signal } = lifetime;
  prev.element.addEventListener("click", () => goTo(livePage() - 1), { signal });
  next.element.addEventListener("click", () => goTo(livePage() + 1), { signal });

  const sync = (page: number, pageCount: number, disabled: boolean): void => {
    if (disabled || page <= 1) prev.disabled.disable();
    else prev.disabled.enable();
    if (disabled || page >= pageCount) next.disabled.disable();
    else next.disabled.enable();
  };

  return {
    prev, next, sync,
    destroy: () => {
      lifetime.abort();
      prev.lifecycle.destroy();
      next.lifecycle.destroy();
    },
  };
};
