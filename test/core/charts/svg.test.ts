// test/core/charts/svg.test.ts - generated ids stay document-unique
import { describe, expect, test } from "bun:test";
import { createLegendSample } from "../../../src/components/chart/shared/legend";
import { createHatches, createPlotSurface } from "../../../src/components/chart/shared/svg";
import { createSeriesStyles } from "../../../src/components/chart/shared/theme";
import { installDom } from "../../utils/dom";

installDom();

const series = ["north", "south", "east", "west"].map((id) => ({ id }));
const styles = createSeriesStyles(series);

const surface = () => {
  const host = document.createElement("div");
  document.body.appendChild(host);
  return createPlotSurface(host);
};

const ids = () => [...document.querySelectorAll("[id]")].map((node) => node.id);

const unresolved = (svg: SVGElement): string[] => {
  const broken: string[] = [];
  for (const node of svg.querySelectorAll("[fill^='url('], [stroke^='url(']")) {
    for (const attribute of ["fill", "stroke"]) {
      const value = node.getAttribute(attribute) ?? "";
      if (!value.startsWith("url(#")) continue;
      if (!svg.querySelector(`#${value.slice(5, -1)}`)) broken.push(`${attribute}=${value}`);
    }
  }
  return broken;
};

describe("generated ids", () => {
  test("two plot surfaces never share an svg id", () => {
    const first = surface();
    const second = surface();
    expect(first.svg.id).not.toBe("");
    expect(second.svg.id).not.toBe(first.svg.id);
  });

  test("plots, legend samples and a second chart all get unique hatch ids", () => {
    const first = surface();
    const firstHatches = createHatches(first.svg, styles);
    const second = surface();
    createHatches(second.svg, styles);
    for (const style of styles) createLegendSample(style, "bar");

    const all = ids();
    expect(new Set(all).size).toBe(all.length);
    for (const paint of firstHatches.values()) {
      if (!paint) continue;
      expect(first.svg.querySelector(`#${paint.slice(5, -1)}`)).not.toBeNull();
    }
    expect(unresolved(first.svg)).toEqual([]);
    expect(unresolved(second.svg)).toEqual([]);
  });

  test("each chart's references resolve inside its own surface", () => {
    const first = surface();
    const second = surface();
    createHatches(first.svg, styles);
    createHatches(second.svg, styles);
    const firstIds = new Set([...first.svg.querySelectorAll("[id]")].map((node) => node.id));
    for (const node of second.svg.querySelectorAll("[fill^='url(']")) {
      const id = (node.getAttribute("fill") ?? "").slice(5, -1);
      expect(firstIds.has(id)).toBe(false);
    }
  });
});
