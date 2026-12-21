// test/core/charts/series.test.ts - stable slots, redundant cues, contrast
import { describe, expect, test } from "bun:test";
import {
  contrastRatio,
  flatten,
  guardSeriesPaints,
  needsDefinitionStroke,
  parseColor,
  relativeLuminance,
  resolveColorIn,
} from "../../../src/components/chart/shared/contrast";
import { createSeriesStyles, seriesCue, seriesStyleAt } from "../../../src/components/chart/shared/theme";
import { installDom } from "../../utils/dom";

installDom();

const six = ["a", "b", "c", "d", "e", "f"].map((id) => ({ id }));

describe("series slots", () => {
  test("bind in first-seen order and repeat primary, secondary, tertiary", () => {
    const styles = createSeriesStyles(six);
    expect(styles.map((style) => style.role)).toEqual([
      "primary", "secondary", "tertiary", "primary", "secondary", "tertiary",
    ]);
    expect(styles.map((style) => style.slot)).toEqual([0, 1, 2, 0, 1, 2]);
    expect(styles.map((style) => style.cycle)).toEqual([0, 0, 0, 1, 1, 1]);
  });

  test("paint only theme roles, never a literal palette value", () => {
    const [first] = createSeriesStyles(six);
    expect(first.color).toBe("var(--mtrl-chart-series-1, var(--mtrl-sys-color-primary))");
    for (const style of createSeriesStyles(six)) {
      expect(style.color).toContain("var(--mtrl-sys-color-");
    }
  });

  test("repeat the role order with a distinguishable dash, marker and hatch", () => {
    const styles = createSeriesStyles(six);
    expect(styles.map((style) => style.hatch)).toEqual([
      "none", "none", "none", "diagonal", "diagonal", "diagonal",
    ]);
    expect(styles.map((style) => style.dash)).toEqual([
      undefined, undefined, undefined, "6 3", "6 3", "6 3",
    ]);
    expect(styles.map((style) => style.marker)).toEqual([
      "circle", "circle", "circle", "square", "square", "square",
    ]);
  });

  test("a repeated id keeps its first style and a blank id is ignored", () => {
    const styles = createSeriesStyles([{ id: "a" }, { id: "" }, { id: "a" }, { id: "b" }]);
    expect(styles.map((style) => style.id)).toEqual(["a", "b"]);
    expect(styles[0].slot).toBe(0);
    expect(styles[1].slot).toBe(1);
  });

  test("the cue follows the mark family", () => {
    const [plain, , , hatched] = createSeriesStyles(six);
    expect(seriesCue(plain, "line")).toBe("solid");
    expect(seriesCue(plain, "scatter")).toBe("circle");
    expect(seriesCue(plain, "bar")).toBe("none");
    expect(seriesCue(hatched, "line")).toBe("6 3");
    expect(seriesCue(hatched, "scatter")).toBe("square");
    expect(seriesCue(hatched, "bar")).toBe("diagonal");
  });

  test("seriesStyleAt agrees with the assignment", () => {
    expect(seriesStyleAt(4).hatch).toBe("diagonal");
    expect(seriesStyleAt(4).slot).toBe(1);
    expect(seriesStyleAt(-2).slot).toBe(0);
  });
});

describe("contrast maths", () => {
  test("parses the colour forms a browser reports", () => {
    expect(parseColor("#000")).toEqual({ r: 0, g: 0, b: 0, a: 1 });
    expect(parseColor("#fff")).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    expect(parseColor("#ff000080")?.a).toBeCloseTo(128 / 255, 6);
    expect(parseColor("rgb(255, 0, 0)")).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    expect(parseColor("rgba(0, 0, 0, 0.5)")).toEqual({ r: 0, g: 0, b: 0, a: 0.5 });
    expect(parseColor("CanvasText")).toBeNull();
  });

  test("black on white is the 21:1 extreme", () => {
    expect(relativeLuminance({ r: 255, g: 255, b: 255, a: 1 })).toBeCloseTo(1, 6);
    expect(contrastRatio(parseColor("#000")!, parseColor("#fff")!)).toBeCloseTo(21, 6);
  });

  test("flattens a translucent mark over its surface", () => {
    const flat = flatten({ r: 0, g: 0, b: 0, a: 0.5 }, { r: 255, g: 255, b: 255, a: 1 });
    expect(flat).toEqual({ r: 127.5, g: 127.5, b: 127.5, a: 1 });
  });

  test("flags a mark only when its fill misses the threshold", () => {
    expect(needsDefinitionStroke("#1c1b1f", "#ffffff")).toBe(false);
    expect(needsDefinitionStroke("#cccccc", "#ffffff")).toBe(true);
    expect(needsDefinitionStroke("not a colour", "#ffffff")).toBe(false);
  });
});

describe("resolving paint", () => {
  test("the probe lives inside the themed root and is removed", () => {
    const root = document.createElement("div");
    document.body.appendChild(root);
    const before = root.childNodes.length;
    const resolved = resolveColorIn(root, "rgb(10, 20, 30)");
    expect(typeof resolved).toBe("string");
    expect(root.childNodes.length).toBe(before);
    root.remove();
  });

  test("guards a series list and names the ones that need a stroke", () => {
    const root = document.createElement("div");
    document.body.appendChild(root);
    const guarded = guardSeriesPaints(root, [
      { id: "dark", color: "rgb(0, 0, 0)" },
      { id: "pale", color: "rgb(200, 200, 200)" },
    ], { surface: "rgb(255, 255, 255)" });
    expect(guarded.map((entry) => entry.id)).toEqual(["dark", "pale"]);
    expect(guarded[0].definition).toBe(false);
    expect(guarded[1].definition).toBe(true);
    root.remove();
  });
});
