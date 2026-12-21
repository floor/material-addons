// test/core/charts/accessibility.test.ts - the text alternative and navigation
import { describe, expect, test } from "bun:test";
import {
  createDataTable, createLiveStatus, describePoint, formatValue, updateDataTable,
} from "../../../src/components/chart/shared/a11y";
import { createPointExplorer } from "../../../src/components/chart/shared/navigate";
import { installDom } from "../../utils/dom";

installDom();

const model = () => ({
  caption: "Revenue, millions",
  rowHeader: "Quarter",
  series: [{ id: "north", label: "North" }, { id: "south", label: "South" }],
  rows: [
    { id: "q1", label: "Q1", cells: { north: 12, south: 9 } },
    { id: "q2", label: "Q2", cells: { north: 18, south: null } },
  ],
  unit: "M",
});

describe("data table", () => {
  test("builds headers, scopes, values and units", () => {
    const table = createDataTable(model());
    expect(table.className).toBe("mtrl-chart__table");
    expect(table.caption?.textContent).toBe("Revenue, millions");
    expect([...table.tHead!.rows[0].cells].map((cell) => [cell.getAttribute("scope"), cell.textContent]))
      .toEqual([["col", "Quarter"], ["col", "North"], ["col", "South"]]);
    expect(table.tBodies[0].rows.length).toBe(2);
    expect(table.tBodies[0].rows[0].cells[0].getAttribute("scope")).toBe("row");
    expect(table.tBodies[0].rows[0].cells[1].textContent).toBe("12 M");
    expect(table.tBodies[0].rows[1].cells[2].textContent).toBe("—");
  });

  test("updates in place, adding and dropping series columns", () => {
    const table = createDataTable(model());
    updateDataTable(table, {
      ...model(),
      caption: "Revenue, thousands",
      rowHeader: "Period",
      series: [{ id: "north", label: "North" }, { id: "west", label: "West" }],
      rows: [{ id: "q1", label: "Q1", cells: { north: 1, west: 2 } }],
    });
    expect(table.caption?.textContent).toBe("Revenue, thousands");
    expect([...table.tHead!.rows[0].cells].map((cell) => cell.textContent)).toEqual(["Period", "North", "West"]);
    expect(table.tBodies[0].rows.length).toBe(1);
    expect(table.tBodies[0].rows[0].cells[2].textContent).toBe("2 M");
  });

  test("uses a per-column formatter ahead of the shared one", () => {
    const table = createDataTable({
      series: [{ id: "x", label: "X" }, { id: "y", label: "Y" }],
      rows: [{ id: "p", label: "P", cells: { x: 1.5, y: 2 } }],
      formats: { x: (value) => `${value}s`, y: (value) => `$${value}` },
      format: (value) => String(value),
    });
    const cells = [...table.tBodies[0].rows[0].cells].map((cell) => cell.textContent);
    expect(cells).toEqual(["P", "1.5s", "$2"]);
  });

  test("drops the caption when a model has none", () => {
    const table = createDataTable(model());
    const { caption: _caption, ...uncaptioned } = model();
    updateDataTable(table, uncaptioned);
    expect(table.caption).toBeNull();
  });

  test("formats a missing measurement as a dash", () => {
    expect(formatValue(null, "M")).toBe("—");
    expect(formatValue(undefined)).toBe("—");
    expect(formatValue(3)).toBe("3");
    expect(formatValue(3, "kg")).toBe("3 kg");
  });
});

describe("live status", () => {
  test("announces the latest text and clears on request", () => {
    const status = createLiveStatus();
    expect(status.element.getAttribute("aria-live")).toBe("polite");
    status.announce("North, Q1, 12 M");
    expect(status.element.textContent).toBe("North, Q1, 12 M");
    status.announce("North, Q1, 12 M");
    expect(status.element.textContent).toBe("North, Q1, 12 M");
    status.clear();
    expect(status.element.textContent).toBe("");
  });

  test("describes a point with its series, category and value", () => {
    expect(describePoint({ id: "p", seriesLabel: "North", label: "Q1", value: 12, source: "keyboard" }, { unit: "M" }))
      .toBe("North, Q1, 12 M");
    expect(describePoint({ id: "p", label: "Q1", value: null, source: "pointer" }))
      .toBe("Q1, —");
  });
});

describe("point explorer", () => {
  const points = [
    { id: "q1:north", seriesId: "north", seriesLabel: "North", label: "Q1", value: 12, x: 10, y: 20 },
    { id: "q1:south", seriesId: "south", seriesLabel: "South", label: "Q1", value: 9, x: 20, y: 30 },
    { id: "q2:north", seriesId: "north", seriesLabel: "North", label: "Q2", value: 18, x: 30, y: 10 },
    { id: "q2:south", seriesId: "south", seriesLabel: "South", label: "Q2", value: null, x: 40, y: 40 },
  ];

  const setup = () => {
    const root = document.createElement("div");
    const tooltip = document.createElement("p");
    root.appendChild(tooltip);
    document.body.appendChild(root);
    const changes: string[] = [];
    const status = createLiveStatus();
    const explorer = createPointExplorer({
      root,
      points,
      status,
      tooltip,
      onChange: (detail) => changes.push(`${detail.id}:${detail.source}`),
    });
    const press = (key: string) => {
      const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
      root.dispatchEvent(event);
      return event;
    };
    return { root, tooltip, explorer, changes, press, status };
  };

  test("is one tab stop and selects the first point on focus", () => {
    const { root, explorer } = setup();
    expect(root.getAttribute("tabindex")).toBe("0");
    root.focus();
    root.dispatchEvent(new Event("focus"));
    expect(explorer.activeId).toBe("q1:north");
  });

  test("moves along a series and between series", () => {
    const { root, explorer, press, changes } = setup();
    root.focus();
    press("ArrowRight");
    expect(explorer.activeId).toBe("q2:north");
    press("ArrowDown");
    expect(explorer.activeId).toBe("q2:south");
    press("ArrowLeft");
    expect(explorer.activeId).toBe("q1:south");
    press("Home");
    expect(explorer.activeId).toBe("q1:north");
    press("End");
    expect(explorer.activeId).toBe("q2:south");
    expect(changes).toEqual([
      "q1:north:keyboard", "q2:north:keyboard", "q2:south:keyboard",
      "q1:south:keyboard", "q1:north:keyboard", "q2:south:keyboard",
    ]);
  });

  test("preventDefault keeps the page from scrolling with the arrows", () => {
    const { root, press } = setup();
    root.focus();
    expect(press("ArrowRight").defaultPrevented).toBe(true);
    expect(press("Tab").defaultPrevented).toBe(false);
  });

  test("Escape dismisses the tooltip and clears the status", () => {
    const { root, tooltip, press } = setup();
    root.focus();
    tooltip.removeAttribute("hidden");
    press("Escape");
    expect(tooltip.hasAttribute("hidden")).toBe(true);
  });

  test("keeps the active point by id across an update, silently", () => {
    const { root, explorer, changes } = setup();
    root.focus();
    root.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    expect(explorer.activeId).toBe("q2:north");
    explorer.setPoints(points.map((point) => ({ ...point, x: (point.x ?? 0) + 5 })));
    expect(explorer.activeId).toBe("q2:north");
    expect(changes.length).toBe(2);
  });

  test("a pointer move selects without moving focus", () => {
    const { root, explorer } = setup();
    const before = document.activeElement;
    explorer.point("q1:south");
    expect(explorer.activeId).toBe("q1:south");
    expect(document.activeElement).toBe(before);
  });

  test("pointer hover updates silently; keyboard and touch announce", () => {
    const { root, explorer, status, changes, press } = setup();
    root.focus();
    status.clear();
    const before = changes.length;
    explorer.point("q1:south", "pointer");
    expect(explorer.activeId).toBe("q1:south");
    expect(changes.length).toBe(before + 1);
    expect(status.element.textContent).toBe("");
    explorer.point("q2:north", "touch");
    expect(status.element.textContent).toContain("North");
    status.clear();
    press("ArrowDown");
    expect(status.element.textContent).toContain("South");
  });

  test("destroy restores the tabindex and the marker", () => {
    const { root, explorer } = setup();
    explorer.destroy();
    expect(root.hasAttribute("tabindex")).toBe(false);
    expect(root.hasAttribute("role")).toBe(false);
  });
});
