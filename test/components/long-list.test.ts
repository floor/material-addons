// test/components/long-list.test.ts - a virtualized keyed long list on vlist
import { beforeEach, describe, expect, test } from "bun:test";
import { installDom } from "../utils/dom";

// jsdom has no ResizeObserver and no layout. vlist observes its viewport, so
// the stub and the prototype box sizes give it an 800x400 viewport, as the
// data-grid tests do.
class TestResizeObserver {
  constructor(private callback: (entries: unknown[]) => void) {}
  observe(target: Element): void {
    const rect = () => ({ width: 800, height: 400, top: 0, left: 0, right: 800, bottom: 400, x: 0, y: 0, toJSON: () => rect() });
    setTimeout(
      () =>
        this.callback([
          {
            target,
            contentRect: rect(),
            borderBoxSize: [{ blockSize: 400, inlineSize: 800 }],
            contentBoxSize: [{ blockSize: 400, inlineSize: 800 }],
          },
        ]),
      0,
    );
  }
  unobserve(): void {}
  disconnect(): void {}
}

import { createLongList } from "../../src/components/long-list";
import type { LongListConfig, LongListItem } from "../../src/components/long-list/types";

installDom();

beforeEach(() => {
  Object.defineProperty(globalThis, "ResizeObserver", { value: TestResizeObserver, configurable: true, writable: true });
  const prototype = window.Element.prototype as unknown as { getBoundingClientRect: () => unknown };
  prototype.getBoundingClientRect = () => ({
    x: 0, y: 0, top: 0, left: 0, width: 800, height: 400, right: 800, bottom: 400, toJSON() { return this; },
  });
  for (const [key, value] of [
    ["clientWidth", 800], ["clientHeight", 400], ["offsetWidth", 800], ["offsetHeight", 400],
    ["scrollWidth", 800], ["scrollHeight", 100000],
  ] as const) {
    Object.defineProperty(window.HTMLElement.prototype, key, { configurable: true, get: () => value });
  }
});

const tick = (ms = 25) => new Promise((resolve) => setTimeout(resolve, ms));

const items: LongListItem[] = [
  { id: "alpha", headline: "Alpha" },
  { id: "bravo", headline: "Bravo", supportingText: "Second line", section: "Fruit" },
  { id: "cherry", headline: "Cherry", section: "Fruit" },
  { id: "date", headline: "Date", section: "Vegetables" },
];

const mount = async (config: LongListConfig = {}) => {
  const list = createLongList({
    data: { items },
    options: { title: "Pantry", summary: "Things in the cupboard", ariaLabel: "Pantry items" },
    ...config,
  });
  document.body.append(list.element);
  await tick();
  return list;
};

const content = (list: Awaited<ReturnType<typeof mount>>): HTMLElement =>
  list.element.querySelector<HTMLElement>(".mtrl-long-list__list-content") as HTMLElement;

const wrappers = (list: Awaited<ReturnType<typeof mount>>): HTMLElement[] =>
  Array.from(list.element.querySelectorAll<HTMLElement>(".mtrl-long-list__list-item"));

const ordered = (list: Awaited<ReturnType<typeof mount>>): HTMLElement[] =>
  wrappers(list).sort((a, b) => Number(a.getAttribute("data-index")) - Number(b.getAttribute("data-index")));

const rows = (list: Awaited<ReturnType<typeof mount>>): HTMLElement[] =>
  ordered(list).filter((wrapper) => wrapper.getAttribute("role") === "listitem");

const activeRow = (): string | null => document.activeElement?.getAttribute("data-id") ?? null;

const press = (key: string): void => {
  const target = document.activeElement as HTMLElement;
  target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
};

describe("long list rendering", () => {
  test("renders keyed rows and native section headings with full-list semantics", async () => {
    const list = await mount();
    const root = list.element;
    expect(root.querySelector(".mtrl-long-list__title")?.textContent).toBe("Pantry");
    expect(root.querySelector(".mtrl-long-list__summary")?.textContent).toBe("Things in the cupboard");
    expect(content(list).getAttribute("role")).toBe("list");
    expect(content(list).getAttribute("aria-label")).toBe("Pantry items");
    expect(content(list).getAttribute("tabindex")).toBe("0");

    const entries = ordered(list);
    expect(entries.map((wrapper) => wrapper.querySelector("h3")?.textContent ?? wrapper.getAttribute("data-id")))
      .toEqual([
        "alpha",
        "Fruit",
        "bravo",
        "cherry",
        "Vegetables",
        "date",
      ]);

    const headings = entries.filter((wrapper) => wrapper.getAttribute("role") === "presentation");
    expect(headings).toHaveLength(2);
    for (const heading of headings) {
      expect(heading.querySelector("h3")).not.toBeNull();
      expect(heading.hasAttribute("aria-posinset")).toBe(false);
      expect(heading.hasAttribute("tabindex")).toBe(false);
      expect(heading.style.height).toBe("44px");
    }

    const renderedRows = rows(list);
    expect(renderedRows.map((wrapper) => wrapper.getAttribute("data-id"))).toEqual(["alpha", "bravo", "cherry", "date"]);
    expect(renderedRows.map((wrapper) => wrapper.getAttribute("aria-posinset"))).toEqual(["1", "2", "3", "4"]);
    expect(renderedRows.every((wrapper) => wrapper.getAttribute("aria-setsize") === "4")).toBe(true);
    expect(renderedRows.every((wrapper) => wrapper.getAttribute("tabindex") === "-1")).toBe(true);
    expect(renderedRows[0]!.querySelector(".mtrl-long-list__headline")?.textContent).toBe("Alpha");
    expect(renderedRows[1]!.querySelector(".mtrl-long-list__supporting")?.textContent).toBe("Second line");
    expect(renderedRows[0]!.style.height).toBe("56px");
    expect(renderedRows[1]!.style.height).toBe("72px");
    expect(root.querySelector(".mtrl-long-list__empty")?.hidden).toBe(true);
    list.destroy();
  });

  test("keeps the rendered window bounded on a large collection", async () => {
    const many: LongListItem[] = Array.from({ length: 1000 }, (_, index) => ({
      id: `row-${index}`,
      headline: `Row ${index}`,
      section: `Section ${Math.floor(index / 100) + 1}`,
    }));
    const list = await mount({ data: { items: many } });
    expect(wrappers(list).length).toBeLessThan(40);
    expect(wrappers(list).length).toBeGreaterThan(4);
    list.destroy();
  });

  test("shows a visible empty state for no rows or malformed data", async () => {
    const list = await mount({ data: { items: [] } });
    const empty = list.element.querySelector<HTMLElement>(".mtrl-long-list__empty");
    expect(empty?.hidden).toBe(false);
    expect(empty?.textContent).toBe("No items");
    expect(list.element.querySelector<HTMLElement>(".mtrl-long-list__list")?.hidden).toBe(true);
    expect(wrappers(list)).toHaveLength(0);
    list.destroy();

    const malformed = await mount({ data: { items: undefined } as unknown as { items: LongListItem[] } });
    expect(malformed.getData()).toEqual({ items: [] });
    malformed.destroy();
  });

  test("drops rows without an id or headline, keeps the first of duplicate ids, and avoids heading id collisions", async () => {
    const list = await mount({
      data: {
        items: [
          { id: "", headline: "No id" },
          { id: "no-headline", headline: "" },
          { id: "row", headline: "First", section: "One" },
          { id: "row", headline: "Duplicate", section: "One" },
          { id: "__long_list_section_1", headline: "Collides with a heading id" },
          { id: "later", headline: "Later", section: "Two" },
        ],
      },
    });
    expect(list.getData().items.map((item) => item.id)).toEqual(["row", "__long_list_section_1", "later"]);
    const ids = wrappers(list).map((wrapper) => wrapper.getAttribute("data-id"));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain("row");
    expect(ids).toContain("__long_list_section_1");
    list.destroy();
  });
});

describe("long list keyboard focus", () => {
  test("one tab stop moves focus through rows and skips headings", async () => {
    const list = await mount();
    content(list).focus();
    press("ArrowDown");
    expect(activeRow()).toBe("alpha");
    expect(content(list).getAttribute("tabindex")).toBe("-1");
    press("ArrowDown");
    expect(activeRow()).toBe("bravo");
    press("ArrowDown");
    expect(activeRow()).toBe("cherry");
    press("ArrowDown");
    expect(activeRow()).toBe("date");
    press("ArrowDown");
    expect(activeRow()).toBe("date");
    press("ArrowUp");
    expect(activeRow()).toBe("cherry");
    press("Home");
    expect(activeRow()).toBe("alpha");
    press("End");
    expect(activeRow()).toBe("date");
    press("Home");
    expect(activeRow()).toBe("alpha");
    list.destroy();
  });

  test("keeps the focused keyed row across a reorder and across window changes", async () => {
    const many: LongListItem[] = Array.from({ length: 80 }, (_, index) => ({
      id: `row-${index}`,
      headline: `Row ${index}`,
      section: index < 40 ? "First half" : "Second half",
    }));
    const list = await mount({ data: { items: many } });
    content(list).focus();
    press("ArrowDown");
    press("ArrowDown");
    expect(activeRow()).toBe("row-1");

    // Move the focused row to the far end; focus follows the id and the view
    // scrolls to it.
    const reordered = [...many.filter((item) => item.id !== "row-1"), many[1]!];
    list.setData({ items: reordered });
    await tick(40);
    expect(activeRow()).toBe("row-1");
    expect(wrappers(list).length).toBeLessThan(40);

    // Move it back near the top; focus follows again.
    list.setData({ items: many });
    await tick(40);
    expect(activeRow()).toBe("row-1");
    list.destroy();
  });

  test("keeps focus in the list when the active row is recycled by navigation or scroll and restores it when the row returns", async () => {
    const many: LongListItem[] = Array.from({ length: 120 }, (_, index) => ({
      id: `row-${index}`,
      headline: `Row ${index}`,
    }));
    const list = await mount({ data: { items: many } });
    content(list).focus();
    for (let step = 0; step < 30; step += 1) {
      press("ArrowDown");
      await tick(20);
    }
    expect(activeRow()).toBe("row-29");
    expect(wrappers(list).length).toBeLessThan(45);

    // Scroll the rendered window away from the focused row.
    const viewport = list.element.querySelector<HTMLElement>(".mtrl-long-list__list-viewport") as HTMLElement;
    viewport.scrollTop = 4000;
    viewport.dispatchEvent(new Event("scroll"));
    await tick(40);
    expect(wrappers(list).some((wrapper) => wrapper.getAttribute("data-id") === "row-29")).toBe(false);
    expect(document.activeElement).toBe(content(list));

    // Bring the focused row back into the window; focus returns to it.
    viewport.scrollTop = 1168;
    viewport.dispatchEvent(new Event("scroll"));
    await tick(40);
    expect(wrappers(list).some((wrapper) => wrapper.getAttribute("data-id") === "row-29")).toBe(true);
    expect(activeRow()).toBe("row-29");
    list.destroy();
  });

  test("moves focus to the nearest surviving row when the focused row is removed", async () => {
    const list = await mount();
    content(list).focus();
    press("ArrowDown");
    press("ArrowDown");
    expect(activeRow()).toBe("bravo");
    list.setData({ items: items.filter((item) => item.id !== "bravo") });
    await tick(40);
    expect(activeRow()).toBe("cherry");
    list.setData({ items: [] });
    await tick(40);
    expect(list.element.querySelector<HTMLElement>(".mtrl-long-list__list")?.hidden).toBe(true);
    list.destroy();
  });
});

describe("long list lifecycle", () => {
  test("updates rows and options, rerenders headings at a new level, and chains fluently", async () => {
    const list = await mount();
    expect(list.setOptions({ title: "Changed", ariaLabel: "Renamed" })).toBe(list);
    expect(list.element.querySelector(".mtrl-long-list__title")?.textContent).toBe("Changed");
    expect(content(list).getAttribute("aria-label")).toBe("Renamed");

    expect(list.setOptions({ headingLevel: 2 })).toBe(list);
    await tick();
    expect(list.element.querySelector("h3.mtrl-long-list__heading")).toBeNull();
    expect(list.element.querySelectorAll("h2.mtrl-long-list__heading").length).toBe(2);
    expect(list.getOptions().headingLevel).toBe(2);

    expect(list.setData({ items: [{ id: "only", headline: "Only row" }] })).toBe(list);
    expect(list.getData()).toEqual({ items: [{ id: "only", headline: "Only row" }] });
    expect(list.update({ options: { summary: "" } }).getOptions().summary).toBeUndefined();
    expect(list.update({ data: { items: [] }, options: { height: 240 } }).getOptions().height).toBe(240);
    list.destroy();
  });

  test("resolves defaults, clamps heading levels and destroys idempotently", async () => {
    const list = createLongList({ options: { headingLevel: 9, height: -4, ariaLabel: "" } });
    document.body.append(list.element);
    await tick();
    expect(list.getOptions()).toEqual({
      ariaLabel: "Long list",
      headingLevel: 6,
      height: 360,
      title: undefined,
      summary: undefined,
    });
    list.destroy();
    expect(list.element.children.length).toBe(0);
    expect(() => list.destroy()).not.toThrow();
    list.destroy();
  });
});
