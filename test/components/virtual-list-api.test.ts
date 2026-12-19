import { describe, expect, test } from "bun:test";
import { a11y, groups, scrollbar, selection } from "vlist";
import { createVirtualList, type VirtualListConfig, type VirtualListItem } from "../../src/components/virtual-list";
import { installDom } from "../utils/dom";

installDom();

type Contact = VirtualListItem & { headline: string; supportingText?: string; disabled?: boolean; department?: string };

let nextId = 0;
const mount = (width = 360, height = 224): HTMLElement => {
  class TestResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = TestResizeObserver as unknown as typeof ResizeObserver;
  Object.defineProperty(window.HTMLElement.prototype, "clientHeight", { configurable: true, get: () => height });
  Object.defineProperty(window.HTMLElement.prototype, "clientWidth", { configurable: true, get: () => width });
  const container = document.createElement("div");
  container.id = `virtual-list-${++nextId}`;
  document.body.append(container);
  return container;
};

const contacts = (count = 100): Contact[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `row-${index}`,
    headline: `Contact ${index}`,
    supportingText: index % 2 === 1 ? `Team ${index % 5}` : undefined,
    disabled: index === 1 || index === 50,
    department: index < 50 ? "Workshops" : "Volunteers",
  }));

const rows = (container: HTMLElement): HTMLElement[] =>
  Array.from(container.querySelectorAll<HTMLElement>(".mtrl-virtual-list-engine-item"));

const row = (container: HTMLElement, id: string): HTMLElement | null =>
  container.querySelector<HTMLElement>(`[data-id="${id}"]`);

describe("createVirtualList display API and options", () => {
  test("renders a display list from a container element with Material row anatomy", () => {
    const container = mount();
    const items = contacts(3);
    const list = createVirtualList({ container, items, ariaLabel: "Workshop contacts" });
    try {
      expect(list.element.parentElement).toBe(container);
      expect(list.total).toBe(3);
      expect(list.items.map((item) => item.id)).toEqual(["row-0", "row-1", "row-2"]);
      expect(list.element.classList.contains("mtrl-virtual-list")).toBe(true);
      expect(list.element.classList.contains("mtrl-list")).toBe(false);

      const viewport = list.element.querySelector(".mtrl-virtual-list-engine-viewport")!;
      const content = list.element.querySelector(".mtrl-virtual-list-engine-content")!;
      expect(viewport.classList.contains("mtrl-list")).toBe(true);
      expect(viewport.classList.contains("mtrl-list--segmented")).toBe(false);
      expect(content.classList.contains("mtrl-list__content")).toBe(true);
      expect(content.getAttribute("role")).toBe("list");
      expect(content.getAttribute("aria-label")).toBe("Workshop contacts");

      const first = row(container, "row-0")!;
      expect(first.getAttribute("role")).toBe("listitem");
      expect(first.classList.contains("mtrl-list__item")).toBe(true);
      expect(first.classList.contains("mtrl-list__item--one-line")).toBe(true);
      expect(first.dataset.lines).toBe("1");
      expect(first.style.height).toBe("56px");
      expect(first.style.transform).toBe("translateY(8px)");
      expect(first.querySelector(".mtrl-list__headline")?.textContent).toBe("Contact 0");
      expect(first.querySelector(".mtrl-list__supporting")).toBeNull();

      const second = row(container, "row-1")!;
      expect(second.classList.contains("mtrl-list__item--two-line")).toBe(true);
      expect(second.classList.contains("mtrl-list__item--disabled")).toBe(true);
      expect(second.getAttribute("aria-disabled")).toBe("true");
      expect(second.querySelector(".mtrl-list__supporting")?.textContent).toBe("Team 1");
      expect(second.style.transform).toBe("translateY(64px)");
      // A plain display list has no selection or a11y plugin methods.
      expect((list as unknown as { select?: unknown }).select).toBeUndefined();
    } finally {
      list.destroy();
    }
  });

  test("accepts a container selector and forwards every item and render option", () => {
    const container = mount();
    const list = createVirtualList({
      container: `#${container.id}`,
      items: contacts(4),
      ariaLabel: "Selector contacts",
      overscan: 8,
      variant: "segmented",
      item: { height: 72, gap: 4, striped: true },
    });
    try {
      expect(list.element.parentElement).toBe(container);
      expect(list.element.querySelector(".mtrl-list--segmented")).toBeTruthy();
      expect(list.element.querySelector(".mtrl-virtual-list-engine-content")?.getAttribute("aria-label")).toBe("Selector contacts");
      const zeroContainer = mount();
      const zero = createVirtualList({ container: zeroContainer, items: contacts(100), overscan: 0 });
      const manyContainer = mount();
      const many = createVirtualList({ container: manyContainer, items: contacts(100), overscan: 8 });
      expect(rows(manyContainer).length).toBeGreaterThan(rows(zeroContainer).length);
      zero.destroy();
      many.destroy();
      const first = row(container, "row-0")!;
      const second = row(container, "row-1")!;
      expect(first.style.height).toBe("72px");
      expect(first.style.transform).toBe("translateY(8px)");
      expect(second.style.transform).toBe("translateY(84px)");
      expect(first.dataset.segment).toBe("first");
      expect(row(container, "row-3")!.dataset.segment).toBe("last");
      expect(first.classList.contains("mtrl-virtual-list-engine-item--odd")).toBe(false);
      expect(second.classList.contains("mtrl-virtual-list-engine-item--odd")).toBe(true);
    } finally {
      list.destroy();
    }
  });

  test("segmented rows default to the core 2px gap and only/last segments", () => {
    const container = mount();
    const list = createVirtualList({ container, items: contacts(3).map((item) => ({ ...item, disabled: false })), variant: "segmented" });
    try {
      expect(row(container, "row-0")!.style.transform).toBe("translateY(8px)");
      expect(row(container, "row-1")!.style.transform).toBe("translateY(66px)");
      expect(row(container, "row-0")!.dataset.segment).toBe("first");
      expect(row(container, "row-1")!.dataset.segment).toBe("middle");
      expect(row(container, "row-2")!.dataset.segment).toBe("last");
    } finally {
      list.destroy();
    }

    const singleContainer = mount();
    const single = createVirtualList({ container: singleContainer, items: contacts(1), variant: "segmented" });
    try {
      expect(row(singleContainer, "row-0")!.dataset.segment).toBe("only");
    } finally {
      single.destroy();
    }
  });

  test("supports horizontal orientation, its own axis size and insets", () => {
    const container = mount(360, 80);
    const list = createVirtualList({ container, items: contacts(3), ariaLabel: "Horizontal contacts", orientation: "horizontal" });
    try {
      expect(list.element.classList.contains("mtrl-virtual-list-engine--horizontal")).toBe(true);
      const content = list.element.querySelector(".mtrl-virtual-list-engine-content")!;
      expect(content.getAttribute("aria-orientation")).toBe("horizontal");
      const first = row(container, "row-0")!;
      expect(first.style.transform).toBe("translateX(8px)");
      expect(first.style.width).toBe("56px");
    } finally {
      list.destroy();
    }

    const customContainer = mount(360, 80);
    const custom = createVirtualList({
      container: customContainer,
      items: contacts(3),
      orientation: "horizontal",
      item: { width: 80, height: 40, gap: 5 },
    });
    try {
      const first = row(customContainer, "row-0")!;
      const second = row(customContainer, "row-1")!;
      expect(first.style.width).toBe("80px");
      expect(first.style.transform).toBe("translateX(8px)");
      expect(second.style.transform).toBe("translateX(93px)");
    } finally {
      custom.destroy();
    }
  });

  test("keeps adapter-owned classPrefix, padding and item.template", () => {
    const container = mount();
    const config = {
      container,
      items: contacts(2),
      variant: "standard",
      classPrefix: "caller-prefix",
      padding: [40, 40, 40, 40],
      item: { height: 56, template: () => "caller template" },
    } as unknown as VirtualListConfig<Contact>;
    const list = createVirtualList(config);
    try {
      const root = list.element;
      expect(root.classList.contains("mtrl-virtual-list-engine")).toBe(true);
      expect(root.classList.contains("mtrl-virtual-list")).toBe(true);
      expect(root.className).not.toContain("caller-prefix");
      expect(root.querySelector(".caller-prefix-viewport")).toBeNull();
      const first = row(container, "row-0")!;
      expect(first.className).toContain("mtrl-virtual-list-engine-item");
      expect(first.style.transform).toBe("translateY(8px)");
      expect(first.textContent).not.toContain("caller template");
      expect(first.querySelector(".mtrl-list__headline")?.textContent).toBe("Contact 0");
    } finally {
      list.destroy();
    }
  });

  test("renders structural divider and subheader entries with core classes", () => {
    const container = mount();
    const items: VirtualListItem[] = [
      { id: "a", headline: "Alpha" },
      { id: "divider", kind: "divider", inset: true },
      { id: "header", kind: "subheader", headline: "Section" },
      { id: "b", headline: "Beta" },
    ];
    const list = createVirtualList({ container, items });
    try {
      const divider = row(container, "divider")!;
      expect(divider.classList.contains("mtrl-list__divider")).toBe(true);
      expect(divider.classList.contains("mtrl-list__divider--inset")).toBe(true);
      expect(divider.classList.contains("mtrl-list__item")).toBe(false);
      expect(divider.getAttribute("role")).toBe("separator");
      const header = row(container, "header")!;
      expect(header.classList.contains("mtrl-list__subheader")).toBe(true);
      expect(header.textContent).toContain("Section");
      expect(header.getAttribute("role")).toBe("presentation");
    } finally {
      list.destroy();
    }
  });

  test("forwards defer, reverse, scroll and measured item options", async () => {
    const container = mount();
    const deferred = createVirtualList({
      container,
      items: contacts(5),
      defer: true,
      reverse: true,
      scroll: { gutter: "stable", idleTimeout: 10 },
      item: { height: 56, estimatedHeight: 60 },
    });
    try {
      expect(deferred.total).toBe(5);
      expect(rows(container).length).toBe(0);
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      expect(rows(container).length).toBeGreaterThan(0);
      const viewport = container.querySelector(".mtrl-virtual-list-engine-viewport")!;
      expect(viewport.classList.contains("mtrl-virtual-list-engine-viewport--gutter-stable")).toBe(true);
    } finally {
      deferred.destroy();
    }

    const variableContainer = mount();
    const variable = createVirtualList({
      container: variableContainer,
      items: contacts(4),
      item: { height: (index) => (index === 1 ? 72 : 56) },
    });
    try {
      expect(row(variableContainer, "row-0")!.style.height).toBe("56px");
      expect(row(variableContainer, "row-1")!.style.height).toBe("72px");
      expect(row(variableContainer, "row-2")!.style.height).toBe("56px");
    } finally {
      variable.destroy();
    }
  });

  test("rejects a missing container and non-positive item sizes", () => {
    expect(() => createVirtualList({ container: "#missing-virtual-list", items: [] })).toThrow(/Container not found/);
    expect(() => createVirtualList({ container: mount(), items: [], item: { height: 0 } })).toThrow(/positive/);
    expect(() => createVirtualList({ container: mount(), items: [], item: { height: -4 } })).toThrow(/positive/);
  });
});

describe("plugin methods and list API", () => {
  test("selection exposes its native methods, selection:change and disabled skipping", () => {
    const container = mount();
    const list = createVirtualList({ container, items: contacts(10) }, [
      selection({ mode: "multiple", isDisabled: (item) => item.disabled === true }),
    ]);
    try {
      for (const method of [
        "select", "deselect", "toggleSelect", "selectAll", "clearSelection",
        "getSelected", "getSelectedItems", "selectNext", "selectPrevious",
      ]) {
        expect(typeof (list as unknown as Record<string, unknown>)[method]).toBe("function");
      }
      const changes: Array<Array<string | number>> = [];
      const unsubscribe = list.on("selection:change", (event) => changes.push(event.selected));
      list.select("row-0", "row-2");
      expect(list.getSelected()).toEqual(["row-0", "row-2"]);
      expect(list.getSelectedItems().map((item) => item.id)).toEqual(["row-0", "row-2"]);
      expect(row(container, "row-0")!.getAttribute("aria-selected")).toBe("true");
      expect(row(container, "row-0")!.classList.contains("mtrl-list__item--selected")).toBe(true);
      expect(changes).toEqual([["row-0", "row-2"]]);

      list.toggleSelect("row-2");
      expect(list.getSelected()).toEqual(["row-0"]);
      list.select("row-1");
      expect(list.getSelected()).toEqual(["row-0"]);
      expect(row(container, "row-1")!.getAttribute("aria-selected")).not.toBe("true");

      list.selectAll();
      expect(list.getSelected().length).toBe(9);
      expect(list.getSelected().includes("row-1")).toBe(false);
      list.clearSelection();
      expect(list.getSelected()).toEqual([]);
      unsubscribe();
      const before = changes.length;
      list.select("row-3");
      expect(changes.length).toBe(before);

      const skipped: Array<Array<string | number>> = [];
      const handler = (event: { selected: Array<string | number> }) => skipped.push(event.selected);
      list.on("selection:change", handler);
      list.off("selection:change", handler);
      list.select("row-4");
      expect(skipped).toEqual([]);
    } finally {
      list.destroy();
    }
  });

  test("a11y establishes listbox semantics and keyboard navigation", () => {
    const container = mount();
    const list = createVirtualList({ container, items: contacts(20) }, [a11y({ isDisabled: (item) => item.disabled === true })]);
    try {
      const content = list.element.querySelector<HTMLElement>(".mtrl-virtual-list-engine-content")!;
      expect(content.getAttribute("role")).toBe("listbox");
      expect(content.getAttribute("tabindex")).toBe("0");
      expect(row(container, "row-0")!.getAttribute("role")).toBe("option");
      expect(row(container, "row-0")!.getAttribute("aria-posinset")).toBe("1");
      expect(row(container, "row-0")!.getAttribute("aria-setsize")).toBe("20");

      content.focus();
      const press = (key: string) => content.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
      const activeId = () => content.getAttribute("aria-activedescendant");
      expect(activeId()).toBe(row(container, "row-0")!.id);
      press("ArrowDown");
      expect(activeId()).toBe(row(container, "row-2")!.id);
      press("ArrowUp");
      expect(activeId()).toBe(row(container, "row-0")!.id);
      press("End");
      expect(activeId()).toBe(row(container, "row-19")!.id);
      press("Home");
      expect(activeId()).toBe(row(container, "row-0")!.id);
      press("PageDown");
      expect(activeId()).toBe(row(container, "row-4")!.id);
      press("PageUp");
      expect(activeId()).toBe(row(container, "row-0")!.id);
      press("Enter");
      expect(row(container, "row-0")!.getAttribute("aria-selected")).toBe("true");
      expect(document.activeElement).toBe(content);
    } finally {
      list.destroy();
    }
  });

  test("groups and scrollbar expose their layouts, headers and methods", () => {
    const container = mount();
    const groupedItems = contacts(10).map((item, index) => ({
      ...item,
      department: index < 5 ? "Workshops" : "Volunteers",
    }));
    const list = createVirtualList({ container, items: groupedItems, variant: "segmented" }, [
      groups<Contact>({
        getGroupForIndex: (_index, item) => item?.department ?? "Workshops",
        header: {
          height: 40,
          template: (title) => {
            const heading = document.createElement("h3");
            heading.textContent = title;
            return heading;
          },
        },
      }),
      scrollbar(),
    ]);
    try {
      const layout = list.getGroupLayout();
      expect(layout.groups.map((group) => ({ key: group.key, count: group.count, first: group.firstDataIndex }))).toEqual([
        { key: "Workshops", count: 5, first: 0 },
        { key: "Volunteers", count: 5, first: 5 },
      ]);
      expect(list.element.classList.contains("mtrl-virtual-list-engine--grouped")).toBe(true);
      const displayContent = container.querySelector(".mtrl-virtual-list-engine-content")!;
      expect(displayContent.getAttribute("tabindex")).toBe("0");
      const displayHeader = container.querySelector(".mtrl-virtual-list-engine-group-header")!;
      expect(displayHeader.getAttribute("role")).toBe("listitem");
      expect(displayHeader.querySelector("h3")?.textContent).toBe("Workshops");
      expect(displayHeader.querySelector("h3")?.getAttribute("role")).toBeNull();
      expect(row(container, "row-0")!.dataset.segment).toBe("first");
      expect(row(container, "row-4")!.dataset.segment).toBe("last");
      expect(typeof list.refreshScrollbar).toBe("function");
      list.refreshScrollbar();
      const bar = container.querySelector(".mtrl-virtual-list-engine-scrollbar")!;
      expect(bar.getAttribute("role")).toBe("scrollbar");
      expect(bar.getAttribute("aria-controls")).toBe(
        container.querySelector(".mtrl-virtual-list-engine-viewport")!.id,
      );
      list.scrollToIndex(5, "start");
      expect(list.getScrollPosition()).toBeGreaterThan(0);
    } finally {
      list.destroy();
    }

    const listboxContainer = mount();
    const listbox = createVirtualList({ container: listboxContainer, items: groupedItems, ariaLabel: "Groups listbox", variant: "segmented" }, [
      groups<Contact>({
        getGroupForIndex: (_index, item) => item?.department ?? "Workshops",
        header: {
          height: 40,
          template: (title) => {
            const heading = document.createElement("h3");
            heading.textContent = title;
            return heading;
          },
        },
      }),
      selection({ mode: "single" }),
      scrollbar(),
    ]);
    try {
      const content = listboxContainer.querySelector(".mtrl-virtual-list-engine-content")!;
      expect(content.getAttribute("role")).toBe("listbox");
      expect(content.getAttribute("tabindex")).toBe("0");
      const header = listboxContainer.querySelector(".mtrl-virtual-list-engine-group-header")!;
      expect(header.getAttribute("role")).toBe("presentation");
      expect(header.querySelector("h3")?.getAttribute("role")).toBe("presentation");
      const firstRow = row(listboxContainer, "row-0")!;
      expect(firstRow.getAttribute("role")).toBe("option");
      expect(firstRow.getAttribute("aria-posinset")).toBe("1");
      expect(firstRow.getAttribute("aria-setsize")).toBe("10");
    } finally {
      listbox.destroy();
    }
  });

  test("mutates items, updates mounted rows and reports fixed-size remeasure", () => {
    const container = mount();
    const list = createVirtualList({ container, items: contacts(60), item: { height: 56 } });
    try {
      expect(list.total).toBe(60);
      expect(list.getItemAt(0)?.headline).toBe("Contact 0");
      expect(list.getIndexById("row-3")).toBe(3);
      expect(list.getIndexById("missing")).toBe(-1);

      list.appendItems([{ id: "appended", headline: "Appended" }]);
      expect(list.total).toBe(61);
      expect(list.getIndexById("appended")).toBe(60);
      list.prependItems([{ id: "prepended", headline: "Prepended" }]);
      expect(list.total).toBe(62);
      expect(list.getIndexById("prepended")).toBe(0);
      expect(list.getItemAt(1)?.id).toBe("row-0");

      list.insertItem({ id: "inserted", headline: "Inserted" }, 1);
      expect(list.total).toBe(63);
      expect(list.getIndexById("inserted")).toBe(1);
      list.updateItem("inserted", { headline: "Updated" });
      expect(list.getItemAt(1)?.headline).toBe("Updated");
      expect(row(container, "inserted")?.querySelector(".mtrl-list__headline")?.textContent ?? "Updated").toBe("Updated");
      list.removeItem("inserted");
      expect(list.getIndexById("inserted")).toBe(-1);
      expect(list.total).toBe(62);

      list.scrollToIndex(40, "start");
      expect(list.getScrollPosition()).toBeGreaterThan(0);
      expect(row(container, "prepended")).toBeNull();
      expect(list.remeasureItem(0)).toBe(false);
      expect(list.remeasureItem(-1)).toBe(false);
      expect(list.remeasureItem(1.5)).toBe(false);
      expect(list.remeasureItem(999)).toBe(false);

      list.setItems(contacts(5));
      expect(list.total).toBe(5);
      expect(list.removeItems(["row-1", "row-3"])).toBe(2);
      expect(list.total).toBe(3);
      expect(list.getIndexById("row-3")).toBe(-1);
    } finally {
      list.destroy();
    }
  });

  test("destroy is idempotent and releases rows, plugin state and listeners", () => {
    const container = mount();
    const list = createVirtualList({ container, items: contacts(10) }, [
      selection({ mode: "single" }),
      scrollbar(),
    ]);
    const changes: unknown[] = [];
    list.on("selection:change", (event) => changes.push(event));
    expect(container.children.length).toBe(1);
    expect(container.querySelectorAll(".mtrl-virtual-list-engine-item").length).toBeGreaterThan(0);
    list.destroy();
    expect(container.children.length).toBe(0);
    expect(() => list.destroy()).not.toThrow();
    expect(changes).toEqual([]);
  });
});
