// test/components/transfer-list.test.ts - two keyed panes with controlled moves
import { beforeEach, describe, expect, test } from "bun:test";
import { createTransferList } from "../../src/components/transfer-list";
import type {
  TransferChangeEvent,
  TransferListConfig,
  TransferListData,
} from "../../src/components/transfer-list/types";
import { installDom } from "../utils/dom";

installDom();

const data: TransferListData = {
  source: [
    { id: "a", label: "Alpha", supportingText: "First item" },
    { id: "b", label: "Bravo" },
    { id: "c", label: "Charlie", disabled: true },
    { id: "d", label: "Delta" },
  ],
  target: [
    { id: "e", label: "Echo" },
    { id: "f", label: "Foxtrot" },
  ],
};

const mount = (config: TransferListConfig = {}) => {
  const list = createTransferList({
    data,
    options: { sourceLabel: "Available", targetLabel: "Selected", ariaLabel: "Fields" },
    ...config,
  });
  document.body.append(list.element);
  return list;
};

const pane = (list: ReturnType<typeof mount>, name: "source" | "target"): HTMLElement =>
  list.element.querySelector<HTMLElement>(`.mtrl-transfer-list__pane[data-pane="${name}"]`) as HTMLElement;

const action = (
  list: ReturnType<typeof mount>,
  name: "source" | "target",
  id: string,
): HTMLButtonElement =>
  pane(list, name).querySelector<HTMLButtonElement>(`.mtrl-list__item[data-id="${id}"] .mtrl-list__action`) as HTMLButtonElement;

const control = (
  list: ReturnType<typeof mount>,
  direction: "to-target" | "to-source",
): HTMLButtonElement =>
  list.element.querySelector<HTMLButtonElement>(`.mtrl-transfer-list__control[data-direction="${direction}"]`) as HTMLButtonElement;

const rowIds = (list: ReturnType<typeof mount>, name: "source" | "target"): string[] =>
  Array.from(pane(list, name).querySelectorAll<HTMLElement>(".mtrl-list__item"))
    .map((row) => row.getAttribute("data-id") ?? "");

const pressed = (list: ReturnType<typeof mount>, name: "source" | "target", id: string): string =>
  action(list, name, id).getAttribute("aria-pressed") ?? "";

beforeEach(() => {
  document.body.replaceChildren();
});

describe("transfer list rendering", () => {
  test("renders two labeled panes of core list rows and visible move controls", () => {
    const list = mount();
    const root = list.element;
    expect(root.getAttribute("role")).toBe("group");
    expect(root.getAttribute("aria-label")).toBe("Fields");
    expect(root.getAttribute("aria-disabled")).toBe("false");

    const source = pane(list, "source");
    const target = pane(list, "target");
    expect(source.getAttribute("role")).toBe("group");
    const sourceLabel = source.querySelector<HTMLElement>(".mtrl-transfer-list__label");
    expect(sourceLabel?.textContent).toBe("Available");
    expect(source.getAttribute("aria-labelledby")).toBe(sourceLabel?.id);
    const sourceList = source.querySelector('[role="list"]');
    const targetList = target.querySelector('[role="list"]');
    expect(sourceList?.getAttribute("aria-label")).toBe("Available");
    expect(target.querySelector(".mtrl-transfer-list__label")?.textContent).toBe("Selected");
    expect(targetList?.getAttribute("aria-label")).toBe("Selected");

    expect(Array.from(sourceList?.querySelectorAll('[role="listitem"]') ?? [], (row) => row.getAttribute("data-id")))
      .toEqual(["a", "b", "c", "d"]);
    expect(Array.from(targetList?.querySelectorAll('[role="listitem"]') ?? [], (row) => row.getAttribute("data-id")))
      .toEqual(["e", "f"]);
    const rowA = sourceList?.querySelector<HTMLElement>('.mtrl-list__item[data-id="a"]');
    expect(rowA?.getAttribute("role")).toBe("listitem");
    expect(rowA?.querySelector(".mtrl-list__headline")?.textContent).toBe("Alpha");
    expect(rowA?.querySelector(".mtrl-list__supporting")?.textContent).toBe("First item");
    const buttonA = action(list, "source", "a");
    expect(buttonA.tagName).toBe("BUTTON");
    expect(buttonA.getAttribute("aria-pressed")).toBe("false");
    expect(buttonA.getAttribute("aria-labelledby")).toBe(
      rowA?.querySelector(".mtrl-list__headline")?.id ?? null,
    );
    expect(buttonA.getAttribute("aria-describedby")).toBe(
      rowA?.querySelector(".mtrl-list__supporting")?.id ?? null,
    );
    expect(action(list, "source", "c").disabled).toBe(true);

    const toTarget = control(list, "to-target");
    const toSource = control(list, "to-source");
    expect(toTarget.tagName).toBe("BUTTON");
    expect(toTarget.getAttribute("aria-label")).toBe("Move to selected");
    expect(toSource.getAttribute("aria-label")).toBe("Move to available");
    expect(toTarget.getAttribute("aria-disabled")).toBe("true");
    expect(toSource.getAttribute("aria-disabled")).toBe("true");
    expect(toTarget.querySelector("[aria-hidden='true']")?.textContent).toBe("→");
    expect(toSource.querySelector("[aria-hidden='true']")?.textContent).toBe("←");
    list.destroy();
  });

  test("normalises rows and keeps keys unique across the panes", () => {
    const list = mount({
      data: {
        source: [
          { id: "a", label: "Alpha", supportingText: "One", disabled: false },
          { id: "", label: "No id" },
          { id: "no-label", label: "" },
          { id: "a", label: "Duplicate in source" },
          { id: "b", label: "Bravo" },
        ],
        target: [
          { id: "b", label: "Duplicate across panes" },
          { id: "c", label: "Charlie", disabled: true },
        ],
      },
    });
    expect(list.getData()).toEqual({
      source: [
        { id: "a", label: "Alpha", supportingText: "One" },
        { id: "b", label: "Bravo" },
      ],
      target: [{ id: "c", label: "Charlie", disabled: true }],
    });
    const copy = list.getData();
    copy.source[0]!.label = "Changed";
    copy.source.push({ id: "x", label: "X" });
    expect(list.getData().source[0]!.label).toBe("Alpha");
    expect(list.getData().source).toHaveLength(2);
    list.destroy();
  });

  test("shows the core empty state in an empty pane", () => {
    const list = mount({ data: { source: [], target: [] } });
    for (const name of ["source", "target"] as const) {
      const empty = pane(list, name).querySelector(".mtrl-list__empty");
      expect(empty?.textContent).toBe("No items");
      expect(rowIds(list, name)).toEqual([]);
    }
    const events: TransferChangeEvent[] = [];
    list.on("change", (detail) => events.push(detail));
    control(list, "to-target").click();
    control(list, "to-source").click();
    expect(events).toEqual([]);
    list.destroy();
  });

  test("defaults its labels and height and applies option patches", () => {
    const list = createTransferList({ data });
    document.body.append(list.element);
    const defaults = list.getOptions();
    expect(defaults).toEqual({
      sourceLabel: "Available",
      targetLabel: "Selected",
      moveToTargetLabel: "Move to selected",
      moveToSourceLabel: "Move to available",
      ariaLabel: "Transfer list",
      disabled: false,
      height: 240,
    });
    defaults.sourceLabel = "Mutated";
    defaults.height = 1;
    expect(list.getOptions()).toMatchObject({ sourceLabel: "Available", height: 240 });
    expect(pane(list, "source").querySelector(".mtrl-transfer-list__label")?.textContent).toBe("Available");
    expect(list.setOptions({
      sourceLabel: "Left",
      targetLabel: "Right",
      moveToTargetLabel: "Send right",
      moveToSourceLabel: "Send left",
      ariaLabel: "Pair",
      height: 320,
    })).toBe(list);
    expect(pane(list, "source").querySelector(".mtrl-transfer-list__label")?.textContent).toBe("Left");
    expect(pane(list, "target").querySelector(".mtrl-list__content")?.getAttribute("aria-label")).toBe("Right");
    expect(control(list, "to-target").getAttribute("aria-label")).toBe("Send right");
    expect(control(list, "to-source").getAttribute("aria-label")).toBe("Send left");
    expect(list.element.getAttribute("aria-label")).toBe("Pair");
    expect(list.element.style.getPropertyValue("--mtrl-transfer-list-height")).toBe("320px");
    expect(list.setOptions({ sourceLabel: "", height: -1 }).getOptions()).toMatchObject({
      sourceLabel: "Available",
      height: 320,
    });
    list.destroy();
  });
});

describe("transfer list selection", () => {
  test("keyed multi-selection toggles locally and drives the move controls", () => {
    const list = mount();
    const toTarget = control(list, "to-target");
    const toSource = control(list, "to-source");
    action(list, "source", "a").click();
    expect(pressed(list, "source", "a")).toBe("true");
    expect(list.getSelection("source")).toEqual(["a"]);
    expect(toTarget.getAttribute("aria-disabled")).toBe("false");
    expect(toSource.getAttribute("aria-disabled")).toBe("true");

    action(list, "source", "b").click();
    action(list, "target", "e").click();
    expect(list.getSelection("source")).toEqual(["a", "b"]);
    expect(list.getSelection("target")).toEqual(["e"]);
    expect(toSource.getAttribute("aria-disabled")).toBe("false");

    action(list, "source", "a").click();
    expect(pressed(list, "source", "a")).toBe("false");
    expect(list.getSelection("source")).toEqual(["b"]);
    expect(list.setSelection("source", ["d", "c", "missing", "d"])).toBe(list);
    expect(list.getSelection("source")).toEqual(["d"]);
    expect(rowIds(list, "source")).toEqual(["a", "b", "c", "d"]);
    expect(list.getData()).toEqual(data);
    list.destroy();
  });

  test("disabled items and a disabled list block selection", () => {
    const list = mount();
    action(list, "source", "c").click();
    expect(list.getSelection("source")).toEqual([]);
    list.setSelection("source", ["c"]);
    expect(list.getSelection("source")).toEqual([]);

    list.setOptions({ disabled: true });
    expect(list.element.getAttribute("aria-disabled")).toBe("true");
    expect(pane(list, "source").getAttribute("aria-disabled")).toBe("true");
    expect(control(list, "to-target").getAttribute("aria-disabled")).toBe("true");
    action(list, "source", "a").click();
    expect(list.getSelection("source")).toEqual([]);
    const events: TransferChangeEvent[] = [];
    list.on("change", (detail) => events.push(detail));
    control(list, "to-target").click();
    expect(events).toEqual([]);

    list.setOptions({ disabled: false });
    action(list, "source", "a").click();
    expect(list.getSelection("source")).toEqual(["a"]);
    list.destroy();
  });
});

describe("transfer list controlled moves", () => {
  test("emits one change event with keyed move and next snapshots; ignoring it changes nothing", () => {
    const list = mount();
    const events: TransferChangeEvent[] = [];
    list.on("change", (detail) => events.push(detail));
    action(list, "source", "d").click();
    action(list, "source", "b").click();
    const toTarget = control(list, "to-target");
    toTarget.focus();
    toTarget.click();
    expect(events).toHaveLength(1);
    const detail = events[0]!;
    expect(detail.direction).toBe("to-target");
    expect(detail.movedIds).toEqual(["b", "d"]);
    expect(detail.source.map((item) => item.id)).toEqual(["a", "c"]);
    expect(detail.target.map((item) => item.id)).toEqual(["e", "f", "b", "d"]);

    // Ignored proposal: membership, selection and focus stay put.
    expect(list.getData()).toEqual(data);
    expect(list.getSelection("source")).toEqual(["b", "d"]);
    expect(document.activeElement).toBe(toTarget);
    expect(pressed(list, "source", "b")).toBe("true");
    expect(rowIds(list, "source")).toEqual(["a", "b", "c", "d"]);
    expect(rowIds(list, "target")).toEqual(["e", "f"]);

    // The proposal can be emitted again unchanged before any update.
    toTarget.click();
    expect(events).toHaveLength(2);
    expect(events[1]).toEqual(detail);
    list.destroy();
  });

  test("only update commits a move; an immediate acceptance preserves focus and ordering both ways", () => {
    const list = mount();
    const events: TransferChangeEvent[] = [];
    list.on("change", (detail) => {
      events.push(detail);
      list.update({ data: { source: detail.source, target: detail.target } });
    });

    action(list, "source", "b").click();
    action(list, "source", "d").click();
    const toTarget = control(list, "to-target");
    toTarget.focus();
    toTarget.click();
    expect(events).toHaveLength(1);
    expect(list.getData()).toEqual({
      source: [
        { id: "a", label: "Alpha", supportingText: "First item" },
        { id: "c", label: "Charlie", disabled: true },
      ],
      target: [
        { id: "e", label: "Echo" },
        { id: "f", label: "Foxtrot" },
        { id: "b", label: "Bravo" },
        { id: "d", label: "Delta" },
      ],
    });
    expect(rowIds(list, "source")).toEqual(["a", "c"]);
    expect(rowIds(list, "target")).toEqual(["e", "f", "b", "d"]);
    expect(list.getSelection("source")).toEqual([]);
    expect(toTarget.getAttribute("aria-disabled")).toBe("true");
    expect(document.activeElement).toBe(toTarget);

    // Move e and b back; moved ids follow the target pane's order and append.
    action(list, "target", "e").click();
    action(list, "target", "b").click();
    const toSource = control(list, "to-source");
    toSource.focus();
    toSource.click();
    expect(events).toHaveLength(2);
    expect(events[1]!.direction).toBe("to-source");
    expect(events[1]!.movedIds).toEqual(["e", "b"]);
    expect(list.getData()).toEqual({
      source: [
        { id: "a", label: "Alpha", supportingText: "First item" },
        { id: "c", label: "Charlie", disabled: true },
        { id: "e", label: "Echo" },
        { id: "b", label: "Bravo" },
      ],
      target: [
        { id: "f", label: "Foxtrot" },
        { id: "d", label: "Delta" },
      ],
    });
    expect(rowIds(list, "source")).toEqual(["a", "c", "e", "b"]);
    expect(rowIds(list, "target")).toEqual(["f", "d"]);
    expect(list.getSelection("target")).toEqual([]);
    expect(toSource.getAttribute("aria-disabled")).toBe("true");
    expect(document.activeElement).toBe(toSource);
    list.destroy();
  });

  test("a later acceptance applies the stored proposal snapshots and carries on", () => {
    const list = mount();
    let proposal: TransferChangeEvent | null = null;
    const listener = (detail: TransferChangeEvent) => {
      proposal = detail;
    };
    list.on("change", listener);
    action(list, "target", "f").click();
    control(list, "to-source").click();
    expect(proposal?.movedIds).toEqual(["f"]);
    expect(list.getData()).toEqual(data);
    list.setData({ source: proposal!.source, target: proposal!.target });
    expect(rowIds(list, "source")).toEqual(["a", "b", "c", "d", "f"]);
    expect(rowIds(list, "target")).toEqual(["e"]);
    list.off("change", listener);
    const events: TransferChangeEvent[] = [];
    list.on("change", (detail) => events.push(detail));
    action(list, "target", "e").click();
    control(list, "to-source").click();
    expect(events).toHaveLength(1);
    list.off("change", () => {});
    list.destroy();
  });

  test("calls on and the config onChange callback, and off removes only that handler", () => {
    const seen: string[] = [];
    const list = mount({
      onChange: (detail) => seen.push(`config:${detail.direction}`),
      on: { change: (detail) => seen.push(`on:${detail.direction}`) },
    });
    const listener = (detail: TransferChangeEvent) => seen.push(`handler:${detail.direction}`);
    list.on("change", listener);
    action(list, "source", "a").click();
    control(list, "to-target").click();
    expect(seen).toEqual(["config:to-target", "on:to-target", "handler:to-target"]);
    list.off("change", listener);
    seen.length = 0;
    control(list, "to-target").click();
    expect(seen).toEqual(["config:to-target", "on:to-target"]);
    list.destroy();
  });

  test("one subscription set: a shared callback runs once and off removes config registrations", () => {
    const seen: TransferChangeEvent[] = [];
    const shared = (detail: TransferChangeEvent) => seen.push(detail);
    const list = mount({ onChange: shared, on: { change: shared } });
    list.on("change", shared);
    action(list, "source", "a").click();
    control(list, "to-target").click();
    expect(seen).toHaveLength(1);
    expect(seen[0]!.movedIds).toEqual(["a"]);
    list.off("change", shared);
    control(list, "to-target").click();
    expect(seen).toHaveLength(1);
    list.destroy();
  });
});

describe("transfer list updates and focus", () => {
  test("selection prunes to keys still present and enabled without emitting events", () => {
    const list = mount();
    list.setSelection("source", ["a", "d"]);
    const events: TransferChangeEvent[] = [];
    list.on("change", (detail) => events.push(detail));
    list.setData({
      source: [
        { id: "d", label: "Delta" },
        { id: "a", label: "Alpha", disabled: true },
      ],
      target: [{ id: "e", label: "Echo" }],
    });
    expect(list.getSelection("source")).toEqual(["d"]);
    expect(pressed(list, "source", "d")).toBe("true");
    expect(action(list, "source", "a").disabled).toBe(true);
    expect(events).toEqual([]);
    list.destroy();
  });

  test("keeps focus on a keyed row through reorder, follows it across a pane change, and falls back when removed", () => {
    const list = mount();
    action(list, "source", "a").focus();
    list.setData({ ...data, source: [data.source[3]!, data.source[0]!, data.source[1]!, data.source[2]!] });
    expect(document.activeElement?.getAttribute("class")).toBe("mtrl-list__action");
    expect(document.activeElement?.closest(".mtrl-list__item")?.getAttribute("data-id")).toBe("a");

    list.setData({
      source: data.source.filter((item) => item.id !== "a"),
      target: [...data.target, data.source[0]!],
    });
    expect(document.activeElement?.closest("[data-pane]")?.getAttribute("data-pane")).toBe("target");
    expect(document.activeElement?.closest(".mtrl-list__item")?.getAttribute("data-id")).toBe("a");

    list.setData({ source: data.source.filter((item) => item.id !== "a"), target: data.target });
    expect(document.activeElement?.closest("[data-pane]")?.getAttribute("data-pane")).toBe("target");
    expect(document.activeElement?.closest(".mtrl-list__item")?.getAttribute("data-id")).toBe("e");
    list.destroy();
  });

  test("keeps focus on a move control when an update replaces the panes", () => {
    const list = mount();
    list.setSelection("source", ["a"]);
    const toTarget = control(list, "to-target");
    toTarget.focus();
    list.setData({ ...data, source: [...data.source].reverse() });
    expect(document.activeElement).toBe(toTarget);
    expect(list.getSelection("source")).toEqual(["a"]);
    list.destroy();
  });

  test("fluent writes chain and destroy is idempotent", () => {
    const list = mount();
    expect(list.setData(data)).toBe(list);
    expect(list.setOptions({ height: 200 })).toBe(list);
    expect(list.update({ data, options: { sourceLabel: "One" } })).toBe(list);
    expect(list.setSelection("source", ["a"])).toBe(list);
    expect(list.getOptions().sourceLabel).toBe("One");
    list.destroy();
    expect(list.element.children.length).toBe(0);
    expect(() => list.destroy()).not.toThrow();
  });
});
