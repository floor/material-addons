import { describe, expect, test } from "bun:test";
import { resolve } from "node:path";
import * as sass from "sass";

const root = resolve(import.meta.dirname, "..");

/** Run an isolated Bun subprocess so setPrefix() is never locked by earlier tests. */
function runIsolated(code: string): unknown {
  const proc = Bun.spawnSync([process.execPath, "-e", code], {
    cwd: root,
    stdout: "pipe",
    stderr: "pipe",
  });
  const stdout = proc.stdout.toString().trim();
  const stderr = proc.stderr.toString().trim();
  if (proc.exitCode !== 0) {
    throw new Error(`Subprocess failed (${proc.exitCode}):\nSTDOUT:\n${stdout}\nSTDERR:\n${stderr}`);
  }
  return JSON.parse(stdout);
}

describe("Custom class prefix in accordion and virtual-list (#105)", () => {
  test("accordion list + table emit zero mtrl- classes when setPrefix('app') is active", () => {
    const result = runIsolated(`
      import { JSDOM } from "jsdom";
      const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/" });
      Object.assign(globalThis, {
        window: dom.window, document: dom.window.document,
        Element: dom.window.Element, HTMLElement: dom.window.HTMLElement,
        Node: dom.window.Node, Event: dom.window.Event,
        AbortController: dom.window.AbortController, AbortSignal: dom.window.AbortSignal,
        getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
        requestAnimationFrame: (fn) => setTimeout(fn, 0),
        cancelAnimationFrame: (id) => clearTimeout(id),
      });
      const { setPrefix } = await import("material/core");
      // Import component BEFORE setPrefix() so module-load prefix capture is caught.
      const { createAccordion } = await import("./src/components/accordion");
      setPrefix("app");

      const list = createAccordion({
        rows: [
          { id: "a", title: "Account", supportingText: "Profile", badge: "1", expanded: true, content: "Body A" },
          { id: "b", title: "Billing", disabled: true, content: "Body B" },
        ],
      });
      const table = createAccordion({
        layout: "table",
        columns: [
          { key: "name", title: "Name", sortable: true },
          { key: "amount", title: "Amount", align: "end" },
        ],
        rows: [
          { id: "r1", cells: { name: "Alpha", amount: "10" }, expanded: true, children: [{ id: "r1-1", cells: { name: "Sub", amount: "5" } }] },
        ],
        total: { name: "Total", amount: "10" },
      });
      document.body.append(list.element, table.element);

      const collect = (el) => {
        const classes = new Set();
        const visit = (node) => {
          for (const c of node.classList) classes.add(c);
          for (const child of node.children) visit(child);
        };
        visit(el);
        return [...classes].sort();
      };
      const all = [...new Set([...collect(list.element), ...collect(table.element)])].sort();
      const leakedMtrl = all.filter((c) => c.startsWith("mtrl-"));
      const appClasses = all.filter((c) => c.startsWith("app-"));
      list.destroy();
      table.destroy();
      console.log(JSON.stringify({ leakedMtrl, appCount: appClasses.length, hasRoot: appClasses.includes("app-accordion") }));
    `) as { leakedMtrl: string[]; appCount: number; hasRoot: boolean };

    expect(result.leakedMtrl).toEqual([]);
    expect(result.hasRoot).toBe(true);
    expect(result.appCount).toBeGreaterThan(10);
  });

  test("virtual-list rows + status + recipes emit zero mtrl- classes when setPrefix('app') is active", () => {
    const result = runIsolated(`
      import { JSDOM } from "jsdom";
      const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/" });
      Object.assign(globalThis, {
        window: dom.window, document: dom.window.document,
        Element: dom.window.Element, HTMLElement: dom.window.HTMLElement,
        Node: dom.window.Node, Event: dom.window.Event,
        AbortController: dom.window.AbortController, AbortSignal: dom.window.AbortSignal,
        ResizeObserver: class { observe() {} unobserve() {} disconnect() {} },
        getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
        requestAnimationFrame: (fn) => setTimeout(fn, 0),
        cancelAnimationFrame: (id) => clearTimeout(id),
      });
      const { setPrefix } = await import("material/core");
      // Import components BEFORE setPrefix() so module-load prefix capture is caught.
      const { createVirtualList } = await import("./src/components/virtual-list");
      const {
        VIRTUAL_LIST_SORT_HANDLE,
        VIRTUAL_LIST_SORT_GHOST,
        createVirtualListSortHandle,
        materialSortable,
      } = await import("./src/components/virtual-list/recipes");
      setPrefix("app");

      const handleEl = createVirtualListSortHandle();
      const container = document.createElement("div");
      container.style.height = "300px";
      document.body.appendChild(container);
      const list = createVirtualList(
        {
          container,
          variant: "segmented",
          items: [
            { id: "1", headline: "One" },
            { id: "2", headline: "Two", disabled: true },
          ],
          itemHeight: 56,
          renderItem: (item) => \`<div class="app-list__text"><span class="app-list__headline">\${item.headline}</span></div>\`,
        },
        [materialSortable()],
      );
      const collect = (el) => {
        const classes = new Set();
        const visit = (node) => {
          for (const c of node.classList) classes.add(c);
          for (const child of node.children) visit(child);
        };
        visit(el);
        return [...classes].sort();
      };
      const all = collect(container);
      const leakedMtrl = all.filter((c) => c.startsWith("mtrl-"));
      const appClasses = all.filter((c) => c.startsWith("app-"));
      list.destroy();
      console.log(JSON.stringify({
        leakedMtrl,
        appCount: appClasses.length,
        hasRoot: appClasses.includes("app-virtual-list"),
        hasList: appClasses.includes("app-list"),
        hasSegmented: appClasses.includes("app-list--segmented"),
        handleClass: handleEl.className,
        sortHandle: VIRTUAL_LIST_SORT_HANDLE,
        sortGhost: VIRTUAL_LIST_SORT_GHOST,
      }));
    `) as {
      leakedMtrl: string[];
      appCount: number;
      hasRoot: boolean;
      hasList: boolean;
      hasSegmented: boolean;
      handleClass: string;
      sortHandle: string;
      sortGhost: string;
    };

    expect(result.leakedMtrl).toEqual([]);
    expect(result.hasRoot).toBe(true);
    expect(result.hasList).toBe(true);
    expect(result.hasSegmented).toBe(true);
    expect(result.appCount).toBeGreaterThan(3);
    expect(result.handleClass).toBe("app-virtual-list__sort-handle");
    expect(result.sortHandle).toBe(".mtrl-virtual-list__sort-handle");
    expect(result.sortGhost).toBe("mtrl-virtual-list__sort-ghost");
  });

  test("accordion and virtual-list SCSS emit zero .mtrl- selectors when base.$prefix is 'app'", () => {
    for (const file of [
      "src/styles/components/accordion",
      "src/styles/components/virtual-list",
      "src/styles/components/virtual-list-recipes",
    ]) {
      const css = sass.compileString(
        `@use "material/src/styles/abstract/base" with ($prefix: "app"); @use "${file}";`,
        { loadPaths: [root, resolve(root, "node_modules")], style: "compressed", logger: sass.Logger.silent },
      ).css;
      const mtrlMatches = css.match(/\.mtrl-[\w-]+/g) ?? [];
      expect(mtrlMatches).toEqual([]);
      expect(css).toContain(".app-");
    }
  });

  test("default prefix ('mtrl') output stays byte-identical to 3.3.0 for accordion and virtual-list", () => {
    const domCheck = runIsolated(`
      import { JSDOM } from "jsdom";
      const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/" });
      Object.assign(globalThis, {
        window: dom.window, document: dom.window.document,
        Element: dom.window.Element, HTMLElement: dom.window.HTMLElement,
        Node: dom.window.Node, Event: dom.window.Event,
        AbortController: dom.window.AbortController, AbortSignal: dom.window.AbortSignal,
        ResizeObserver: class { observe() {} unobserve() {} disconnect() {} },
        getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
        requestAnimationFrame: (fn) => setTimeout(fn, 0),
        cancelAnimationFrame: (id) => clearTimeout(id),
      });
      const { createAccordion: newAcc } = await import("./src/components/accordion");
      const { createVirtualList: newVl } = await import("./src/components/virtual-list");
      const { createAccordion: oldAcc } = await import("material-addons-330/components/accordion");
      const { createVirtualList: oldVl } = await import("material-addons-330/components/virtual-list");

      const accCfg = {
        rows: [
          { id: "a", title: "Account", supportingText: "Profile", badge: "1", expanded: true, content: "Body A" },
          { id: "b", title: "Billing", disabled: true, content: "Body B" },
        ],
      };
      const aOld = oldAcc(accCfg);
      const aNew = newAcc(accCfg);
      const normalizeIds = (html) => html.replace(/mtrl-accordion-\\d+/g, "mtrl-accordion-N");
      const accOldHtml = normalizeIds(aOld.element.outerHTML);
      const accNewHtml = normalizeIds(aNew.element.outerHTML);
      aOld.destroy();
      aNew.destroy();

      const c1 = document.createElement("div");
      const c2 = document.createElement("div");
      document.body.append(c1, c2);
      const vlCfg = {
        variant: "segmented",
        items: [{ id: "1", headline: "One" }, { id: "2", headline: "Two" }],
        itemHeight: 56,
        renderItem: (item) => \`<span>\${item.headline}</span>\`,
      };
      const vOld = oldVl({ ...vlCfg, container: c1 });
      const vNew = newVl({ ...vlCfg, container: c2 });
      const vlOldHtml = c1.innerHTML;
      const vlNewHtml = c2.innerHTML;
      vOld.destroy();
      vNew.destroy();

      console.log(JSON.stringify({ accSame: accNewHtml === accOldHtml, vlSame: vlNewHtml === vlOldHtml, accOldHtml, accNewHtml, vlOldHtml, vlNewHtml }));
    `) as { accSame: boolean; vlSame: boolean; accOldHtml: string; accNewHtml: string; vlOldHtml: string; vlNewHtml: string };

    expect(domCheck.accNewHtml).toBe(domCheck.accOldHtml);
    expect(domCheck.vlNewHtml).toBe(domCheck.vlOldHtml);

    // virtual-list-recipes CSS is byte-identical to 3.3.0; accordion (narrow
    // table) and virtual-list (stripes) gained fixes on next after 3.3.0, so
    // verify their default output compiles cleanly with mtrl- prefixes only.
    const oldRecipesCss = sass.compileString(
      `@use "node_modules/material-addons-330/src/styles/components/virtual-list-recipes";`,
      { loadPaths: [root, resolve(root, "node_modules")], style: "compressed", logger: sass.Logger.silent },
    ).css;
    const newRecipesCss = sass.compileString(
      `@use "src/styles/components/virtual-list-recipes";`,
      { loadPaths: [root, resolve(root, "node_modules")], style: "compressed", logger: sass.Logger.silent },
    ).css;
    expect(newRecipesCss).toBe(oldRecipesCss);

    for (const name of ["accordion", "virtual-list"]) {
      const css = sass.compileString(
        `@use "src/styles/components/${name}";`,
        { loadPaths: [root, resolve(root, "node_modules")], style: "compressed", logger: sass.Logger.silent },
      ).css;
      expect(css).toContain(`.mtrl-${name}`);
      expect(css).not.toContain("#{$_p}");
    }
  });
});
