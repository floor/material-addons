// test/elements/exports.test.ts - verifies the public names of material-addons/elements

import { describe, expect, test } from "bun:test";
import * as elements from "../../src/elements";

describe("material-addons/elements exports", () => {
  test("exports defineChart, defineGauge and their event name lists", () => {
    expect(typeof elements.defineChart).toBe("function");
    expect(elements.chartElementEventNames).toEqual(["pointfocus", "pointactivate"]);
    expect(typeof elements.defineGauge).toBe("function");
    expect(elements.gaugeElement).toBeDefined();
    expect(Array.isArray(elements.gaugeElementEventNames)).toBe(true);
  });
});
