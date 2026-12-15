import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";
import { createServer } from "vite";

const fixture = "test/browser/accordion-baseline.html";
const engines = { chromium, webkit };
const names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(engines);
for (const name of names) assert.ok(Object.hasOwn(engines, name), `Unknown browser: ${name}`);

const server = await createServer({
  configFile: false,
  optimizeDeps: { entries: [fixture] },
  server: { host: "127.0.0.1", port: 0, hmr: false },
});
const failures = [];
try {
  await server.listen();
  const url = `http://127.0.0.1:${server.httpServer.address().port}/${fixture}`;
  for (const name of names) {
    const browser = await engines[name].launch();
    try {
      const page = await browser.newPage({ viewport: { width: 900, height: 640 } });
      await page.goto(url);
      await page.waitForFunction(() => window.fixture);
      const before = await page.evaluate(() => {
        const [first, second] = window.fixture.panels.getPanels();
        const header = getComputedStyle(first.header);
        const drawer = document.querySelector("#drawer .mtrl-drawer__item");
        return {
          drawerHeight: drawer?.getBoundingClientRect().height,
          headerHeight: first.header.getBoundingClientRect().height,
          compactHeight: second.header.getBoundingClientRect().height,
          padding: [header.paddingInlineStart, header.paddingInlineEnd],
          hitTarget: getComputedStyle(second.header, "::after").height,
          gridRows: getComputedStyle(first.region).gridTemplateRows,
          innerTransform: getComputedStyle(first.parts.regionInner).transform,
          inert: first.region.inert,
        };
      });
      const legacy = page.getByRole("region", { name: "Existing expansion panels" });
      const header = legacy.getByRole("button", { name: "Invoices", exact: true });
      await header.hover();
      await page.mouse.down();
      const ripple = await header.locator(".mtrl-ripple-wave.active:not(.fade-out)").count();
      await page.mouse.up();
      const after = await page.evaluate(() => {
        const [panel] = window.fixture.panels.getPanels();
        return {
          expanded: panel.header.getAttribute("aria-expanded"),
          inert: panel.region.inert,
        };
      });
      const result = { ...before, ...after, initiallyInert: before.inert, ripple };
      console.log(`${name} pinned Drawer and legacy Accordion ${JSON.stringify(result)}`);
      const check = (condition, message) => { if (!condition) failures.push(`${name}: ${message}`); };
      check(before.drawerHeight === 56, "Drawer must provide the 56px reference");
      check(before.headerHeight === 56 && before.compactHeight === 36, "header geometry must be 56px and 36px");
      check(before.padding.join(" ") === "16px 24px", "header inline padding must be 16px / 24px");
      check(before.hitTarget === "48px", "dense header must extend its touch target to 48px");
      check(before.gridRows === "0px" && before.innerTransform === "matrix(1, 0, 0, 0, 0, 0)", "closed panel must combine the grid and scaleY reveals");
      check(before.inert && after.expanded === "true" && !after.inert, "inert must follow expansion");
      check(ripple === 1, "press must start a real core ripple");
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
assert.deepEqual(failures, [], "Legacy Accordion does not meet the approved Drawer contract");
