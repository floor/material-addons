import { beforeEach, describe, expect, test } from "bun:test";
import { createSearch } from "material/components/search";
import { a11y, autosize, data, groups, page, selection, tree } from "vlist";
import { createVirtualList, type VirtualListItem } from "../../src/components/virtual-list";
import {
  bindVirtualListSearch,
  createVirtualListSortHandle,
  materialActions,
  materialCarousel,
  materialSearch,
  materialSortable,
  materialTransition,
} from "../../src/components/virtual-list/recipes";
import { installDom } from "../utils/dom";

installDom();

beforeEach(() => {
  Object.defineProperty(window.HTMLCanvasElement.prototype, "getContext", { configurable: true, value: () => null });
  window.scrollTo = (() => {}) as typeof window.scrollTo;
  const media = (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  Object.defineProperty(window, "matchMedia", { configurable: true, value: media });
  Object.defineProperty(globalThis, "matchMedia", { configurable: true, value: media });
});

class TestResizeObserver {
  static instances: TestResizeObserver[] = [];
  observed = 0;
  disconnected = false;
  constructor() { TestResizeObserver.instances.push(this); }
  observe() { this.observed++; }
  unobserve() {}
  disconnect() { this.disconnected = true; }
}

let nextId = 0;
const mount = (height = 224, width = 360): HTMLElement => {
  TestResizeObserver.instances = [];
  globalThis.ResizeObserver = TestResizeObserver as unknown as typeof ResizeObserver;
  Object.defineProperty(window.HTMLElement.prototype, "clientHeight", { configurable: true, get: () => height });
  Object.defineProperty(window.HTMLElement.prototype, "clientWidth", { configurable: true, get: () => width });
  const container = document.createElement("div");
  container.id = `virtual-list-m2b-${++nextId}`;
  document.body.append(container);
  return container;
};

type Row = VirtualListItem & {
  headline: string;
  supportingText?: string;
  department?: string;
  control?: HTMLButtonElement;
};

const contacts = (count = 100, withControl = false): Row[] =>
  Array.from({ length: count }, (_, index) => {
    const control = withControl ? document.createElement("button") : undefined;
    if (control) {
      control.type = "button";
      control.textContent = `Action ${index}`;
      control.setAttribute("aria-label", `Control ${index}`);
    }
    return {
      id: `row-${index}`,
      headline: `Contact ${index}`,
      supportingText: index % 2 === 0 ? `Tea ${index}` : undefined,
      department: index < 50 ? "Workshops" : "Volunteers",
      ...(control ? { trailing: { type: "control" as const, content: control }, control } : {}),
    };
  });

const row = (container: HTMLElement, id: string): HTMLElement | null =>
  container.querySelector<HTMLElement>(`[data-id="${id}"]`);
const rows = (container: HTMLElement): HTMLElement[] =>
  Array.from(container.querySelectorAll<HTMLElement>(".mtrl-virtual-list-engine-item"));
const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe("Material action/control path", () => {
  test("adds a real row action outside real controls and delegates activation once", () => {
    const container = mount();
    const items = contacts(6, true);
    const calls: Array<{ id: string | number; index: number; pressed: string | null }> = [];
    const list = createVirtualList({
      container,
      ariaLabel: "Action contacts",
      items,
    }, [materialActions({
      onAction: (detail) => calls.push({
        id: detail.id,
        index: detail.index,
        pressed: detail.button.getAttribute("aria-pressed"),
      }),
      pressed: (item) => String(item.id) === "row-2",
    })]);
    try {
      const first = row(container, "row-0")!;
      const action = first.querySelector<HTMLButtonElement>(":scope > .mtrl-list__action")!;
      const control = first.querySelector<HTMLButtonElement>('[aria-label="Control 0"]')!;
      const headline = first.querySelector<HTMLElement>(".mtrl-list__headline")!;
      const supporting = first.querySelector<HTMLElement>(".mtrl-list__supporting")!;
      expect(first.classList.contains("mtrl-list__item--interactive")).toBe(true);
      expect(action.type).toBe("button");
      expect(action.firstElementChild === null).toBe(true);
      expect(action.getAttribute("aria-labelledby")).toBe(headline.id);
      expect(action.getAttribute("aria-describedby")).toBe(supporting.id);
      expect(action.getAttribute("aria-pressed")).toBe("false");
      expect(first.querySelectorAll(".mtrl-list__action").length).toBe(1);
      expect(action.contains(control)).toBe(false);
      expect(row(container, "row-2")!.querySelector(".mtrl-list__action")!.getAttribute("aria-pressed")).toBe("true");

      action.click();
      expect(calls).toEqual([{ id: "row-0", index: 0, pressed: "false" }]);
      calls.length = 0;
      control.click();
      expect(calls).toEqual([]);
      // A disabled item disables its action; the real control stays its own owner.
      items[3].disabled = true;
      list.updateItem("row-3", { disabled: true });
      const disabledAction = row(container, "row-3")!.querySelector<HTMLButtonElement>(".mtrl-list__action")!;
      expect(disabledAction.disabled).toBe(true);
      disabledAction.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      expect(calls).toEqual([]);
    } finally {
      list.destroy();
    }
  });

  test("parks focus on the viewport when a focused control leaves the window and restores by ID", async () => {
    const container = mount(224, 360);
    const items = contacts(200, true);
    const list = createVirtualList({
      container,
      ariaLabel: "Focus contacts",
      items,
    }, [materialActions()]);
    try {
      const viewport = list.element.querySelector<HTMLElement>(".mtrl-virtual-list-engine-viewport")!;
      const control = row(container, "row-0")!.querySelector<HTMLButtonElement>('[aria-label="Control 0"]')!;
      control.focus();
      expect(document.activeElement).toBe(control);
      list.scrollToIndex(120, "start");
      await tick();
      expect(row(container, "row-0")).toBeNull();
      expect(document.activeElement).toBe(viewport);
      list.scrollToIndex(0, "start");
      await tick();
      const restored = row(container, "row-0")!.querySelector<HTMLButtonElement>('[aria-label="Control 0"]')!;
      expect(document.activeElement).toBe(restored);

      // Moving focus away while parked prevents a later restore.
      restored.focus();
      list.scrollToIndex(120, "start");
      await tick();
      expect(document.activeElement).toBe(viewport);
      const outside = document.createElement("button");
      document.body.append(outside);
      outside.focus();
      list.scrollToIndex(0, "start");
      await tick();
      expect(document.activeElement).toBe(outside);
      outside.remove();

      // Removing the focused row parks focus but never restores a missing ID.
      const next = row(container, "row-0")!.querySelector<HTMLButtonElement>(".mtrl-list__action")!;
      next.focus();
      list.removeItem("row-0");
      await tick();
      expect(document.activeElement).toBe(viewport);
      expect(row(container, "row-0")).toBeNull();
    } finally {
      list.destroy();
    }
  });

  test("rejects listbox owners in action mode", () => {
    const container = mount();
    expect(() => createVirtualList({ container, items: contacts(4) }, [materialActions(), selection()]))
      .toThrow('Plugin "material-actions" conflicts with "selection"');
    expect(() => createVirtualList({ container, items: contacts(4) }, [materialActions(), a11y()]))
      .toThrow('Plugin "material-actions" conflicts with "a11y"');
  });
});

describe("Material Search recipe", () => {
  test("filters, highlights within row text, preserves caret, announces once and handles composition", async () => {
    const container = mount();
    const field = document.createElement("div");
    document.body.append(field);
    const bar = createSearch({ placeholder: "Search contacts", expandOnFocus: false });
    field.append(bar.element);
    const items = contacts(40, true);
    const list = createVirtualList({
      container,
      ariaLabel: "Search contacts",
      items,
      item: { height: 56 },
    }, [materialSearch()]);
    const binding = bindVirtualListSearch(list, bar);
    try {
      await tick();
      const input = bar.element.querySelector<HTMLInputElement>("input")!;
      const status = document.querySelector<HTMLElement>(".mtrl-virtual-list__search-status")!;
      input.focus();
      input.setSelectionRange(0, 0);
      input.value = "Contact 1";
      input.setSelectionRange(9, 9);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await tick();
      expect(list.getQuery()).toBe("Contact 1");
      expect(document.activeElement).toBe(input);
      expect(input.selectionStart).toBe(9);
      expect(input.selectionEnd).toBe(9);
      expect((list as unknown as { total: number }).total).toBe(11);
      expect(status.textContent).toBe("11 results");
      const mark = container.querySelector<HTMLElement>("mark.mtrl-virtual-list-engine-search-match")!;
      expect(mark.textContent).toBe("Contact 1");
      expect(mark.closest(".mtrl-list__text")).not.toBeNull();
      expect(container.querySelector(".mtrl-list__action mark")).toBeNull();

      // IME composition waits for compositionend before filtering.
      input.dispatchEvent(new Event("compositionstart", { bubbles: true }));
      input.value = "Contact 39";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await tick();
      expect(list.getQuery()).toBe("Contact 1");
      input.dispatchEvent(new Event("compositionend", { bubbles: true }));
      await tick();
      expect(list.getQuery()).toBe("Contact 39");
      expect((list as unknown as { total: number }).total).toBe(1);
      expect(status.textContent).toBe("1 result");

      input.value = "nothing";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await tick();
      expect((list as unknown as { total: number }).total).toBe(0);
      expect(status.textContent).toBe("No results");
      // Repeated identical count/no-results updates are not re-announced.
      input.dispatchEvent(new Event("input", { bubbles: true }));
      expect(status.textContent).toBe("No results");

      bar.element.querySelector<HTMLButtonElement>(".mtrl-search__clear-button")!.click();
      await tick();
      expect(list.getQuery()).toBe("");
      expect(status.textContent).toBe("");
      expect((list as unknown as { total: number }).total).toBe(40);
    } finally {
      binding.destroy();
      bar.destroy();
      field.remove();
      list.destroy();
    }
  });

  test("composes Search with Groups", async () => {
    const container = mount();
    const items = contacts(100);
    const list = createVirtualList({
      container,
      ariaLabel: "Search grouped",
      items,
    }, [
      materialSearch(),
      groups({
        getGroupForIndex: (_index, item) => item?.department ?? "Workshops",
        header: {
          height: 40,
          template: (title) => {
            const heading = document.createElement("h3");
            heading.className = "mtrl-list__subheader";
            heading.textContent = title;
            return heading;
          },
        },
      }),
    ]);
    try {
      list.setQuery("Contact 50");
      await tick();
      expect((list as unknown as { total: number }).total).toBe(1);
      const headers = Array.from(container.querySelectorAll(".mtrl-virtual-list-engine-group-header"))
        .map((header) => header.textContent);
      expect(headers.some((text) => text?.includes("Volunteers"))).toBe(true);
      expect(container.querySelector("[data-id='row-50'] mark")).not.toBeNull();
      expect(container.querySelector("[data-id='row-0']")).toBeNull();
      list.setQuery("");
      await tick();
      expect((list as unknown as { total: number }).total).toBe(100);
    } finally {
      list.destroy();
    }
  });

  test("rejects Search with data, tree and carousel", () => {
    const container = mount();
    const makeData = () => data({ adapter: { read: async () => ({ items: [], total: 0 }) }, total: 0 });
    expect(() => createVirtualList({ container, items: contacts(4) }, [materialSearch(), makeData()]))
      .toThrow('Plugin "search" conflicts with "data"');
    expect(() => createVirtualList({ container, items: contacts(4) }, [materialSearch(), tree({ getChildren: () => [] } as never)]))
      .toThrow('Plugin "search" conflicts with "tree"');
    expect(() => createVirtualList({ container, items: contacts(4) }, [materialSearch(), materialCarousel()]))
      .toThrow('Plugin "search" conflicts with "carousel"');
    expect(() => createVirtualList({ container, items: contacts(4) }, [materialSearch(), materialSearch()]))
      .toThrow('Duplicate plugin: search');
  });
});

describe("Material Sortable recipe", () => {
  test("builds a 24 dp style handle and registers sortable methods", () => {
    const handle = createVirtualListSortHandle("Reorder Contact 0");
    expect(handle.tagName).toBe("SPAN");
    expect(handle.className).toBe("mtrl-virtual-list__sort-handle");
    expect(handle.getAttribute("aria-hidden")).toBe("true");
    expect(handle.title).toBe("Reorder Contact 0");
    expect(handle.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(handle.querySelector("svg")?.getAttribute("width")).toBe("24");

    const container = mount();
    const items = contacts(8).map((item) => {
      const control = createVirtualListSortHandle(`Reorder ${item.headline}`);
      return { ...item, trailing: { type: "control" as const, content: control } };
    });
    const list = createVirtualList({
      container,
      ariaLabel: "Sort contacts",
      items,
      item: { height: 56 },
    }, [selection({ mode: "single" }), materialSortable()]);
    try {
      expect(typeof list.isSorting).toBe("function");
      expect(list.isSorting()).toBe(false);
      expect(container.querySelector(".mtrl-virtual-list__sort-handle")).not.toBeNull();
    } finally {
      list.destroy();
    }
  });

  for (const prefix of ["mtrl", "acme"] as const) {
    test(`starts a pointer drag from the default ${prefix} sort handle`, () => {
      const container = mount();
      const items = contacts(6).map((item) => {
        const control = createVirtualListSortHandle(`Reorder ${item.headline}`, prefix);
        return { ...item, trailing: { type: "control" as const, content: control } };
      });
      const list = createVirtualList({
        container,
        prefix,
        ariaLabel: "Sort contacts",
        items,
        item: { height: 56 },
      }, [selection({ mode: "single" }), materialSortable()]);
      const proto = window.HTMLElement.prototype as unknown as {
        setPointerCapture?: (id: number) => void;
        releasePointerCapture?: (id: number) => void;
      };
      const originalSet = proto.setPointerCapture;
      const originalRelease = proto.releasePointerCapture;
      proto.setPointerCapture = () => {};
      proto.releasePointerCapture = () => {};
      try {
        const handle = container.querySelector<HTMLElement>(`.${prefix}-virtual-list__sort-handle`)!;
        expect(handle).not.toBeNull();
        const pointer = (type: string, y: number): MouseEvent => {
          const event = new window.MouseEvent(type, {
            bubbles: true, cancelable: true, button: 0, buttons: 1, clientX: 10, clientY: y,
          });
          for (const [name, value] of Object.entries({ pointerId: 1, isPrimary: true, pointerType: "mouse" })) {
            Object.defineProperty(event, name, { value });
          }
          return event;
        };
        handle.dispatchEvent(pointer("pointerdown", 10));
        document.dispatchEvent(pointer("pointermove", 30));
        expect(list.isSorting()).toBe(true);
        expect(container.querySelector(`.${prefix}-virtual-list__sort-ghost`)).not.toBeNull();
      } finally {
        proto.setPointerCapture = originalSet;
        proto.releasePointerCapture = originalRelease;
        list.destroy();
      }
    });
  }

  test("rejects carousel and duplicate sortable plugins", () => {
    const container = mount();
    expect(() => createVirtualList({ container, items: contacts(4) }, [materialSortable(), materialCarousel()]))
      .toThrow('Plugin "sortable" conflicts with "carousel"');
    expect(() => createVirtualList({ container, items: contacts(4) }, [materialSortable(), materialSortable()]))
      .toThrow('Duplicate plugin: sortable');
  });
});

describe("Material Transition recipe", () => {
  test("installs insert/remove methods with Material timings and drops motion in reduced motion", () => {
    const container = mount();
    const list = createVirtualList({ container, items: contacts(4), item: { height: 56 } }, [materialTransition()]);
    try {
      expect(typeof list.removeItem).toBe("function");
      expect(typeof list.removeItems).toBe("function");
      expect(typeof list.insertItem).toBe("function");
    } finally {
      list.destroy();
    }

    const reduced = mount();
    const original = window.matchMedia;
    const originalGlobal = globalThis.matchMedia;
    const reducedMedia = (query: string) => ({ matches: query.includes("reduced-motion"), media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    Object.defineProperty(window, "matchMedia", { configurable: true, value: reducedMedia });
    Object.defineProperty(globalThis, "matchMedia", { configurable: true, value: reducedMedia });
    const reducedList = createVirtualList({ container: reduced, items: contacts(4), item: { height: 56 } }, [materialTransition()]);
    try {
      // Without animation hooks, the native synchronous item remover remains.
      expect(reducedList.items.length).toBe(4);
      reducedList.removeItem("row-1");
      expect(reducedList.items.map((item) => item.id)).not.toContain("row-1");
    } finally {
      reducedList.destroy();
      Object.defineProperty(window, "matchMedia", { configurable: true, value: original });
      Object.defineProperty(globalThis, "matchMedia", { configurable: true, value: originalGlobal });
    }
  });
});

describe("Material Carousel recipe", () => {
  test("uses Material preset defaults, keylines and carousel methods", () => {
    const container = mount(220, 360);
    const items = contacts(8).map((item) => ({
      ...item,
      leading: { type: "image" as const, content: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='40'/%3E" },
    }));
    const list = createVirtualList({
      container,
      ariaLabel: "Carousel contacts",
      items,
      orientation: "horizontal",
    }, [materialCarousel()]);
    try {
      expect(list.element.classList.contains("mtrl-virtual-list--carousel")).toBe(true);
      expect(list.element.classList.contains("mtrl-virtual-list--carousel-multi")).toBe(true);
      expect(typeof list.next).toBe("function");
      expect(typeof list.prev).toBe("function");
      expect(typeof list.goTo).toBe("function");
      expect(typeof list.getCarouselState).toBe("function");
      expect(rows(container).length).toBeGreaterThan(0);
      for (const node of rows(container)) {
        expect(node.style.width).toBeTruthy();
        expect(node.style.getPropertyValue("--vlist-carousel-role-weight")).not.toBe("");
      }
      expect(list.getCarouselState().index).toBe(0);
      list.goTo(2);
      expect(list.getCarouselState().index).toBe(2);
      expect(document.querySelectorAll(".mtrl-virtual-list--carousel").length).toBeGreaterThanOrEqual(1);
    } finally {
      list.destroy();
    }
  });

  test("rejects groups, autosize, search, sortable and page", () => {
    const container = mount(220, 360);
    const makeGroups = () => groups({
      getGroupForIndex: () => "All",
      header: { height: 40, template: (title) => `<h3>${title}</h3>` },
    });
    expect(() => createVirtualList({ container, items: contacts(4), orientation: "horizontal" }, [materialCarousel(), makeGroups()]))
      .toThrow('Plugin "carousel" conflicts with "groups"');
    expect(() => createVirtualList({ container, items: contacts(4), orientation: "horizontal" }, [materialCarousel(), autosize()]))
      .toThrow('Plugin "carousel" conflicts with "autosize"');
    expect(() => createVirtualList({ container, items: contacts(4), orientation: "horizontal" }, [materialCarousel(), materialSearch()]))
      .toThrow('Plugin "search" conflicts with "carousel"');
    expect(() => createVirtualList({ container, items: contacts(4), orientation: "horizontal" }, [materialCarousel(), materialSortable()]))
      .toThrow('Plugin "sortable" conflicts with "carousel"');
    expect(() => createVirtualList({ container, items: contacts(4), orientation: "horizontal" }, [materialCarousel(), page()]))
      .toThrow('Plugin "carousel" conflicts with "page"');
  });

  test("accepts vertical RTL lists", () => {
    const vertical = mount();
    vertical.dir = "rtl";
    vertical.style.direction = "rtl";
    const list = createVirtualList({ container: vertical, items: contacts(8), orientation: "vertical" }, []);
    try {
      expect(rows(vertical).length).toBeGreaterThan(0);
    } finally {
      list.destroy();
    }
  });
});
