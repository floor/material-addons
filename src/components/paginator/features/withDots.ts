// src/components/paginator/features/withDots.ts

import { PAGINATOR_CLASSES } from "../constants";
import type { PaginatorSettings } from "../config";

export interface DotsFeature {
  element: HTMLElement;
  /** Draws the visible dot window around the current page. */
  sync: (page: number, pageCount: number, disabled: boolean) => void;
  /** Drops the dot buttons and the listeners they carry. */
  destroy: () => void;
}

/** The visible consecutive page window, centred on the current page when capped. */
export const dotWindow = (page: number, pageCount: number, maxDots: number): number[] => {
  const count = Math.max(1, Math.floor(maxDots));
  const length = Math.min(pageCount, count);
  const start = length >= pageCount
    ? 1
    : Math.min(Math.max(1, page - Math.floor((length - 1) / 2)), pageCount - length + 1);
  return Array.from({ length }, (_, index) => start + index);
};

/**
 * The dots look: one button per visible page, with the current page carrying
 * `aria-current="page"` and a wider pill. Past `maxDots` a window slides with
 * the page; an edge dot shrinks when more pages lie beyond it. Every button
 * keeps a 48x48 target; the dots form one tab stop that moves by roving
 * tabindex with the arrow keys, Home and End.
 */
export const withDots = (
  settings: PaginatorSettings,
  getClass: (name: string) => string,
  goTo: (target: number) => void,
): DotsFeature => {
  const element = document.createElement("div");
  element.className = getClass(PAGINATOR_CLASSES.DOTS);
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const buttons = new Map<number, HTMLButtonElement>();
  let visible: number[] = [];
  let roving = 1;
  let lastPage: number | null = null;

  const label = (page: number): string => settings.pageLabel?.(page) ?? `Page ${page}`;

  const paintTabStops = (): void => {
    for (const [page, button] of buttons) {
      const stop = page === roving ? 0 : -1;
      button.tabIndex = stop;
      button.setAttribute("tabindex", String(stop));
    }
  };

  const makeButton = (page: number): HTMLButtonElement => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = getClass(PAGINATOR_CLASSES.DOT);
    button.dataset.page = String(page);
    const mark = document.createElement("span");
    mark.className = getClass(PAGINATOR_CLASSES.DOT_MARK);
    mark.setAttribute("aria-hidden", "true");
    button.append(mark);
    button.addEventListener("focus", () => {
      if (roving !== page) {
        roving = page;
        paintTabStops();
      }
    }, { signal });
    button.addEventListener("click", () => {
      roving = page;
      paintTabStops();
      goTo(page);
    }, { signal });
    return button;
  };

  const paintButton = (page: number, current: number, pageCount: number, disabled: boolean): void => {
    const button = buttons.get(page);
    if (!button) return;
    button.setAttribute("aria-label", label(page));
    button.disabled = disabled;
    button.classList.toggle(getClass(PAGINATOR_CLASSES.DOT_CURRENT), page === current);
    if (page === current) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
    const beyondStart = visible[0] === page && page > 1;
    const beyondEnd = visible.at(-1) === page && page < pageCount;
    button.classList.toggle(getClass(PAGINATOR_CLASSES.DOT_SMALL), (beyondStart || beyondEnd) && page !== current);
  };

  const sync = (page: number, pageCount: number, disabled: boolean): void => {
    const nextVisible = dotWindow(page, pageCount, settings.maxDots);
    if (lastPage !== page || !nextVisible.includes(roving)) roving = page;
    lastPage = page;

    const root = element.getRootNode() as Document | ShadowRoot;
    const active = root.activeElement;
    const hadFocus = !!active && element.contains(active);

    const keep = new Set(nextVisible);
    for (const [candidate, button] of buttons) {
      if (keep.has(candidate)) continue;
      button.remove();
      buttons.delete(candidate);
    }
    visible = nextVisible;
    for (const candidate of nextVisible) {
      if (buttons.has(candidate)) continue;
      const button = makeButton(candidate);
      buttons.set(candidate, button);
      const after = nextVisible.find((pageNumber) => pageNumber > candidate && buttons.has(pageNumber));
      if (after !== undefined) element.insertBefore(button, buttons.get(after)!);
      else element.append(button);
    }
    for (const candidate of nextVisible) paintButton(candidate, page, pageCount, disabled);
    paintTabStops();
    if (hadFocus && (!active || !element.contains(active))) buttons.get(page)?.focus();
  };

  element.addEventListener("keydown", (event) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const target = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>(`.${getClass(PAGINATOR_CLASSES.DOT)}`);
    if (!target || !visible.includes(Number(target.dataset.page))) return;
    const at = visible.indexOf(Number(target.dataset.page));
    const next = event.key === "Home"
      ? visible[0]
      : event.key === "End"
        ? visible.at(-1)
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? visible[Math.max(0, at - 1)]
          : visible[Math.min(visible.length - 1, at + 1)];
    if (next === undefined) return;
    event.preventDefault();
    roving = next;
    paintTabStops();
    buttons.get(next)?.focus();
  }, { signal });

  return {
    element,
    sync,
    destroy: () => {
      lifetime.abort();
      buttons.clear();
      element.replaceChildren();
    },
  };
};
