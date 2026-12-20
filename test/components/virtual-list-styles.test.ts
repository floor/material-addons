import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const source = readFileSync(
  new URL("../../src/styles/components/_virtual-list.scss", import.meta.url),
  "utf8",
).replace(/\/\*[\s\S]*?\*\//g, "");

test("virtual list styles use Material tokens and springs with no literal colour, duration or radius", () => {
  expect(source).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  expect(source).not.toMatch(/\b(?:rgb|rgba|hsl|hsla)\(/i);
  expect(source).not.toMatch(/\b\d+(?:\.\d+)?m?s\b/);
  expect(source).not.toMatch(/ease-in\b|ease-out\b|ease-in-out\b|linear(?!\()/);
  expect(source).not.toMatch(/border(?:-[a-z]+)*-radius\s*:\s*(?!\s*(?:var\(|v\.shape\(|inherit))/);
  expect(source).toMatch(/border-radius:\s*var\(--mtrl-list-item-shape/);
  expect(source).toContain('v.shape("full")');
  expect(source).toContain("t.color(");
  expect(source).toContain("m.focus-ring(");
  expect(source).toContain("m.spring(opacity, fast-effects)");
  expect(source).not.toContain("150ms");

  for (const marker of [
    "mtrl-virtual-list-engine--page",
    "overflow: visible",
    "mtrl-virtual-list__status",
    "mtrl-list__item--placeholder",
    "mtrl-virtual-list--restoring",
    "transition: none !important",
    "mtrl-virtual-list-engine-search-match",
    "mtrl-virtual-list__search-status",
    'v.motion("spring-fast-spatial-easing")',
    "mtrl-virtual-list__sort-handle",
    "mtrl-virtual-list__sort-ghost",
    "mtrl-virtual-list--carousel",
    "mtrl-virtual-list--carousel-full",
    "mtrl-carousel-corner",
    "var(--vlist-carousel-role-weight",
    "mtrl-virtual-list-engine-sort-ghost--touch",
  ]) expect(source).toContain(marker);
});
