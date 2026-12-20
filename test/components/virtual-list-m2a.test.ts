import { beforeEach, describe, expect, test } from "bun:test";
import {
  a11y,
  autosize,
  data,
  groups,
  page,
  scrollbar,
  selection,
  snapshots,
  type ScrollSnapshot,
  type VListAdapter,
} from "vlist";
import {
  createVirtualList,
  restoreVirtualListSnapshot,
  virtualListSnapshotKey,
} from "../../src/components/virtual-list";
import { installDom } from "../utils/dom";

installDom();

beforeEach(() => {
  Object.defineProperty(window.HTMLCanvasElement.prototype, "getContext", { configurable: true, value: () => null });
  window.scrollTo = (() => {}) as typeof window.scrollTo;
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
  container.id = `virtual-list-m2a-${++nextId}`;
  document.body.append(container);
  return container;
};

type Contact = {
  id: string;
  headline: string;
  supportingText?: string;
  leading?: { type: "icon" | "text"; content: string };
  trailing?: { type: "text"; content: string };
  disabled?: boolean;
  department?: string;
};

const contacts = (count = 100, extra: Partial<Contact> = {}): Contact[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `row-${index}`,
    headline: `Contact ${index}`,
    ...extra,
  }));

const rows = (container: HTMLElement): HTMLElement[] =>
  Array.from(container.querySelectorAll<HTMLElement>(".mtrl-virtual-list-engine-item"));
const row = (container: HTMLElement, id: string): HTMLElement | null =>
  container.querySelector<HTMLElement>(`[data-id="${id}"]`);
const wait = (ms = 25) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const statusOf = (container: HTMLElement) => {
  const element = container.querySelector<HTMLElement>(".mtrl-virtual-list__status");
  if (!element) return null;
  return {
    hidden: element.hidden,
    state: element.dataset.state,
    role: element.getAttribute("role"),
    live: element.getAttribute("aria-live"),
    text: element.querySelector(".mtrl-virtual-list__status-text")?.textContent,
    retry: element.querySelector<HTMLElement>(".mtrl-virtual-list__status-retry:not([hidden])"),
    indicator: Boolean(element.querySelector(".mtrl-loading-indicator:not([hidden])")),
  };
};

type Request<T> = {
  offset: number;
  limit: number;
  signal: AbortSignal;
  resolve: (value: { items: T[]; total?: number }) => void;
  reject: (error: Error) => void;
};

const controllable = <T,>() => {
  const requests: Request<T>[] = [];
  const adapter: VListAdapter<T> = {
    read: ({ offset, limit, signal }) => new Promise((resolve, reject) => {
      requests.push({ offset, limit, signal, resolve, reject });
    }),
  };
  return { adapter, requests };
};

const dataContacts = (offset: number, count: number): Contact[] =>
  Array.from({ length: count }, (_, index) => {
    const id = offset + index;
    return {
      id: `data-${id}`,
      headline: `Data ${id}`,
      supportingText: id % 2 === 0 ? `Team ${id % 5}` : undefined,
      leading: { type: "icon", content: "<svg></svg>" },
    };
  });

describe("AutoSize and Material row geometry", () => {
  test("uses estimatedHeight/estimatedWidth instead of the default fixed size", () => {
    const vertical = mount();
    const verticalList = createVirtualList({
      container: vertical,
      items: contacts(4),
      item: { estimatedHeight: 80 },
    }, [autosize()]);
    try {
      const list = rows(vertical);
      expect(list.map((item) => item.style.transform)).toEqual([
        "translateY(8px)", "translateY(88px)", "translateY(168px)", "translateY(248px)",
      ]);
      // AutoSize clears the phase-2 size so the ResizeObserver can measure content.
      expect(list.every((item) => item.style.height === "")).toBe(true);
      expect((verticalList as unknown as { isMeasured(index: number): boolean }).isMeasured(0)).toBe(false);
    } finally {
      verticalList.destroy();
    }

    const horizontal = mount(80, 360);
    const horizontalList = createVirtualList({
      container: horizontal,
      items: contacts(4),
      orientation: "horizontal",
      item: { estimatedWidth: 120 },
    }, [autosize()]);
    try {
      expect(rows(horizontal).map((item) => item.style.transform)).toEqual([
        "translateX(8px)", "translateX(128px)", "translateX(248px)", "translateX(368px)",
      ]);
      expect(rows(horizontal).every((item) => item.style.width === "")).toBe(true);
    } finally {
      horizontalList.destroy();
    }
  });

  test("offers the AutoSize preset without a fixed size or estimate", () => {
    const container = mount();
    const list = createVirtualList({ container, items: contacts(4) }, [autosize()]);
    try {
      expect(rows(container).map((item) => item.style.transform)).toEqual([
        "translateY(8px)", "translateY(64px)", "translateY(120px)", "translateY(176px)",
      ]);
      expect(rows(container).every((item) => item.style.height === "")).toBe(true);
    } finally {
      list.destroy();
    }
  });

  test("keeps an explicit fixed size when an estimate is also supplied", () => {
    const container = mount();
    const list = createVirtualList({
      container,
      items: contacts(3),
      item: { height: 56, estimatedHeight: 80 },
    }, [autosize()]);
    try {
      expect(rows(container).map((item) => item.style.transform)).toEqual([
        "translateY(8px)", "translateY(64px)", "translateY(120px)",
      ]);
    } finally {
      list.destroy();
    }
  });

  test("applies segmented top alignment from the 80px measured height", () => {
    const container = mount();
    const list = createVirtualList({
      container,
      items: contacts(4),
      variant: "segmented",
      item: { height: (index) => (index === 1 ? 88 : 72) },
    });
    try {
      expect(row(container, "row-0")!.classList.contains("mtrl-list__item--top-aligned")).toBe(false);
      expect(row(container, "row-1")!.classList.contains("mtrl-list__item--top-aligned")).toBe(true);
      expect(row(container, "row-2")!.classList.contains("mtrl-list__item--top-aligned")).toBe(false);
    } finally {
      list.destroy();
    }

    const standard = mount();
    const plain = createVirtualList({ container: standard, items: contacts(2), item: { height: 88 } });
    try {
      expect(rows(standard).every((item) => !item.classList.contains("mtrl-list__item--top-aligned"))).toBe(true);
    } finally {
      plain.destroy();
    }
  });

  test("uses the segmented default gap unless the caller sets item.gap", () => {
    const container = mount();
    const list = createVirtualList({ container, items: contacts(3), variant: "segmented", item: { height: 56 } });
    try {
      expect(rows(container).map((item) => item.style.transform)).toEqual([
        "translateY(8px)", "translateY(66px)", "translateY(124px)",
      ]);
      // The CSS-gap probe is removed before the list mounts.
      expect(container.children.length).toBe(1);
    } finally {
      list.destroy();
    }

    const custom = mount();
    const customList = createVirtualList({
      container: custom,
      items: contacts(3),
      variant: "segmented",
      item: { height: 56, gap: 8 },
    });
    try {
      expect(rows(custom).map((item) => item.style.transform)).toEqual([
        "translateY(8px)", "translateY(72px)", "translateY(136px)",
      ]);
    } finally {
      customList.destroy();
    }
  });

  test("sets Material media slot sizes and lets AutoSize measure cross-threshold rows", () => {
    const container = mount();
    const items: Contact[] = [
      { id: "video", headline: "Video", leading: { type: "icon", content: "<svg></svg>" } },
      { id: "three", headline: "Three line", supportingText: "Second line" },
    ];
    const list = createVirtualList({
      container,
      items: [{ ...items[0]!, kind: "item" }, items[1]!] as Contact[],
      item: { estimatedHeight: 72 },
    }, [autosize()]);
    try {
      const videoRow = row(container, "video")!;
      expect(videoRow.querySelector(".mtrl-list__leading--icon")?.children.length).toBe(1);
      const three = row(container, "three")!;
      expect(three.classList.contains("mtrl-list__item--two-line")).toBe(true);
      // Simulate the autosize observer pinning a measured height above 80px.
      const segmented = mount();
      const segmentedList = createVirtualList({
        container: segmented,
        items: contacts(2),
        variant: "segmented",
        item: { estimatedHeight: 56 },
      }, [autosize()]);
      try {
        const target = row(segmented, "row-0")!;
        target.style.height = "96px";
        (segmentedList as unknown as { setMeasuredSize(index: number, size: number): void }).setMeasuredSize(0, 96);
        (segmentedList as unknown as { remeasure(index?: number): void }).remeasure();
        expect(target.style.height).toBe("");
      } finally {
        segmentedList.destroy();
      }
    } finally {
      list.destroy();
    }
  });
});

describe("Data plugin and status area", () => {
  test("renders loading, empty, error and retry with status text and core components", async () => {
    const { adapter, requests } = controllable<Contact>();
    const container = mount();
    const list = createVirtualList({
      container,
      item: { height: 56 },
      status: { loading: "Loading contacts…", empty: "Nobody here", error: "Network down", retry: "Try again" },
    }, [data({ adapter, total: 200 })]);
    try {
      await wait(5);
      expect(statusOf(container)).toMatchObject({
        hidden: false, state: "loading", role: "status", live: "polite", text: "Loading contacts…", indicator: true,
      });
      expect(statusOf(container)!.retry).toBeNull();
      expect(list.element.getAttribute("aria-busy")).toBe("true");
      expect(requests.map((request) => request.offset)).toEqual([0]);

      requests.shift()!.reject(new Error("offline"));
      await wait(10);
      expect(statusOf(container)).toMatchObject({
        hidden: false, state: "error", role: "alert", live: "assertive", text: "Network down", indicator: false,
      });
      const retry = statusOf(container)!.retry!;
      expect(retry.textContent).toContain("Try again");
      expect(retry.tagName).toBe("BUTTON");

      retry.click();
      await wait(10);
      expect(statusOf(container)).toMatchObject({ hidden: false, state: "loading", text: "Loading contacts…", indicator: true });
      expect(statusOf(container)!.retry).toBeNull();
      expect(requests.length).toBe(2);
      expect(requests[1]!.offset).toBe(0);
      expect(list.element.getAttribute("aria-busy")).toBe("true");

      requests[1]!.resolve({ items: dataContacts(0, 50), total: 200 });
      await wait(20);
      expect(statusOf(container)).toMatchObject({ hidden: true, state: "idle", role: "status", live: "polite", text: "", indicator: false, retry: null });
      expect(list.element.getAttribute("aria-busy")).toBeNull();
      expect(rows(container).length).toBeGreaterThan(0);
      expect(row(container, "data-0")?.querySelector(".mtrl-list__headline")?.textContent).toBe("Data 0");
    } finally {
      list.destroy();
    }
  });

  test("presents the empty state and lets status:false omit the area", async () => {
    const container = mount();
    const list = createVirtualList({ container, item: { height: 56 } }, [
      data({ adapter: { read: async () => ({ items: [], total: 0 }) } }),
    ]);
    try {
      await wait(20);
      expect(statusOf(container)).toMatchObject({
        hidden: false, state: "empty", role: "status", live: "polite", text: "No items", retry: null, indicator: false,
      });
    } finally {
      list.destroy();
    }

    const plain = mount();
    const plainList = createVirtualList({ container: plain, item: { height: 56 }, status: false }, [
      data({ adapter: { read: async () => ({ items: dataContacts(0, 5), total: 5 }) } }),
    ]);
    try {
      await wait(20);
      expect(statusOf(plain)).toBeNull();
      expect(row(plain, "data-0")?.querySelector(".mtrl-list__headline")?.textContent).toBe("Data 0");
    } finally {
      plainList.destroy();
    }
  });

  test("paints inert placeholder rows safely and replaces them when the page arrives", async () => {
    const requests: Request<Contact>[] = [];
    const adapter: VListAdapter<Contact> = {
      read: ({ offset, limit, signal }) => {
        if (offset === 0) {
          return Promise.resolve({ items: dataContacts(0, 50), total: 500 });
        }
        return new Promise((resolve, reject) => {
          requests.push({ offset, limit, signal, resolve, reject });
        });
      },
    };
    const container = mount();
    const list = createVirtualList({ container, item: { height: 56 } }, [data({ adapter, total: 500 })]);
    try {
      await wait(20);
      list.scrollToIndex(300, "start");
      await wait(80);
      expect(requests.length).toBeGreaterThan(0);
      const placeholders = Array.from(container.querySelectorAll<HTMLElement>(".mtrl-virtual-list-engine-item--placeholder"));
      expect(placeholders.length).toBeGreaterThan(0);
      const placeholder = placeholders[0]!;
      expect(placeholder.classList.contains("mtrl-list__item--placeholder")).toBe(true);
      expect(placeholder.hasAttribute("inert")).toBe(true);
      expect(placeholder.getAttribute("aria-hidden")).toBe("true");
      expect(placeholder.getAttribute("aria-disabled")).toBe("true");
      expect(placeholder.querySelector(".mtrl-list__leading")).toBeNull();
      expect(placeholder.querySelector(".mtrl-list__headline")?.textContent).toMatch(/^x+$/);

      const pending = [...requests];
      for (const request of pending) {
        request.resolve({ items: dataContacts(request.offset, request.limit), total: 500 });
      }
      await wait(80);
      expect(placeholders.length).toBeGreaterThan(0);
      expect(container.querySelector(".mtrl-virtual-list-engine-item--placeholder")).toBeNull();
      const dataRow = container.querySelector<HTMLElement>("[data-id='data-300']");
      expect(dataRow).not.toBeNull();
      expect(dataRow!.querySelector(".mtrl-list__headline")?.textContent).toBe("Data 300");
      expect(dataRow!.querySelector(".mtrl-list__leading--icon")).not.toBeNull();
      expect(dataRow!.querySelector(".mtrl-list__supporting")?.textContent).toBe("Team 0");
      expect(dataRow!.hasAttribute("inert")).toBe(false);
      expect(dataRow!.getAttribute("aria-hidden")).toBeNull();
      expect(dataRow!.getAttribute("aria-disabled")).toBeNull();
      expect(dataRow!.classList.contains("mtrl-list__item--placeholder")).toBe(false);
    } finally {
      list.destroy();
    }
  });

  test("Data + AutoSize paints placeholders from estimates and measures loaded rows", async () => {
    const { adapter, requests } = controllable<Contact>();
    const container = mount();
    const list = createVirtualList({ container, item: { estimatedHeight: 72 } }, [
      autosize(),
      data({ adapter, total: 200 }),
    ]);
    try {
      await wait(5);
      expect(statusOf(container)?.state).toBe("loading");
      requests.shift()!.resolve({ items: dataContacts(0, 50), total: 200 });
      await wait(30);
      expect(statusOf(container)?.hidden).toBe(true);
      expect(rows(container).length).toBeGreaterThan(0);
      expect(rows(container).every((item) => item.style.height === "")).toBe(true);
      expect(rows(container).map((item) => item.style.transform).slice(0, 2)).toEqual([
        "translateY(8px)", "translateY(80px)",
      ]);

      list.scrollToIndex(150, "start");
      await wait(100);
      const placeholders = container.querySelectorAll<HTMLElement>(".mtrl-virtual-list-engine-item--placeholder");
      expect(placeholders.length).toBeGreaterThan(0);
      expect([...placeholders].every((item) => item.hasAttribute("inert"))).toBe(true);
      for (const request of [...requests]) {
        request.resolve({ items: dataContacts(request.offset, request.limit), total: 200 });
      }
      await wait(80);
      expect(container.querySelector(".mtrl-virtual-list-engine-item--placeholder")).toBeNull();
      const loaded = container.querySelector<HTMLElement>("[data-id='data-150']");
      expect(loaded?.querySelector(".mtrl-list__leading--icon")).not.toBeNull();
    } finally {
      list.destroy();
    }
  });
});

describe("Page and Page + Groups", () => {
  test("uses the document scrollport and keeps scrollPadding live", () => {
    let inset = 64;
    const container = mount();
    const calls: Array<{ top: number; left: number }> = [];
    window.scrollTo = ((options: ScrollToOptions | number, y?: number) => {
      if (typeof options === "number") calls.push({ left: options, top: y ?? 0 });
      else calls.push({ left: options.left ?? 0, top: options.top ?? 0 });
    }) as typeof window.scrollTo;
    const list = createVirtualList({
      container,
      items: contacts(40),
      item: { height: 56 },
    }, [page({ scrollPadding: { top: () => inset } })]);
    try {
      expect(list.element.classList.contains("mtrl-virtual-list-engine--page")).toBe(true);
      expect(list.element.style.overflow).toBe("visible");
      expect(list.element.style.height).toBe("auto");
      expect(list.element.style.getPropertyValue("--vlist-page-pad")).toBe("64px");
      const viewport = list.element.querySelector<HTMLElement>(".mtrl-virtual-list-engine-viewport")!;
      expect(viewport.style.overflow).toBe("");

      list.scrollToIndex(20, "start");
      expect(list.element.style.getPropertyValue("--vlist-page-pad")).toBe("64px");
      expect(calls.length).toBeGreaterThan(0);

      inset = 96;
      list.scrollToIndex(30, "start");
      expect(list.element.style.getPropertyValue("--vlist-page-pad")).toBe("96px");
      expect(calls.at(-1)!.top).toBeGreaterThan(calls[0]!.top);
    } finally {
      list.destroy();
    }
  });

  test("Page + Groups keeps the sticky header under the live app-bar inset", async () => {
    let inset = 64;
    const container = mount();
    const items = contacts(60).map((item, index) => ({ ...item, department: index < 30 ? "Workshops" : "Volunteers" }));
    const list = createVirtualList({
      container,
      items,
      variant: "segmented",
      item: { height: 56 },
      ariaLabel: "Grouped page",
    }, [
      page({ scrollPadding: { top: () => inset, bottom: () => 24 } }),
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
    ]);
    try {
      await wait();
      const root = list.element;
      expect(root.classList.contains("mtrl-virtual-list-engine--page")).toBe(true);
      expect(root.classList.contains("mtrl-virtual-list-engine--grouped")).toBe(true);
      const sticky = container.querySelector<HTMLElement>(".mtrl-virtual-list-engine-sticky-header")!;
      expect(sticky.style.position).toBe("sticky");
      expect(sticky.style.top).toBe("64px");
      expect(root.style.getPropertyValue("--vlist-page-pad")).toBe("64px");

      inset = 88;
      list.scrollToIndex(35, "start");
      expect(sticky.style.top).toBe("88px");
      expect(root.style.getPropertyValue("--vlist-page-pad")).toBe("88px");

      const header = container.querySelector<HTMLElement>(".mtrl-virtual-list-engine-group-header")!;
      expect(["Workshops", "Volunteers"]).toContain(header.textContent);
      expect(header.getAttribute("role")).toBe("listitem");
      const dataRow = container.querySelector<HTMLElement>(".mtrl-virtual-list-engine-item")!;
      expect(dataRow.getAttribute("role")).toBe("listitem");
      expect(["first", "middle", "last", "only"]).toContain(dataRow.dataset.segment ?? "");
    } finally {
      list.destroy();
    }
  });
});

describe("Snapshots and Selection + Snapshots", () => {
  test("scopes the snapshot key by dataset, order, filter and revision", () => {
    const base = { dataset: "contacts", order: "name", filter: "team=workshop", revision: 3 };
    expect(virtualListSnapshotKey(base)).toBe(virtualListSnapshotKey({ ...base }));
    expect(virtualListSnapshotKey(base)).not.toBe(virtualListSnapshotKey({ ...base, dataset: "archive" }));
    expect(virtualListSnapshotKey(base)).not.toBe(virtualListSnapshotKey({ ...base, order: "recent" }));
    expect(virtualListSnapshotKey(base)).not.toBe(virtualListSnapshotKey({ ...base, filter: "all" }));
    expect(virtualListSnapshotKey(base)).not.toBe(virtualListSnapshotKey({ ...base, revision: 4 }));
  });

  test("restores an anchor after a density change and drops obsolete selection/focus IDs without stealing focus", async () => {
    const first = mount();
    const items = contacts(60);
    const list = createVirtualList({
      container: first,
      items,
      item: { height: 56 },
      ariaLabel: "Snapshot contacts",
    }, [
      selection({ mode: "multiple" }),
      snapshots({ restorePosition: "anchor" }),
    ]);
    let snapshot: ScrollSnapshot;
    try {
      (list as unknown as { select(...ids: Array<string | number>): void }).select("row-2", "row-5");
      list.scrollToIndex(20, "start");
      await wait();
      snapshot = (list as unknown as { getScrollSnapshot(): import("vlist").ScrollSnapshot }).getScrollSnapshot();
      expect(snapshot.total).toBe(60);
      expect((snapshot as { selectedIds?: Array<string | number> }).selectedIds).toEqual(["row-2", "row-5"]);
    } finally {
      list.destroy();
    }

    // A density change: every row is 72px instead of 56px.
    const denser = mount();
    const denserList = createVirtualList({
      container: denser,
      items,
      item: { height: 72 },
      ariaLabel: "Snapshot contacts",
    }, [
      selection({ mode: "multiple" }),
      snapshots({ restorePosition: "anchor" }),
    ]);
    const outside = document.createElement("button");
    outside.textContent = "Outside";
    document.body.append(outside);
    outside.focus();
    try {
      let restoringSeen = false;
      const target = denserList as unknown as {
        restoreScroll: (value: unknown, restoreSelection?: boolean) => Promise<void>;
        getSelected(): Array<string | number>;
        getScrollPosition(): number;
      };
      const original = target.restoreScroll.bind(denserList);
      target.restoreScroll = async (value: unknown, restoreSelection?: boolean) => {
        restoringSeen = denserList.element.classList.contains("mtrl-virtual-list--restoring");
        return original(value, restoreSelection);
      };
      const stale = {
        ...snapshot!,
        selectedIds: ["row-2", "missing-id", "row-5"],
        focusedId: "also-missing",
      };
      // Delete row-2 from this dataset before restoring.
      const dataset = items.filter((item) => item.id !== "row-2");
      (denserList as unknown as { setItems(next: Contact[]): void }).setItems(dataset);
      await restoreVirtualListSnapshot(denserList as unknown as Parameters<typeof restoreVirtualListSnapshot>[0], stale, {
        isValidId: (id) => denserList.getIndexById(id) >= 0,
      });
      expect(restoringSeen).toBe(true);
      expect(denserList.element.classList.contains("mtrl-virtual-list--restoring")).toBe(false);
      expect(target.getSelected()).toEqual(["row-5"]);
      expect(target.getScrollPosition()).toBeGreaterThan(0);
      expect(document.activeElement).toBe(outside);
      expect((denserList as unknown as { getScrollSnapshot(): { total: number; focusedId?: unknown } }).getScrollSnapshot().focusedId).toBeUndefined();
    } finally {
      outside.remove();
      denserList.destroy();
    }
  });

  test("returns false when the list has no snapshots plugin", async () => {
    const container = mount();
    const list = createVirtualList({ container, items: contacts(3) });
    try {
      expect(await restoreVirtualListSnapshot(list, { index: 0, offsetInItem: 0, total: 3 })).toBe(false);
    } finally {
      list.destroy();
    }
  });
});

describe("M2a lifecycle and recycling cases", () => {
  test("two lists keep independent rows, IDs, selection and teardown", () => {
    const first = mount();
    const second = mount();
    const a = createVirtualList({ container: first, items: contacts(5), ariaLabel: "First list" }, [
      selection({ mode: "single" }),
    ]);
    const b = createVirtualList({ container: second, items: contacts(5), ariaLabel: "Second list" }, [
      selection({ mode: "single" }),
    ]);
    try {
      const ids = [...first.querySelectorAll("[role=option]"), ...second.querySelectorAll("[role=option]")]
        .map((element) => (element as HTMLElement).id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.every(Boolean)).toBe(true);
      const select = (list: unknown, id: string) => (list as { select(id: string): void }).select(id);
      select(a, "row-1");
      select(b, "row-3");
      expect((a as unknown as { getSelected(): string[] }).getSelected()).toEqual(["row-1"]);
      expect((b as unknown as { getSelected(): string[] }).getSelected()).toEqual(["row-3"]);
      expect(row(first, "row-1")!.getAttribute("aria-selected")).toBe("true");
      expect(row(first, "row-3")!.getAttribute("aria-selected")).not.toBe("true");

      a.destroy();
      expect(first.children.length).toBe(0);
      expect(row(second, "row-0")?.querySelector(".mtrl-list__headline")?.textContent).toBe("Contact 0");
      expect(row(second, "row-3")!.getAttribute("aria-selected")).toBe("true");
    } finally {
      a.destroy();
      b.destroy();
    }
  });

  test("empty-to-visible updates rows, segments and the tab stop", async () => {
    const container = mount();
    const list = createVirtualList({ container, items: [], variant: "segmented", item: { height: 56 } });
    try {
      expect(rows(container).length).toBe(0);
      expect(container.querySelector(".mtrl-virtual-list-engine-content")?.getAttribute("tabindex")).toBe("0");
      list.appendItems(contacts(3));
      await wait();
      expect(rows(container).length).toBe(3);
      expect(row(container, "row-0")!.dataset.segment).toBe("first");
      expect(row(container, "row-1")!.dataset.segment).toBe("middle");
      expect(row(container, "row-2")!.dataset.segment).toBe("last");
      expect(row(container, "row-1")!.style.transform).toBe("translateY(66px)");

      list.setItems([]);
      await wait();
      expect(rows(container).length).toBe(0);
      list.setItems(contacts(1));
      await wait();
      expect(rows(container).length).toBe(1);
      expect(row(container, "row-0")!.dataset.segment).toBe("only");
    } finally {
      list.destroy();
    }
  });

  test("identical-object pool reuse repaints the returned host for the same object", async () => {
    const shared: Contact = { id: "shared", headline: "Shared object", supportingText: "Returning" };
    const items: Contact[] = [
      shared,
      ...contacts(80).map((item) => ({ ...item, id: `row-${item.id.split("-")[1]}` })),
    ];
    const container = mount();
    const list = createVirtualList({ container, items, item: { height: 72 } });
    try {
      const before = row(container, "shared")!;
      expect(before.querySelector(".mtrl-list__headline")?.textContent).toBe("Shared object");
      expect(before.querySelector(".mtrl-list__supporting")?.textContent).toBe("Returning");
      list.scrollToIndex(60, "start");
      await wait();
      expect(row(container, "shared")).toBeNull();
      list.scrollToIndex(0, "start");
      await wait();
      const after = row(container, "shared")!;
      expect(after).not.toBeNull();
      expect(after.querySelector(".mtrl-list__headline")?.textContent).toBe("Shared object");
      expect(after.querySelector(".mtrl-list__supporting")?.textContent).toBe("Returning");
      expect(after.classList.contains("mtrl-list__item")).toBe(true);
      expect(after.classList.contains("mtrl-list__item--two-line")).toBe(true);
      expect(after.hasAttribute("inert")).toBe(false);
      expect(after.getAttribute("data-lines")).toBe("2");
      expect(after.dataset.segment).toBeUndefined();
    } finally {
      list.destroy();
    }
  });

  test("in-place item swaps repaint the moved rows cleanly", async () => {
    const support: Contact = { id: "support", headline: "Support", supportingText: "Second line", disabled: true };
    const plain: Contact = { id: "plain", headline: "Plain" };
    const listItems = [support, plain];
    const container = mount();
    const list = createVirtualList({ container, items: listItems, item: { height: 72 } });
    try {
      expect(row(container, "support")!.style.transform).toBe("translateY(8px)");
      expect(row(container, "plain")!.style.transform).toBe("translateY(80px)");
      const swapped = [plain, support];
      list.setItems(swapped);
      await wait();
      const plainRow = row(container, "plain")!;
      const supportRow = row(container, "support")!;
      expect(plainRow.style.transform).toBe("translateY(8px)");
      expect(supportRow.style.transform).toBe("translateY(80px)");
      expect(plainRow.querySelector(".mtrl-list__headline")?.textContent).toBe("Plain");
      expect(supportRow.querySelector(".mtrl-list__headline")?.textContent).toBe("Support");
      expect(supportRow.querySelector(".mtrl-list__supporting")?.textContent).toBe("Second line");
      expect(supportRow.classList.contains("mtrl-list__item--disabled")).toBe(true);
      expect(supportRow.getAttribute("aria-disabled")).toBe("true");
      expect(plainRow.classList.contains("mtrl-list__item--disabled")).toBe(false);
      expect(plainRow.getAttribute("aria-disabled")).toBeNull();
      expect(plainRow.classList.contains("mtrl-list__item--two-line")).toBe(false);
    } finally {
      list.destroy();
    }
  });

  test("recycled headings keep header and row classes, roles and content apart", async () => {
    const items = contacts(60).map((item, index) => ({
      ...item,
      department: index < 30 ? "Workshops" : "Volunteers",
    }));
    const container = mount();
    const makeHeader = (title: string) => {
      const heading = document.createElement("h3");
      heading.textContent = title;
      return heading;
    };
    const list = createVirtualList({ container, items, variant: "segmented", item: { height: 56 } }, [
      groups<Contact>({
        getGroupForIndex: (_index, item) => item?.department ?? "Workshops",
        header: { height: 40, template: makeHeader },
      }),
      selection({ mode: "single" }),
    ]);
    try {
      for (const index of [35, 0, 58, 2, 35, 0]) {
        list.scrollToIndex(index, "start");
        await wait();
        const mounted = [...container.querySelectorAll<HTMLElement>("[data-id]")];
        for (const item of mounted) {
          const id = item.getAttribute("data-id")!;
          const isHeader = id.startsWith("__group_header_");
          expect(item.classList.contains("mtrl-virtual-list-engine-group-header")).toBe(isHeader);
          if (isHeader) {
            expect(item.getAttribute("role")).toBe("presentation");
            expect(item.classList.contains("mtrl-list__item")).toBe(false);
            expect(item.querySelector("h3")?.textContent).toMatch(/^(Workshops|Volunteers)$/);
            expect(item.querySelector("h3")?.getAttribute("role")).toBe("presentation");
          } else {
            expect(item.classList.contains("mtrl-list__item")).toBe(true);
            expect(item.getAttribute("role")).toBe("option");
            expect(item.querySelector(".mtrl-list__headline")?.textContent).toBe(`Contact ${id.split("-")[1]}`);
          }
        }
      }
    } finally {
      list.destroy();
    }
  });

  test("teardown removes pending data, status, rows and observers", async () => {
    const { adapter, requests } = controllable<Contact>();
    const container = mount();
    const list = createVirtualList({ container, item: { estimatedHeight: 72 } }, [
      autosize(),
      data({ adapter, total: 100 }),
    ]);
    await wait(5);
    expect(requests.length).toBe(1);
    const observer = TestResizeObserver.instances.at(-1);
    list.destroy();
    expect(container.children.length).toBe(0);
    expect(container.querySelector(".mtrl-virtual-list__status")).toBeNull();
    // A late response after destroy must not repaint into the removed root.
    requests[0]!.resolve({ items: dataContacts(0, 50), total: 100 });
    await wait(20);
    expect(container.children.length).toBe(0);
    expect(() => list.destroy()).not.toThrow();
    if (observer) expect(observer.disconnected).toBe(true);
  });
});
