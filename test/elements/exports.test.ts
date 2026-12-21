// test/elements/exports.test.ts - verifies the public names of material-addons/elements

import { describe, expect, test } from "bun:test";
import * as elements from "../../src/elements";

describe("material-addons/elements exports", () => {
  test("exports defineChart and its event name list, and removes legacy defineGauge", () => {
    expect(typeof elements.defineChart).toBe("function");
    expect(elements.chartElementEventNames).toEqual(["pointfocus", "pointactivate"]);
    expect("defineGauge" in elements).toBe(false);
    expect("gaugeElement" in elements).toBe(false);
  });
});
