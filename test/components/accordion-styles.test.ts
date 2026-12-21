// test/components/accordion-styles.test.ts - the Accordion's token-only stylesheet
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import * as sass from "sass";

const source = readFileSync("src/styles/components/_accordion.scss", "utf8");

describe("accordion stylesheet", () => {
  test("uses Material colour, shape and motion tokens with no literals", () => {
    expect(source).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(source).not.toMatch(/\b(?:rgb|rgba|hsl|hsla)\(/i);
    expect(source).not.toMatch(/\b\d+(?:\.\d+)?m?s\b/);
    expect(source).not.toMatch(/\b(?:ease-in|ease-out|linear)\b/);
    expect(source).not.toMatch(/border-radius\s*:\s*(?!\s*(?:var\(|initial|inherit))/);
    expect(source).toMatch(/t\.color\(/);
    expect(source).toMatch(/v\.motion\(/);
    expect(source).toMatch(/f\.density\(/);
    expect(source).toMatch(/@include m\.reduced-motion/);
    expect(source).toMatch(/@include m\.high-contrast/);
    expect(source).toContain("CanvasText");
    expect(source).toContain("Highlight");
    expect(source).toContain(".#{$_prefix}-accordion-list");
    expect(source).not.toContain("--mtrl-");
    expect(source).toContain("--#{$_prefix}-accordion-columns");
    expect(source).toContain("--#{$_prefix}-drawer-section-motion-duration");
    expect(source).toContain("--#{$_prefix}-drawer-section-motion-easing");
    expect(source).toContain("--#{$_prefix}-ref-typeface-plain");
    const css = sass.compile("src/styles/components/_accordion.scss", {
      loadPaths: ["node_modules"],
      style: "compressed",
      logger: sass.Logger.silent,
    }).css;
    const selectors = [...css.matchAll(/(?:^|[}])\s*([^{}@]+)\{/g)]
      .flatMap((match) => match[1]!.split(","))
      .map((selector) => selector.trim());
    const unscoped = selectors.filter((selector) =>
      /(?:^|[\s>+~])\.mtrl-accordion(?![_a-zA-Z0-9-])/.test(selector));
    expect(unscoped).toEqual([]);
  });

  test("stays within the 1.5 KiB compressed CSS budget", () => {
    const css = sass.compile("src/styles/components/_accordion.scss", {
      loadPaths: ["node_modules"],
      style: "compressed",
      logger: sass.Logger.silent,
    }).css;
    expect(gzipSync(css, { level: 9 }).length).toBeLessThan(1536);
  });
});
