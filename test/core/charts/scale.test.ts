// test/core/charts/scale.test.ts - the shared scales
import { describe, expect, test } from "bun:test";
import {
  createBandScale,
  createLinearScale,
  createRadialScale,
  createTimeScale,
  niceStep,
  tickCount,
} from "../../../src/components/chart/shared/scale";

describe("band scale", () => {
  test("maps every key to a band start inside the range", () => {
    const scale = createBandScale(["a", "b", "c"], [0, 300], { paddingInner: 0 });
    expect(scale("a")).toBeCloseTo(0, 6);
    expect(scale("b")).toBeCloseTo(100, 6);
    expect(scale("c")).toBeCloseTo(200, 6);
    expect(scale.bandwidth).toBeCloseTo(100, 6);
    expect(scale.step).toBeCloseTo(100, 6);
    expect(scale.ticks()).toEqual(["a", "b", "c"]);
  });

  test("padding shrinks the drawn band, not the step", () => {
    const scale = createBandScale(["a", "b"], [0, 100], { paddingInner: 0.2 });
    expect(scale.step).toBeCloseTo(100 / 1.8, 6);
    expect(scale.bandwidth).toBeCloseTo((100 / 1.8) * 0.8, 6);
    expect(scale.bandwidth).toBeLessThan(scale.step);
  });

  test("an unknown key has no position", () => {
    const scale = createBandScale(["a"], [0, 10]);
    expect(scale("missing")).toBeUndefined();
  });

  test("reverses with a reversed range", () => {
    const scale = createBandScale(["a", "b"], [100, 0], { paddingInner: 0 });
    expect(scale("a")).toBeCloseTo(100, 6);
    expect(scale("b")).toBeCloseTo(50, 6);
  });

  test("an empty domain has no step", () => {
    const scale = createBandScale([], [0, 100]);
    expect(scale.step).toBe(0);
    expect(scale.bandwidth).toBe(0);
  });
});

describe("linear scale", () => {
  test("maps the domain onto the range", () => {
    const scale = createLinearScale([0, 10], [0, 100]);
    expect(scale(0)).toBe(0);
    expect(scale(5)).toBe(50);
    expect(scale(10)).toBe(100);
  });

  test("an inverted range draws from the bottom up", () => {
    const scale = createLinearScale([0, 100], [200, 0]);
    expect(scale(0)).toBe(200);
    expect(scale(100)).toBe(0);
    expect(scale.invert(100)).toBe(50);
  });

  test("includes zero for a bar value domain", () => {
    const scale = createLinearScale([12, 40], [0, 100], { includeZero: true });
    expect(scale.domain[0]).toBe(0);
    expect(scale.domain[1]).toBe(40);
  });

  test("nice rounds the domain out to a tick boundary", () => {
    const scale = createLinearScale([0.3, 9.6], [0, 100], { nice: true });
    expect(scale.domain[0]).toBe(0);
    expect(scale.domain[1]).toBe(10);
  });

  test("ticks are clean, ordered and inside the domain", () => {
    const scale = createLinearScale([0, 100], [0, 200]);
    const ticks = scale.ticks(6);
    expect(ticks.length).toBeGreaterThan(2);
    expect(ticks).toEqual([...ticks].sort((a, b) => a - b));
    for (const tick of ticks) {
      expect(tick).toBeGreaterThanOrEqual(scale.domain[0]);
      expect(tick).toBeLessThanOrEqual(scale.domain[1]);
      expect(Number.isInteger(tick * 100)).toBe(true);
    }
  });

  test("clamp keeps results inside the range", () => {
    const scale = createLinearScale([0, 10], [0, 100], { clamp: true });
    expect(scale(-5)).toBe(0);
    expect(scale(50)).toBe(100);
  });

  test("a flat domain is widened instead of dividing by zero", () => {
    const scale = createLinearScale([4, 4], [0, 100]);
    expect(scale.domain[0]).toBeLessThan(4);
    expect(scale.domain[1]).toBeGreaterThan(4);
    expect(scale(4)).toBe(50);
  });
});

describe("time scale", () => {
  test("maps dates and ticks inside the domain", () => {
    const start = new Date(2026, 0, 1);
    const end = new Date(2026, 0, 8);
    const scale = createTimeScale([start, end], [0, 700]);
    expect(scale(start)).toBe(0);
    expect(scale(end)).toBe(700);
    const ticks = scale.ticks(5);
    expect(ticks.length).toBeGreaterThan(1);
    for (const tick of ticks) {
      expect(tick).toBeInstanceOf(Date);
      expect(tick.getTime()).toBeGreaterThanOrEqual(start.getTime());
      expect(tick.getTime()).toBeLessThanOrEqual(end.getTime());
    }
    expect(scale.invert(350).getTime()).toBeCloseTo(start.getTime() + 3.5 * 86_400_000, -6);
    expect(typeof scale.format).toBe("function");
  });
});

describe("radial scale", () => {
  test("wraps the angular domain from twelve o'clock", () => {
    const scale = createRadialScale({ width: 200, height: 200, innerRadius: 20, outerRadius: 90 });
    expect(scale.center).toEqual([100, 100]);
    expect(scale.angle(0)).toBeCloseTo(-Math.PI / 2, 6);
    expect(scale.angle(0.25)).toBeCloseTo(0, 6);
    expect(scale.angle(1)).toBeCloseTo(Math.PI * 1.5, 6);
    expect(scale.radius(0)).toBe(20);
    expect(scale.radius(1)).toBe(90);
    expect(scale.point(scale.angle(0), scale.radius(1))[1]).toBeCloseTo(10, 6);
  });

  test("draws an annulus sector and rejects an empty one", () => {
    const scale = createRadialScale({ width: 100, height: 100, innerRadius: 10 });
    const path = scale.arc(0, Math.PI / 2, 10, 40);
    expect(path.startsWith("M ")).toBe(true);
    expect(path).toContain("A 40 40");
    expect(path.endsWith("Z")).toBe(true);
    expect(scale.arc(0, 0, 10, 40)).toBe("");
  });

  test("draws a full sweep as two semicircles, never a degenerate arc", () => {
    const scale = createRadialScale({ width: 100, height: 100, innerRadius: 0 });
    const start = scale.angle(0);
    const end = scale.angle(1);
    const pie = scale.arc(start, end, 0, 40);
    // One arc from the start to its own start point is omitted by float32
    // renderers; two semicircles keep a 100% slice visible.
    expect((pie.match(/A 40 40/g) ?? []).length).toBe(2);
    expect(pie).toContain("L 50 10");

    const doughnut = scale.arc(start, end, 20, 40);
    expect((doughnut.match(/A 40 40/g) ?? []).length).toBe(2);
    expect((doughnut.match(/A 20 20/g) ?? []).length).toBe(2);
    // The outer and inner rings are separate subpaths, so the hole survives
    // the nonzero fill rule.
    expect((doughnut.match(/M /g) ?? []).length).toBe(2);
  });
});

describe("tick density", () => {
  test("tracks the size but stays between two and the maximum", () => {
    expect(tickCount(0)).toBe(2);
    expect(tickCount(40, 56, 12)).toBe(2);
    expect(tickCount(560, 56, 12)).toBe(11);
    expect(tickCount(5600, 56, 12)).toBe(12);
  });

  test("snaps to 1, 2 and 5", () => {
    expect(niceStep(0.7)).toBe(1);
    expect(niceStep(1.6)).toBe(2);
    expect(niceStep(3)).toBe(5);
    expect(niceStep(7)).toBe(10);
    expect(niceStep(-1)).toBe(1);
  });
});
