import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { createPaginator } from "../../src/components/paginator";
import { installDom } from "../utils/dom";

const mount = (config = {}) => {
  const paginator = createPaginator(config);
  document.body.append(paginator.element);
  return paginator;
};

const dotButtons = (paginator: ReturnType<typeof mount>) =>
  [...paginator.element.querySelectorAll(".mtrl-paginator__dot")] as HTMLButtonElement[];

const key = (target: EventTarget, key: string): KeyboardEvent => {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
};

describe("createPaginator", () => {
  installDom();

  test("range look defaults: Items per page select, range, previous and next", () => {
    const paginator = mount();
    expect(paginator.element.localName).toBe("nav");
    expect(paginator.element.getAttribute("aria-label")).toBe("Pagination");
    expect(paginator.element.classList.contains("mtrl-paginator--range")).toBe(true);
    expect([paginator.getPage(), paginator.getPageSize(), paginator.getTotal(), paginator.getPageCount()]).toEqual([1, 25, 0, 1]);
    expect(paginator.getRange()).toEqual({ start: 0, end: 0, total: 0, page: 1, pageSize: 25 });
    expect(paginator.range?.textContent).toBe("0–0 of 0");
    expect(paginator.select).toBeDefined();
    expect(paginator.select!.getOptions().map((option) => option.id)).toEqual(["10", "25", "50", "100"]);
    expect(paginator.select!.getValue()).toBe("25");
    expect(paginator.element.textContent).toContain("Items per page");
    const prev = paginator.element.querySelector(".mtrl-paginator__button--prev") as HTMLButtonElement;
    const next = paginator.element.querySelector(".mtrl-paginator__button--next") as HTMLButtonElement;
    expect(prev.getAttribute("aria-label")).toBe("Previous page");
    expect(next.getAttribute("aria-label")).toBe("Next page");
    expect(prev.disabled).toBe(true);
    expect(next.disabled).toBe(true);
    expect(paginator.element.querySelector(".mtrl-paginator__dots")).toBeNull();
    paginator.destroy();
  });

  test("the range uses an en dash and follows the page", () => {
    const paginator = mount({ page: 1, pageSize: 10, total: 100 });
    expect(paginator.range?.textContent).toBe("1–10 of 100");
    expect(paginator.getPageCount()).toBe(10);
    expect(paginator.goTo(2)).toBe(true);
    expect(paginator.range?.textContent).toBe("11–20 of 100");
    const prev = paginator.element.querySelector(".mtrl-paginator__button--prev") as HTMLButtonElement;
    const next = paginator.element.querySelector(".mtrl-paginator__button--next") as HTMLButtonElement;
    expect(prev.disabled).toBe(false);
    paginator.goTo(10);
    expect(next.disabled).toBe(true);
    expect(paginator.goTo(11)).toBe(false);
    paginator.setPage(1);
    expect(paginator.getPage()).toBe(1);
    paginator.destroy();
  });

  test("goTo is guarded and the beforechange veto stops the move", () => {
    const paginator = mount({ total: 100 });
    const seen: string[] = [];
    paginator.on("beforechange", (event) => {
      seen.push(`before:${event.page}`);
      if (event.page === 3) event.preventDefault();
    });
    paginator.on("change", (event) => seen.push(`change:${event.page}:${event.previousPage}`));
    expect(paginator.goTo(0)).toBe(false);
    expect(paginator.goTo(9)).toBe(false);
    expect(paginator.goTo(1)).toBe(false);
    expect(paginator.goTo(2)).toBe(true);
    expect(paginator.goTo(3)).toBe(false);
    expect(paginator.getPage()).toBe(2);
    expect(seen).toEqual(["before:2", "change:2:1", "before:3"]);
    paginator.destroy();
  });

  test("silent setters clamp without events and keep the select in step", () => {
    const paginator = mount({ total: 200 });
    const events: string[] = [];
    paginator.on("beforechange", () => events.push("beforechange"));
    paginator.on("change", () => events.push("change"));
    paginator.setPageSize(50).setPage(3);
    expect([paginator.getPage(), paginator.getPageSize()]).toEqual([3, 50]);
    expect(paginator.select!.getValue()).toBe("50");
    expect(paginator.range?.textContent).toBe("101–150 of 200");
    expect(events).toEqual([]);
    paginator.setTotal(40);
    expect(paginator.getPage()).toBe(1);
    expect(paginator.range?.textContent).toBe("1–40 of 40");
    paginator.setPage(4);
    expect(paginator.getPage()).toBe(1);
    paginator.setPageSize(10);
    expect(paginator.getPageCount()).toBe(4);
    expect(paginator.setPageSize(0)).toBe(paginator);
    expect(paginator.getPageSize()).toBe(10);
    expect(paginator.getPageSizes()).toEqual([10, 25, 50, 100]);
    paginator.setPageSizes([5, 15]);
    expect(paginator.getPageSizes()).toEqual([5, 15]);
    expect(paginator.select!.getOptions().map((option) => option.id)).toEqual(["5", "15", "10"]);
    paginator.destroy();
  });

  test("range look draws only previous and next page buttons", () => {
    const paginator = mount({ total: 100, page: 1 });
    expect(paginator.element.querySelectorAll(".mtrl-paginator__button").length).toBe(2);
    expect(paginator.element.querySelector(".mtrl-paginator__ellipsis")).toBeNull();
    expect(paginator.element.querySelector(".mtrl-paginator__page")).toBeNull();
    paginator.destroy();
  });

  test("dots look draws a capped window of dots and keeps the pill visible across 100 pages", () => {
    const paginator = mount({ look: "dots", page: 50, pageSize: 1, total: 100 });
    expect(paginator.element.classList.contains("mtrl-paginator--dots")).toBe(true);
    expect(paginator.select).toBeUndefined();
    expect(paginator.range).toBeUndefined();
    expect(paginator.element.textContent).not.toContain("Items per page");
    const labels = () => dotButtons(paginator).map((button) => button.getAttribute("aria-label"));
    expect(labels()).toEqual(["Page 47", "Page 48", "Page 49", "Page 50", "Page 51", "Page 52", "Page 53"]);
    const dots = dotButtons(paginator);
    const current = dots.find((button) => button.getAttribute("aria-current") === "page")!;
    expect(current.getAttribute("aria-label")).toBe("Page 50");
    expect(current.classList.contains("mtrl-paginator__dot--current")).toBe(true);
    expect(dots[0]!.classList.contains("mtrl-paginator__dot--small")).toBe(true);
    expect(dots.at(-1)!.classList.contains("mtrl-paginator__dot--small")).toBe(true);
    expect(dots[1]!.classList.contains("mtrl-paginator__dot--small")).toBe(false);

    paginator.setPage(1);
    expect(labels()).toEqual(["Page 1", "Page 2", "Page 3", "Page 4", "Page 5", "Page 6", "Page 7"]);
    const first = dotButtons(paginator);
    expect(first[0]!.classList.contains("mtrl-paginator__dot--small")).toBe(false);
    expect(first.at(-1)!.classList.contains("mtrl-paginator__dot--small")).toBe(true);

    paginator.setPage(100);
    expect(labels()).toEqual(["Page 94", "Page 95", "Page 96", "Page 97", "Page 98", "Page 99", "Page 100"]);
    const last = dotButtons(paginator);
    expect(last[0]!.classList.contains("mtrl-paginator__dot--small")).toBe(true);
    expect(last.at(-1)!.classList.contains("mtrl-paginator__dot--small")).toBe(false);

    paginator.setPageSize(1);
    paginator.setTotal(4);
    expect(labels()).toEqual(["Page 1", "Page 2", "Page 3", "Page 4"]);
    expect(dotButtons(paginator).some((button) => button.classList.contains("mtrl-paginator__dot--small"))).toBe(false);
    paginator.destroy();
  });

  test("dots respect maxDots and slide the window with the current page", () => {
    const paginator = mount({ look: "dots", page: 50, pageSize: 1, total: 100, maxDots: 5 });
    const labels = () => dotButtons(paginator).map((button) => button.getAttribute("aria-label"));
    expect(labels()).toEqual(["Page 48", "Page 49", "Page 50", "Page 51", "Page 52"]);
    paginator.setPage(51);
    expect(labels()).toEqual(["Page 49", "Page 50", "Page 51", "Page 52", "Page 53"]);
    expect(paginator.element.querySelector('[aria-current="page"]')?.getAttribute("aria-label")).toBe("Page 51");
    paginator.destroy();
  });

  test("dots use a roving tabindex with arrow keys, Home and End", () => {
    const paginator = mount({ look: "dots", page: 50, pageSize: 1, total: 100 });
    const dots = () => dotButtons(paginator);
    const byLabel = (label: string) => dots().find((button) => button.getAttribute("aria-label") === label)!;
    const tabStops = () => dots().filter((button) => button.tabIndex === 0).map((button) => button.getAttribute("aria-label"));
    expect(tabStops()).toEqual(["Page 50"]);
    expect(dots().filter((button) => button.tabIndex === -1).length).toBe(6);

    const current = byLabel("Page 50");
    current.focus();
    const right = key(current, "ArrowRight");
    expect(right.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(byLabel("Page 51"));
    expect(tabStops()).toEqual(["Page 51"]);
    expect(paginator.getPage()).toBe(50);

    key(byLabel("Page 51"), "ArrowLeft");
    expect(document.activeElement).toBe(byLabel("Page 50"));
    expect(tabStops()).toEqual(["Page 50"]);

    key(byLabel("Page 50"), "Home");
    expect(document.activeElement).toBe(byLabel("Page 47"));
    expect(tabStops()).toEqual(["Page 47"]);

    key(byLabel("Page 47"), "End");
    expect(document.activeElement).toBe(byLabel("Page 53"));
    expect(tabStops()).toEqual(["Page 53"]);

    key(byLabel("Page 53"), "ArrowLeft");
    const target = byLabel("Page 52");
    expect(document.activeElement).toBe(target);
    target.click();
    expect(paginator.getPage()).toBe(52);
    expect(paginator.element.querySelector('[aria-current="page"]')?.getAttribute("aria-label")).toBe("Page 52");
    expect(tabStops()).toEqual(["Page 52"]);
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Page 52");
    paginator.destroy();
  });

  test("dots buttons and previous/next raise the cancelable change", () => {
    const paginator = mount({ look: "dots", page: 2, pageSize: 10, total: 50 });
    const seen: Array<[string, number, number]> = [];
    let vetoOnce = true;
    paginator.on("beforechange", (event) => {
      seen.push(["before", event.page, event.previousPage]);
      if (event.page === 4 && vetoOnce) {
        vetoOnce = false;
        event.preventDefault();
      }
    });
    paginator.on("change", (event) => seen.push(["change", event.page, event.previousPage]));
    const dot = dotButtons(paginator).find((button) => button.getAttribute("aria-label") === "Page 3")!;
    dot.click();
    expect(paginator.getPage()).toBe(3);
    const blocked = dotButtons(paginator).find((button) => button.getAttribute("aria-label") === "Page 4")!;
    blocked.click();
    expect(paginator.getPage()).toBe(3);
    const next = paginator.element.querySelector(".mtrl-paginator__button--next") as HTMLButtonElement;
    next.click();
    expect(paginator.getPage()).toBe(4);
    expect(seen).toEqual([
      ["before", 3, 2], ["change", 3, 2],
      ["before", 4, 3],
      ["before", 4, 3], ["change", 4, 3],
    ]);
    paginator.destroy();
  });

  test("disable disables every control and destroy stops held handlers", () => {
    const paginator = mount({ look: "dots", page: 2, pageSize: 10, total: 50 });
    const seen: string[] = [];
    paginator.on("beforechange", () => seen.push("beforechange"));
    paginator.disable();
    expect(paginator.isDisabled()).toBe(true);
    expect([...paginator.element.querySelectorAll("button")].every((button) => button.disabled)).toBe(true);
    expect(paginator.goTo(3)).toBe(false);
    paginator.enable();
    expect([...paginator.element.querySelectorAll("button")].every((button) => !button.disabled)).toBe(true);
    const held = dotButtons(paginator).find((button) => button.getAttribute("aria-label") === "Page 3")!;
    paginator.destroy();
    held.click();
    expect(seen).toEqual([]);
    expect(paginator.getPage()).toBe(2);
  });

  test("range disable disables select and buttons; destroy removes listeners", () => {
    const paginator = mount({ total: 100 });
    const seen: string[] = [];
    paginator.on("beforechange", () => seen.push("beforechange"));
    const next = paginator.element.querySelector(".mtrl-paginator__button--next") as HTMLButtonElement;
    paginator.disable();
    expect(paginator.isDisabled()).toBe(true);
    expect(next.disabled).toBe(true);
    expect([...paginator.element.querySelectorAll("button")].every((button) => button.disabled)).toBe(true);
    expect(paginator.goTo(2)).toBe(false);
    paginator.enable();
    expect(paginator.goTo(2)).toBe(true);
    expect(seen).toEqual(["beforechange"]);
    paginator.destroy();
    next.click();
    expect(seen).toEqual(["beforechange"]);
  });

  test("the package barrel exports both PaginatorLook and PaginatorRange", () => {
    const barrel = readFileSync(new URL("../../src/components/paginator/component.json", import.meta.url), "utf8");
    const parsed = JSON.parse(barrel);
    const exported = parsed.barrel.join("\n");
    expect(exported).toContain("PaginatorLook,");
    expect(exported).toContain("PaginatorRange,");
  });
});
