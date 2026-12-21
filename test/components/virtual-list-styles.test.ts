import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const read = (name: string) => readFileSync(
  new URL(`../../src/styles/components/_${name}.scss`, import.meta.url),
  "utf8",
).replace(/\/\*[\s\S]*?\*\//g, "");

const base = read("virtual-list");
const recipes = read("virtual-list-recipes");

const expectMaterialTokens = (source: string) => {
  expect(source).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  expect(source).not.toMatch(/\b(?:rgb|rgba|hsl|hsla)\(/i);
  expect(source).not.toMatch(/\b\d+(?:\.\d+)?m?s\b/);
  expect(source).not.toMatch(/ease-in\b|ease-out\b|ease-in-out\b|linear(?!\()/);
  expect(source).not.toMatch(/border(?:-[a-z]+)*-radius\s*:\s*(?!\s*(?:var\(|v\.shape\(|inherit))/);
  expect(source).toContain("t.color(");
  expect(source).toContain("m.focus-ring(");
  expect(source).not.toContain("--mtrl-");
};

test("virtual list base styles use Material tokens and springs with no literal colour, duration or radius", () => {
  expectMaterialTokens(base);
  expect(base).toMatch(/border-radius:\s*var\(--#\{\$_prefix\}-list-item-shape/);
  expect(base).toContain("--#{$_prefix}-list-item-shape-outer");
  expect(base).toContain('v.shape("full")');
  expect(base).toContain("m.spring(opacity, fast-effects)");
  expect(base).not.toContain("150ms");

  for (const marker of [
    "#{$_prefix}-virtual-list-engine--page",
    "overflow: visible",
    "#{$_prefix}-virtual-list__status",
    "#{$_prefix}-list__item--placeholder",
    "#{$_prefix}-virtual-list--restoring",
    "transition: none !important",
  ]) expect(base).toContain(marker);
  expect(base).toContain("#{$_prefix}-virtual-list-engine-item--odd");
  expect(base).toContain('t.color("surface-container-low")');
  for (const marker of [
    "#{$_prefix}-virtual-list-engine-search-match",
    "#{$_prefix}-virtual-list__search-status",
    "#{$_prefix}-virtual-list__sort-handle",
    "#{$_prefix}-virtual-list__sort-ghost",
    "#{$_prefix}-virtual-list--carousel",
  ]) expect(base).not.toContain(marker);
});

test("optional virtual list recipe styles use Material tokens and springs", () => {
  expectMaterialTokens(recipes);
  expect(recipes).toContain("m.focus-ring(");
  expect(recipes).toContain('v.motion("spring-fast-spatial-easing")');
  expect(recipes).toContain("m.elevation(3)");

  for (const marker of [
    "#{$_prefix}-virtual-list-engine-search-match",
    "#{$_prefix}-virtual-list__search-status",
    "#{$_prefix}-virtual-list__sort-handle",
    "#{$_prefix}-virtual-list__sort-ghost",
    "#{$_prefix}-virtual-list--carousel",
    "#{$_prefix}-virtual-list--carousel-full",
    "--#{$_prefix}-carousel-corner",
    "--#{$_prefix}-list-item-shape-hover",
    "var(--vlist-carousel-role-weight",
    "#{$_prefix}-virtual-list-engine-sort-ghost--touch",
  ]) expect(recipes).toContain(marker);
});
