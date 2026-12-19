// test/elements/accordion.test.ts - the <m-accordion-list> element around the factory
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { registerStyles } from "material/elements";
import { defineAccordionList } from "../../src/elements/accordion";
import type { AccordionColumn, AccordionComponent, AccordionRowConfig } from "../../src/components/accordion";

let dom: JSDOM;
const originalGlobals = new Map<string, PropertyDescriptor | undefined>();

beforeAll(() => {
  dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/", pretendToBeVisual: true });
  const globals = {
    window: dom.window,
    document: dom.window.document,
    Element: dom.window.Element,
    HTMLElement: dom.window.HTMLElement,
    Node: dom.window.Node,
    Event: dom.window.Event,
    CustomEvent: dom.window.CustomEvent,
    AbortController: dom.window.AbortController,
    AbortSignal: dom.window.AbortSignal,
    KeyboardEvent: dom.window.KeyboardEvent,
    MouseEvent: dom.window.MouseEvent,
    FocusEvent: dom.window.FocusEvent,
    MutationObserver: dom.window.MutationObserver,
    ShadowRoot: dom.window.ShadowRoot,
    customElements: (dom.window as unknown as { customElements: CustomElementRegistry }).customElements,
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
    requestAnimationFrame: dom.window.requestAnimationFrame.bind(dom.window),
    cancelAnimationFrame: dom.window.cancelAnimationFrame.bind(dom.window),
  };
  for (const [name, value] of Object.entries(globals)) {
    originalGlobals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { value, writable: true, configurable: true });
  }
  registerStyles({ ripple: "", accordion: "" });
  defineAccordionList();
});

afterAll(() => {
  dom.window.close();
  for (const [name, descriptor] of originalGlobals) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
});

beforeEach(() => {
  document.body.replaceChildren();
});

type Host = HTMLElement & {
  component: AccordionComponent | null;
  rows: readonly AccordionRowConfig[];
  columns: readonly AccordionColumn[];
  total: false | Record<string, unknown>;
  sort: false | "auto" | { key: string; direction?: "ascending" | "descending" };
  open: (id: string) => AccordionComponent;
  close: (id: string) => AccordionComponent;
  isOpen: (id: string) => boolean;
  getExpanded: () => string[];
  setColumns: (columns: readonly AccordionColumn[]) => AccordionComponent;
  setTotal: (total: false | Record<string, unknown>) => AccordionComponent;
  setSort: (sort: false | "auto" | { key: string; direction?: "ascending" | "descending" }) => AccordionComponent;
};

const rows = (): AccordionRowConfig[] => [
  { id: "one", title: "One", content: "First body" },
  { id: "two", title: "Two", content: "Second body" },
];

const mount = (attributes: Record<string, string> = {}): Host => {
  document.body.innerHTML = `<m-accordion-list></m-accordion-list>`;
  const host = document.querySelector("m-accordion-list") as Host;
  for (const [name, value] of Object.entries(attributes)) host.setAttribute(name, value);
  host.rows = rows();
  return host;
};

describe("<m-accordion-list>", () => {
  test("renders factory rows and forwards scalar attributes", async () => {
    const host = mount({
      variant: "plain",
      dividers: "inset",
      density: "-1",
      multiple: "",
      motion: "false",
      chevron: "start",
      expandable: "all",
      layout: "sections",
    });
    await Promise.resolve();
    const root = host.shadowRoot as ShadowRoot;
    const accordion = root.querySelector<HTMLElement>(".mtrl-accordion");
    expect(accordion).not.toBeNull();
    expect(accordion?.className).toContain("mtrl-accordion--plain");
    expect(accordion?.className).toContain("mtrl-accordion--dividers-inset");
    expect(accordion?.className).toContain("mtrl-accordion--no-motion");
    expect(accordion?.className).toContain("mtrl-accordion--chevron-start");
    expect(accordion?.style.getPropertyValue("--mtrl-density")).toBe("-1");
    expect(root.querySelectorAll(".mtrl-accordion__panel").length).toBe(2);
    expect(root.querySelectorAll(".mtrl-accordion__title").length).toBe(2);
    expect(host.rows.length).toBe(2);
    host.setAttribute("dividers", "full");
    await Promise.resolve();
    const rebuilt = host.shadowRoot as ShadowRoot;
    expect(rebuilt.querySelector(".mtrl-accordion")?.className).toContain("mtrl-accordion--dividers-full");
    expect(rebuilt.querySelectorAll(".mtrl-accordion__item").length).toBe(2);
  });

  test("updates rows and rebuilt attributes while keeping the rows", async () => {
    const host = mount();
    await Promise.resolve();
    const root = host.shadowRoot as ShadowRoot;
    expect(root.querySelectorAll(".mtrl-accordion__item").length).toBe(2);
    host.rows = [{ id: "three", title: "Three", content: "Third" }];
    expect(root.querySelectorAll(".mtrl-accordion__item").length).toBe(1);
    expect(root.querySelector(".mtrl-accordion__title")?.textContent).toBe("Three");
    host.setAttribute("variant", "surface-container");
    await Promise.resolve();
    const rebuilt = host.shadowRoot as ShadowRoot;
    expect(rebuilt.querySelector(".mtrl-accordion")?.className).toContain("mtrl-accordion--surface-container");
    expect(rebuilt.querySelectorAll(".mtrl-accordion__item").length).toBe(1);
    expect(rebuilt.querySelector(".mtrl-accordion__title")?.textContent).toBe("Three");
  });

  test("bridges API methods and open/close/toggle events", async () => {
    const host = mount();
    await Promise.resolve();
    const events: string[] = [];
    host.addEventListener("open", (event) => events.push(`open:${(event as CustomEvent).detail.id}`));
    host.addEventListener("toggle", (event) => events.push(`toggle:${(event as CustomEvent).detail.id}`));
    host.addEventListener("close", (event) => events.push(`close:${(event as CustomEvent).detail.id}`));
    host.open("one");
    expect(host.isOpen("one")).toBe(true);
    expect(events).toEqual(["open:one"]);
    const root = host.shadowRoot as ShadowRoot;
    root.querySelector<HTMLButtonElement>(".mtrl-accordion__header")?.click();
    expect(host.isOpen("one")).toBe(false);
    expect(host.getExpanded()).toEqual([]);
    expect(events).toEqual(["open:one", "close:one", "toggle:one"]);
    host.component?.destroy();
  });

  test("bridges table columns, total, sorting and sort events", async () => {
    document.body.innerHTML = `<m-accordion-list layout="table" sort="auto"></m-accordion-list>`;
    const host = document.querySelector("m-accordion-list") as Host;
    const columns: AccordionColumn[] = [
      { key: "section", title: "Section" },
      { key: "items", title: "Items", align: "end", sortable: true },
    ];
    host.columns = columns;
    host.rows = [
      { id: "beta", title: "Beta", cells: { section: "Beta", items: 10 }, content: "Beta body" },
      { id: "alpha", title: "Alpha", cells: { section: "Alpha", items: 2 }, content: "Alpha body" },
    ];
    host.total = { section: "Total", items: 12 };
    await Promise.resolve();
    const root = host.shadowRoot as ShadowRoot;
    expect(root.querySelector('[role="table"]')).not.toBeNull();
    expect(Array.from(root.querySelectorAll('[role="columnheader"]'), (cell) => cell.textContent))
      .toEqual(["Section", "Items"]);
    expect(host.columns).toEqual(columns);
    expect(host.total).toEqual({ section: "Total", items: 12 });
    expect(host.sort).toBe("auto");
    expect(Array.from(root.querySelectorAll(".mtrl-accordion__item"), (row) => row.getAttribute("data-id")))
      .toEqual(["beta", "alpha"]);
    expect(Array.from(root.querySelectorAll(".mtrl-accordion__tr--total [role=cell]"), (cell) => cell.textContent))
      .toEqual(["Total", "12"]);
    const events: string[] = [];
    host.addEventListener("sort", (event) => events.push(`${(event as CustomEvent).detail.key}:${(event as CustomEvent).detail.direction}`));
    root.querySelector<HTMLButtonElement>('[role="columnheader"] button')?.click();
    expect(events).toEqual(["items:ascending"]);
    expect(Array.from(root.querySelectorAll(".mtrl-accordion__item"), (row) => row.getAttribute("data-id")))
      .toEqual(["alpha", "beta"]);
    host.setColumns([{ key: "name", title: "Name" }, { key: "items", title: "Count", align: "end", sortable: true }]);
    expect(Array.from(root.querySelectorAll('[role="columnheader"]'), (cell) => cell.textContent))
      .toEqual(["Name", "Count"]);
    host.setTotal(false);
    expect(root.querySelector(".mtrl-accordion__tr--total")).toBeNull();
    host.setSort(false);
    expect(root.querySelector('[role="columnheader"][data-key="items"]')?.getAttribute("aria-sort")).toBe("none");
    expect(Array.from(root.querySelectorAll(".mtrl-accordion__item"), (row) => row.getAttribute("data-id")))
      .toEqual(["beta", "alpha"]);
    host.removeAttribute("sort");
    expect(host.sort).toBe(false);
    host.setAttribute("sort", "auto");
    expect(host.sort).toBe("auto");
    host.component?.destroy();
  });
});
