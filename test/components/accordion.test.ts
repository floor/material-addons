// test/components/accordion.test.ts
import { beforeEach, describe, expect, test } from "bun:test";
import { createAccordion, type AccordionColumn, type AccordionConfig, type AccordionRowConfig } from "../../src/components/accordion";
import { createAccordion as createLegacyAccordion } from "../../src/components/expansion-panel";
import { installDom } from "../utils/dom";

installDom();

const rows = (): AccordionRowConfig[] => [
  { id: "billing", title: "Billing", supportingText: "Invoices and payment methods", badge: "2", content: "Invoice body" },
  { id: "disabled", title: "Unavailable", disabled: true, content: "No entry" },
  { id: "settings", title: "Account settings", renderContent: () => "Preferences" },
  { id: "reports", title: "Reports", onAction: () => undefined, content: "Monthly summary" },
];

const mount = (config: AccordionConfig = {}) => {
  const accordion = createAccordion({ rows: rows(), ...config });
  document.body.append(accordion.element);
  return accordion;
};

const toggles = (root: HTMLElement): HTMLButtonElement[] =>
  Array.from(root.querySelectorAll<HTMLButtonElement>(".mtrl-accordion__toggle:not(:disabled)"));

const headers = (root: HTMLElement): HTMLButtonElement[] =>
  Array.from(root.querySelectorAll<HTMLButtonElement>(".mtrl-accordion__header:not(:disabled)"));

const panel = (root: HTMLElement, index: number): HTMLElement =>
  root.querySelectorAll<HTMLElement>(".mtrl-accordion__panel")[index] as HTMLElement;

beforeEach(() => {
  document.body.replaceChildren();
});

describe("accordion defaults and options", () => {
  test("renders table-shaped section rows with native disclosure semantics", () => {
    const accordion = mount();
    const root = accordion.element;
    expect(root.className).toContain("mtrl-accordion-list");
    expect(root.className).toContain("mtrl-accordion--sections");
    expect(root.className).toContain("mtrl-accordion--surface");
    expect(root.className).toContain("mtrl-accordion--dividers-full");
    expect(root.className).toContain("mtrl-accordion--chevron-end");
    expect(root.style.getPropertyValue("--mtrl-density")).toBe("0");
    const items = root.querySelectorAll<HTMLElement>(".mtrl-accordion__item");
    expect(items.length).toBe(4);
    const first = items[0]!;
    const heading = first.querySelector("h3.mtrl-accordion__heading");
    expect(heading).not.toBeNull();
    const header = heading!.querySelector<HTMLButtonElement>(".mtrl-accordion__header")!;
    expect(header.tagName).toBe("BUTTON");
    expect(header.type).toBe("button");
    expect(header.getAttribute("aria-expanded")).toBe("false");
    const title = first.querySelector<HTMLElement>(".mtrl-accordion__title")!;
    expect(title.textContent).toBe("Billing");
    expect(header.getAttribute("aria-labelledby")).toBeNull();
    expect(header.getAttribute("aria-describedby")).toBeNull();
    expect(header.textContent).toContain("Invoices and payment methods");
    expect(header.textContent).toContain("2");
    const body = panel(root, 0);
    expect(header.getAttribute("aria-controls")).toBe(body.id);
    expect(body.getAttribute("role")).toBe("region");
    expect(body.getAttribute("aria-labelledby")).toBe(title.id);
    expect(body.inert).toBe(true);
    expect(body.textContent).toBe("Invoice body");
    expect(first.querySelector(".mtrl-accordion__description")?.textContent).toBe("Invoices and payment methods");
    expect(first.querySelector(".mtrl-accordion__badge")?.textContent).toBe("2");
    expect(headers(root).length).toBe(3);
    expect(toggles(root).length).toBe(1);
    expect(items[1]!.querySelector<HTMLButtonElement>(".mtrl-accordion__header")!.disabled).toBe(true);
    expect(first.querySelectorAll(".mtrl-accordion__chevron svg").length).toBe(1);
    accordion.destroy();
  });

  test("applies density, variant, dividers, motion and layout classes", () => {
    const accordion = mount({
      density: -2,
      variant: "surface-container",
      dividers: "none",
      motion: false,
      layout: "sections",
      multiple: true,
    });
    const root = accordion.element;
    expect(root.style.getPropertyValue("--mtrl-density")).toBe("-2");
    expect(root.className).toContain("mtrl-accordion--surface-container");
    expect(root.className).toContain("mtrl-accordion--dividers-none");
    expect(root.className).toContain("mtrl-accordion--no-motion");
    expect(root.className).toContain("mtrl-accordion--sections");
    const plain = mount({ variant: "plain", dividers: "inset" }).element;
    expect(plain.className).toContain("mtrl-accordion--plain");
    expect(plain.className).toContain("mtrl-accordion--dividers-inset");
    const layout = mount({ layout: "table" }).element;
    expect(layout.className).toContain("mtrl-accordion--table");
  });

  test("supports chevron position and a custom icon", () => {
    const icon = document.createElement("span");
    icon.textContent = "arrow";
    const start = mount({ chevron: "start" }).element;
    const first = start.querySelector<HTMLButtonElement>(".mtrl-accordion__header")!;
    const firstChevron = first.querySelector(".mtrl-accordion__chevron")!;
    const firstText = first.querySelector(".mtrl-accordion__text")!;
    expect(firstChevron.compareDocumentPosition(firstText) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const splitStart = start.querySelector(".mtrl-accordion__row")!;
    expect(splitStart.firstElementChild?.className).toContain("mtrl-accordion__toggle");
    const custom = mount({ chevron: { position: "end", icon } }).element;
    expect(custom.querySelector(".mtrl-accordion__chevron")?.textContent).toBe("arrow");
    const end = mount({ chevron: "end" }).element;
    const endHeader = end.querySelector<HTMLButtonElement>(".mtrl-accordion__header")!;
    const endChevron = endHeader.querySelector(".mtrl-accordion__chevron")!;
    const endText = endHeader.querySelector(".mtrl-accordion__text")!;
    expect(endChevron.compareDocumentPosition(endText) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    expect(end.querySelector(".mtrl-accordion__row")?.lastElementChild?.className).toContain("mtrl-accordion__toggle");
  });

  test("expandable selects which rows disclose by default", () => {
    const plainRows: AccordionRowConfig[] = [
      { id: "one", title: "One" },
      { id: "two", title: "Two", content: "Two body" },
    ];
    const auto = mount({ rows: plainRows }).element;
    expect(auto.querySelectorAll(".mtrl-accordion__panel").length).toBe(1);
    expect(auto.querySelectorAll(".mtrl-accordion__header--static").length).toBe(1);
    const all = mount({ rows: plainRows, expandable: "all" }).element;
    expect(all.querySelectorAll(".mtrl-accordion__panel").length).toBe(2);
    const none = mount({ rows: plainRows, expandable: "none" }).element;
    expect(none.querySelectorAll(".mtrl-accordion__panel").length).toBe(0);
    const predicate = mount({ rows: plainRows, expandable: (row) => row.id === "one" }).element;
    expect(predicate.querySelectorAll(".mtrl-accordion__panel").length).toBe(1);
    const perRow = mount({
      rows: [
        { id: "one", title: "One", content: "Body", expandable: false },
        { id: "two", title: "Two", expandable: true },
      ],
    }).element;
    expect(perRow.querySelectorAll(".mtrl-accordion__panel").length).toBe(1);
  });

  test("validates rows", () => {
    expect(() => createAccordion({ rows: "no" as never })).toThrow(TypeError);
    expect(() => createAccordion({ rows: [{ id: "", title: "One" }] })).toThrow(TypeError);
    expect(() => createAccordion({ rows: [{ id: "a", title: "" }] })).toThrow(TypeError);
    expect(() => createAccordion({ rows: [{ id: "a", cells: { x: 1 } }] })).toThrow(TypeError);
    expect(() => createAccordion({ rows: [{ id: "a", title: "One" }, { id: "a", title: "Two" }] })).toThrow(TypeError);
  });
});

describe("accordion expanding, events and API", () => {
  test("single mode keeps one open, expands through clicks and emits open/close/toggle", () => {
    const opened: string[] = [];
    const closed: string[] = [];
    const toggled: string[] = [];
    const accordion = mount({
      rows: [
        { id: "one", title: "One", content: "One body" },
        { id: "two", title: "Two", content: "Two body" },
      ],
      onOpen: (detail) => opened.push(`${detail.id}:${detail.expanded}`),
      onClose: (detail) => closed.push(`${detail.id}:${detail.expanded}`),
      onToggle: (detail) => toggled.push(`${detail.id}:${detail.expanded}`),
    });
    const one = headers(accordion.element)[0]!;
    const two = headers(accordion.element)[1]!;
    one.click();
    expect(accordion.isOpen("one")).toBe(true);
    expect(one.getAttribute("aria-expanded")).toBe("true");
    expect(panel(accordion.element, 0).inert).toBe(false);
    expect(opened).toEqual(["one:true"]);
    expect(toggled).toEqual(["one:true"]);
    two.click();
    expect(accordion.getExpanded()).toEqual(["two"]);
    expect(one.getAttribute("aria-expanded")).toBe("false");
    expect(panel(accordion.element, 0).inert).toBe(true);
    expect(closed).toEqual(["one:false"]);
    expect(opened).toEqual(["one:true", "two:true"]);
    expect(toggled).toEqual(["one:true", "two:true"]);
    const listener = (detail: { id: string }) => opened.push(`on:${detail.id}`);
    accordion.on("open", listener);
    accordion.close("two");
    accordion.open("one");
    expect(opened).toContain("on:one");
    accordion.off("open", listener);
    accordion.close("one");
    expect(opened.filter((value) => value.startsWith("on:"))).toEqual(["on:one"]);
  });

  test("multiple mode and API open/close/toggle/openAll/closeAll/setExpanded", () => {
    let changes = 0;
    const accordion = mount({
      multiple: true,
      rows: [
        { id: "one", title: "One", content: "1" },
        { id: "two", title: "Two", content: "2" },
        { id: "off", title: "Off", disabled: true, content: "3" },
        { id: "plain", title: "Plain" },
      ],
      onOpen: () => { changes += 1; },
      onClose: () => { changes += 1; },
    });
    accordion.openAll();
    expect(accordion.getExpanded()).toEqual(["one", "two"]);
    expect(changes).toBe(2);
    accordion.close("one");
    expect(accordion.isOpen("one")).toBe(false);
    expect(changes).toBe(3);
    accordion.toggle("two");
    expect(accordion.isOpen("two")).toBe(false);
    accordion.toggle("two");
    expect(accordion.isOpen("two")).toBe(true);
    accordion.setExpanded("two", false);
    expect(changes).toBe(5);
    accordion.closeAll();
    expect(accordion.getExpanded()).toEqual([]);
    accordion.setExpanded("one", true);
    expect(accordion.isOpen("one")).toBe(true);
    const single = mount({
      rows: [
        { id: "one", title: "One", content: "1" },
        { id: "two", title: "Two", content: "2" },
      ],
    });
    single.openAll();
    expect(single.getExpanded()).toEqual(["one"]);
  });

  test("initial expanded obeys single and multiple mode and ignores disabled rows", () => {
    const configRows: AccordionRowConfig[] = [
      { id: "off", title: "Off", disabled: true, expanded: true, content: "x" },
      { id: "one", title: "One", expanded: true, content: "1" },
      { id: "two", title: "Two", expanded: true, content: "2" },
    ];
    expect(mount({ rows: configRows }).getExpanded()).toEqual(["one"]);
    expect(mount({ rows: configRows, multiple: true }).getExpanded()).toEqual(["one", "two"]);
  });

  test("renderContent is lazy and kept on collapse and destroy", () => {
    let calls = 0;
    const accordion = mount({
      rows: [{
        id: "lazy",
        title: "Lazy",
        renderContent: () => {
          calls += 1;
          const node = document.createElement("p");
          node.textContent = "Loaded";
          return node;
        },
      }],
    });
    expect(calls).toBe(0);
    const header = headers(accordion.element)[0]!;
    header.click();
    expect(calls).toBe(1);
    expect(panel(accordion.element, 0).textContent).toBe("Loaded");
    header.click();
    expect(panel(accordion.element, 0).textContent).toBe("Loaded");
    header.click();
    expect(calls).toBe(1);
    accordion.destroy();
    expect(document.body.contains(accordion.element)).toBe(false);
    accordion.destroy();
  });

  test("updateRow and setRows rebuild rows while preserving open state", () => {
    const accordion = mount({
      rows: [
        { id: "one", title: "One", content: "One body" },
        { id: "two", title: "Two", content: "Two body" },
      ],
    });
    accordion.open("one");
    accordion.updateRow("one", { title: "Updated", content: "New body" });
    expect(accordion.element.querySelector(".mtrl-accordion__title")?.textContent).toBe("Updated");
    expect(accordion.isOpen("one")).toBe(true);
    expect(panel(accordion.element, 0).textContent).toBe("New body");
    accordion.setRows([
      { id: "one", title: "One again", content: "Kept" },
      { id: "three", title: "Three", content: "New" },
    ]);
    expect(accordion.getExpanded()).toEqual(["one"]);
    expect(accordion.element.querySelectorAll(".mtrl-accordion__item").length).toBe(2);
    expect(accordion.element.textContent).not.toContain("Two");
    accordion.destroy();
  });
});

describe("accordion split headers, keyboard and focus", () => {
  test("split action and toggle are separate buttons with independent callbacks", () => {
    let actions = 0;
    const accordion = mount({
      rows: [{
        id: "reports",
        title: "Reports",
        onAction: () => { actions += 1; },
        content: "Monthly",
      }],
    });
    const action = accordion.element.querySelector<HTMLButtonElement>(".mtrl-accordion__header")!;
    const toggle = accordion.element.querySelector<HTMLButtonElement>(".mtrl-accordion__toggle")!;
    expect(action.parentElement).toBe(toggle.parentElement);
    expect(action.parentElement?.tagName).toBe("H3");
    expect(action.parentElement?.classList.contains("mtrl-accordion__heading")).toBe(true);
    expect(action.getAttribute("aria-expanded")).toBeNull();
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(action.getAttribute("aria-labelledby")).toBeNull();
    expect(toggle.getAttribute("aria-label")).toBe("Toggle Reports");
    action.click();
    expect(actions).toBe(1);
    expect(accordion.isOpen("reports")).toBe(false);
    toggle.click();
    expect(actions).toBe(1);
    expect(accordion.isOpen("reports")).toBe(true);
    accordion.destroy();
  });

  test("arrow, Home and End keys move between enabled disclosure controls", () => {
    const accordion = mount({
      rows: [
        { id: "one", title: "One", content: "1" },
        { id: "skip", title: "Skip", disabled: true, content: "x" },
        { id: "two", title: "Two", content: "2" },
        { id: "three", title: "Three", content: "3" },
      ],
    });
    const [one, two, three] = headers(accordion.element);
    const press = (target: HTMLElement, key: string) =>
      target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    one!.focus();
    press(one!, "ArrowDown");
    expect(document.activeElement).toBe(two);
    press(two!, "ArrowDown");
    expect(document.activeElement).toBe(three);
    press(three!, "ArrowDown");
    expect(document.activeElement).toBe(one);
    press(one!, "ArrowUp");
    expect(document.activeElement).toBe(three);
    press(three!, "Home");
    expect(document.activeElement).toBe(one);
    press(one!, "End");
    expect(document.activeElement).toBe(three);
    accordion.destroy();
  });

  test("closing a panel returns focus to its toggle, including in a shadow root", () => {
    const accordion = mount({
      rows: [{
        id: "one",
        title: "One",
        expanded: true,
        content: (() => {
          const input = document.createElement("input");
          return input;
        })(),
      }],
    });
    const input = accordion.element.querySelector("input")!;
    input.focus();
    accordion.close("one");
    expect(accordion.element.querySelector<HTMLButtonElement>(".mtrl-accordion__header")).toBe(document.activeElement);

    const host = document.createElement("div");
    const shadow = host.attachShadow({ mode: "open" });
    const nested = createAccordion({
      rows: [{ id: "one", title: "One", expanded: true, content: "body" }],
    });
    shadow.append(nested.element);
    document.body.append(host);
    const header = shadow.querySelector<HTMLButtonElement>(".mtrl-accordion__header")!;
    header.focus();
    nested.close("one");
    expect(shadow.activeElement).toBe(header);
    nested.destroy();
  });
});


describe("accordion review regressions", () => {
  test("updateRow expanded true follows single-expand and multiple modes", () => {
    const single = mount({
      rows: [
        { id: "one", title: "One", content: "1" },
        { id: "two", title: "Two", content: "2" },
      ],
    });
    single.open("one");
    single.updateRow("two", { expanded: true });
    expect(single.getExpanded()).toEqual(["two"]);
    expect(single.isOpen("one")).toBe(false);
    single.updateRow("two", { expanded: false });
    expect(single.getExpanded()).toEqual([]);
    single.updateRow("one", { expanded: true });
    single.updateRow("two", { expanded: true });
    expect(single.getExpanded()).toEqual(["two"]);
    single.destroy();

    const multi = mount({
      multiple: true,
      rows: [
        { id: "one", title: "One", content: "1" },
        { id: "two", title: "Two", content: "2" },
      ],
    });
    multi.open("one");
    multi.updateRow("two", { expanded: true });
    expect(multi.getExpanded()).toEqual(["one", "two"]);
    multi.destroy();
  });

  test("non-expandable onAction rows join arrow key navigation", () => {
    let actions = 0;
    const accordion = mount({
      rows: [
        { id: "first", title: "First action", onAction: () => { actions += 1; } },
        { id: "middle", title: "Middle", content: "Body" },
        { id: "last", title: "Last action", onAction: () => { actions += 1; } },
      ],
    });
    const [first, middle, last] = document.querySelectorAll<HTMLButtonElement>(".mtrl-accordion__header");
    const press = (target: HTMLElement, key: string) =>
      target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    first!.focus();
    press(first!, "ArrowDown");
    expect(document.activeElement).toBe(middle);
    press(middle!, "ArrowDown");
    expect(document.activeElement).toBe(last);
    press(last!, "ArrowDown");
    expect(document.activeElement).toBe(first);
    press(first!, "End");
    expect(document.activeElement).toBe(last);
    press(last!, "Home");
    expect(document.activeElement).toBe(first);
    first!.click();
    expect(actions).toBe(1);
    accordion.destroy();
  });
});


describe("accordion style scoping", () => {
  test("new root carries its own list class and leaves legacy accordion roots untouched", () => {
    const modern = mount();
    expect(modern.element.classList.contains("mtrl-accordion")).toBe(true);
    expect(modern.element.classList.contains("mtrl-accordion-list")).toBe(true);
    modern.destroy();
    const legacy = createLegacyAccordion({ panels: [{ value: "a", label: "A" }] });
    document.body.append(legacy.element);
    expect(legacy.element.classList.contains("mtrl-accordion")).toBe(true);
    expect(legacy.element.classList.contains("mtrl-accordion-list")).toBe(false);
    legacy.destroy();
  });
});

describe("accordion table layout and rich panels", () => {
  const tableConfig = (): AccordionConfig => ({
    layout: "table",
    columns: [
      { key: "section", title: "Section" },
      { key: "items", title: "Items", align: "end", sortable: true },
    ],
    rows: [
      { id: "alpha", title: "Alpha", cells: { section: "Alpha section", items: 2 }, children: [{ id: "alpha-one", title: "Alpha one", cells: { section: "Alpha one", items: 1 } }] },
      { id: "beta", cells: { section: "Beta section", items: 10 }, content: "Beta details" },
      { id: "gamma", cells: { section: "Gamma section", items: 1 } },
    ],
    total: { section: "Total", items: 13 },
  });

  test("renders ARIA table roles, columns, group rows, sub-rows and total", () => {
    const accordion = mount(tableConfig());
    const root = accordion.element;
    expect(root.getAttribute("role")).toBe("table");
    expect(root.querySelectorAll('[role="rowgroup"]').length).toBe(5);
    expect(Array.from(root.querySelectorAll('[role="columnheader"]')).map((node) => node.textContent)).toEqual(["Section", "Items"]);
    const headerCells = root.querySelectorAll<HTMLElement>('[role="columnheader"]');
    expect(headerCells[1]!.getAttribute("aria-sort")).toBe("none");
    expect(headerCells[1]!.classList.contains("mtrl-accordion__cell--end")).toBe(true);
    const rows = root.querySelectorAll<HTMLElement>('.mtrl-accordion__tr--group[role="row"]');
    expect(rows.length).toBe(3);
    expect(Array.from(rows[0]!.querySelectorAll('[role="cell"]')).map((cell) => cell.textContent)).toEqual(["Alpha section", "2"]);
    expect(rows[0]!.querySelector('[role="cell"]')?.classList.contains("mtrl-accordion__td--disclosure")).toBe(true);
    const staticCell = rows[2]!.querySelector<HTMLElement>('[role="cell"]')!;
    expect(staticCell.classList.contains("mtrl-accordion__td--disclosure")).toBe(false);
    expect(staticCell.querySelector(".mtrl-accordion__td-text")?.textContent).toBe("Gamma section");
    expect(rows[2]!.querySelector("button")).toBeNull();
    const button = rows[0]!.querySelector<HTMLButtonElement>(".mtrl-accordion__cell-button")!;
    const panel = rows[0]!.parentElement!.querySelector<HTMLElement>(".mtrl-accordion__panel")!;
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.getAttribute("aria-controls")).toBe(panel.id);
    expect(panel.inert).toBe(true);
    expect(panel.querySelectorAll('.mtrl-accordion__subrow[role="row"]').length).toBe(1);
    expect(panel.getAttribute("role")).toBe("presentation");
    expect(panel.querySelector(".mtrl-accordion__panel-inner")?.getAttribute("role")).toBe("presentation");
    expect(panel.querySelector(".mtrl-accordion__content")?.getAttribute("role")).toBe("presentation");
    button.click();
    expect(panel.inert).toBe(false);
    expect(root.querySelectorAll('.mtrl-accordion__subrow[role="row"]').length).toBe(1);
    const subrow = root.querySelector<HTMLElement>(".mtrl-accordion__subrow")!;
    expect(Array.from(subrow.querySelectorAll('[role="cell"]')).map((cell) => cell.textContent)).toEqual(["Alpha one", "1"]);
    expect(subrow.querySelector(".mtrl-accordion__subrow-indent")).not.toBeNull();
    const total = root.querySelector<HTMLElement>(".mtrl-accordion__tr--total")!;
    expect(Array.from(total.querySelectorAll('[role="cell"]')).map((cell) => cell.textContent)).toEqual(["Total", "13"]);
    expect(total.querySelector("button")).toBeNull();
    accordion.destroy();
  });

  test("manual sorting cycles aria-sort, emits sort events and keeps open state", () => {
    const sorts: string[] = [];
    const accordion = mount(tableConfig());
    accordion.on("sort", (detail) => sorts.push(`${detail.key}:${detail.direction}`));
    accordion.open("alpha");
    const header = accordion.element.querySelectorAll<HTMLElement>('[role="columnheader"]')[1]!;
    const sortButton = header.querySelector<HTMLButtonElement>("button")!;
    sortButton.click();
    expect(header.getAttribute("aria-sort")).toBe("ascending");
    expect(sorts).toEqual(["items:ascending"]);
    sortButton.click();
    expect(header.getAttribute("aria-sort")).toBe("descending");
    expect(sorts).toEqual(["items:ascending", "items:descending"]);
    sortButton.click();
    expect(header.getAttribute("aria-sort")).toBe("none");
    expect(sorts).toEqual(["items:ascending", "items:descending", "items:none"]);
    expect(accordion.isOpen("alpha")).toBe(true);
    expect(Array.from(accordion.element.querySelectorAll(".mtrl-accordion__item"), (item) => item.getAttribute("data-id")))
      .toEqual(["alpha", "beta", "gamma"]);
  });

  test("auto sorting reorders rows and keeps each group open", () => {
    const config = tableConfig();
    config.sort = "auto";
    const sorts: string[] = [];
    const accordion = mount({ ...config, onSort: (detail) => sorts.push(`${detail.key}:${detail.direction}`) });
    accordion.open("beta");
    let button = accordion.element.querySelector<HTMLButtonElement>('[role="columnheader"] button')!;
    button.click();
    expect(accordion.element.querySelectorAll(".mtrl-accordion__item")[0]!.getAttribute("data-id")).toBe("gamma");
    expect(accordion.isOpen("beta")).toBe(true);
    expect(sorts).toEqual(["items:ascending"]);
    button = accordion.element.querySelector<HTMLButtonElement>('[role="columnheader"] button')!;
    button.click();
    expect(accordion.element.querySelectorAll(".mtrl-accordion__item")[0]!.getAttribute("data-id")).toBe("beta");
    expect(accordion.isOpen("beta")).toBe(true);
    accordion.setSort(false);
    expect(accordion.element.querySelectorAll(".mtrl-accordion__item")[0]!.getAttribute("data-id")).toBe("alpha");
  });

  test("setColumns, setTotal and column format/width update the table", () => {
    const accordion = mount({ ...tableConfig(), total: false });
    accordion.setColumns([
      { key: "section", title: "Name", width: 200 },
      { key: "items", title: "Count", align: "end", sortable: true, format: (value, row) => row ? `${value} (${row.id})` : `${value} items` },
    ]);
    expect(Array.from(accordion.element.querySelectorAll('[role="columnheader"]'), (cell) => cell.textContent)).toEqual(["Name", "Count"]);
    const fixed = accordion.element.querySelector<HTMLElement>(".mtrl-accordion__tr--group")!;
    expect(Array.from(fixed.querySelectorAll('[role="cell"]'), (cell) => cell.textContent)).toEqual(["Alpha section", "2 (alpha)"]);
    expect(accordion.element.style.getPropertyValue("--mtrl-accordion-columns")).toContain("200px");
    accordion.setTotal({ section: "Total", items: 13 });
    const totalRow = accordion.element.querySelector<HTMLElement>(".mtrl-accordion__tr--total")!;
    expect(totalRow).not.toBeNull();
    expect(Array.from(totalRow.querySelectorAll('[role="cell"]'), (cell) => cell.textContent)).toEqual(["Total", "13 items"]);
    accordion.setTotal({ items: 13 });
    const missingTotal = accordion.element.querySelector<HTMLElement>(".mtrl-accordion__tr--total")!;
    expect(Array.from(missingTotal.querySelectorAll('[role="cell"]'), (cell) => cell.textContent)).toEqual(["", "13 items"]);
    accordion.setTotal(false);
    expect(accordion.element.querySelector(".mtrl-accordion__tr--total")).toBeNull();
    accordion.destroy();
  });


  test("rows with cells and no title use an empty first-column fallback", () => {
    const accordion = mount({
      layout: "table",
      columns: [
        { key: "section", title: "Section" },
        { key: "items", title: "Items" },
      ],
      rows: [{ id: "untitled", cells: { items: 5 } }],
    });
    expect(Array.from(accordion.element.querySelectorAll<HTMLElement>('.mtrl-accordion__tr--group [role="cell"]'), (cell) => cell.textContent))
      .toEqual(["", "5"]);
    expect(accordion.element.querySelector(".mtrl-accordion__td-text")?.textContent).toBe("");
    accordion.destroy();
  });

  test("rows with children and content render sub-rows then a spanning content row", () => {
    const accordion = mount({
      layout: "table",
      columns: [
        { key: "section", title: "Section" },
        { key: "items", title: "Items" },
      ],
      rows: [
        {
          id: "eager",
          cells: { section: "Eager", items: 2 },
          children: [{ id: "eager-sub", cells: { section: "Eager sub", items: 1 } }],
          content: "Eager panel",
        },
        {
          id: "lazy",
          cells: { section: "Lazy", items: 1 },
          children: [{ id: "lazy-sub", cells: { section: "Lazy sub", items: 1 } }],
          renderContent: () => "Lazy panel",
        },
      ],
    });
    for (const [id, expected] of [["eager", "Eager panel"], ["lazy", ""]] as const) {
      const group = accordion.element.querySelector<HTMLElement>(`[data-id="${id}"]`)!;
      const panel = group.querySelector<HTMLElement>(".mtrl-accordion__panel")!;
      expect(panel.getAttribute("role")).toBe("presentation");
      const inner = panel.querySelector<HTMLElement>(".mtrl-accordion__panel-inner")!;
      expect(inner.getAttribute("role")).toBe("presentation");
      expect(Array.from(inner.children, (node) => node.getAttribute("role"))).toEqual(["row", "row"]);
      const subrow = inner.children[0]!;
      const detail = inner.children[1]!;
      expect(subrow.classList.contains("mtrl-accordion__subrow")).toBe(true);
      expect(subrow.querySelectorAll('[role="cell"]').length).toBe(2);
      expect(detail.tagName).toBe("DIV");
      expect(detail.querySelectorAll('[role="row"]').length).toBe(0);
      const cell = detail.querySelector<HTMLElement>('.mtrl-accordion__content[role="cell"]')!;
      expect(cell.getAttribute("aria-colspan")).toBe("2");
      expect(cell.querySelectorAll('[role="row"]').length).toBe(0);
      expect(cell.textContent).toBe(expected);
      if (id === "lazy") {
        group.querySelector<HTMLButtonElement>(".mtrl-accordion__cell-button")!.click();
        expect(cell.textContent).toBe("Lazy panel");
        expect(detail.querySelectorAll('[role="row"]').length).toBe(0);
        expect(subrow.querySelectorAll('[role="row"]').length).toBe(0);
      }
    }
    accordion.destroy();
  });
  test("rich panel components survive collapse and are destroyed with the accordion", () => {
    let destroyed = 0;
    const node = document.createElement("button");
    node.type = "button";
    node.textContent = "Scaffold action";
    const accordion = mount({
      layout: "table",
      columns: [{ key: "title", title: "Title" }],
      rows: [{
        id: "one",
        title: "Rich",
        renderContent: () => ({ element: node, destroy: () => { destroyed += 1; } }),
      }],
    });
    const panel = accordion.element.querySelector<HTMLElement>(".mtrl-accordion__panel")!;
    expect(panel.getAttribute("role")).toBe("row");
    expect(panel.querySelector(".mtrl-accordion__content")?.getAttribute("role")).toBe("cell");
    expect(panel.querySelector(".mtrl-accordion__content")?.getAttribute("aria-colspan")).toBe("1");
    const button = accordion.element.querySelector<HTMLButtonElement>(".mtrl-accordion__cell-button")!;
    expect(accordion.element.contains(node)).toBe(false);
    button.click();
    expect(accordion.element.contains(node)).toBe(true);
    button.click();
    expect(accordion.element.contains(node)).toBe(true);
    expect(destroyed).toBe(0);
    accordion.destroy();
    expect(destroyed).toBe(1);
    accordion.destroy();
    expect(destroyed).toBe(1);
  });

  test("initial sort state and host-driven reordering keep open state", () => {
    const initial = mount({
      ...tableConfig(),
      sort: { key: "items", direction: "descending" },
    });
    expect(initial.element.querySelector('[role="columnheader"][data-key="items"]')?.getAttribute("aria-sort")).toBe("descending");
    initial.destroy();

    const manual = mount(tableConfig());
    manual.open("beta");
    let event = "";
    manual.on("sort", (detail) => {
      event = `${detail.key}:${detail.direction}`;
      const rows = tableConfig().rows!;
      manual.setRows([rows[1]!, rows[0]!, rows[2]!]);
    });
    const button = manual.element.querySelector<HTMLButtonElement>('[role="columnheader"] button')!;
    button.click();
    expect(event).toBe("items:ascending");
    expect(Array.from(manual.element.querySelectorAll(".mtrl-accordion__item"), (item) => item.dataset.id))
      .toEqual(["beta", "alpha", "gamma"]);
    expect(manual.isOpen("beta")).toBe(true);
    expect(manual.element.querySelector('[role="columnheader"][data-key="items"]')?.getAttribute("aria-sort")).toBe("ascending");
    manual.destroy();
  });
});
