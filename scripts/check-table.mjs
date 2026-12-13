import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { createServer } from "vite";
import { MATERIAL_DEPS } from "./vite-deps.mjs";

const fixture = "test/browser/table.html";
const engines = { chromium, firefox, webkit };
const requested = process.argv.slice(2);
const names = requested.length ? requested : Object.keys(engines);
for (const name of names) assert.ok(Object.hasOwn(engines, name), `Unknown browser: ${name}`);

const server = await createServer({
  configFile: false,
  optimizeDeps: { include: MATERIAL_DEPS, entries: [fixture] },
  server: { host: "127.0.0.1", port: 0, hmr: false },
});

try {
  await server.listen();
  const { port } = server.httpServer.address();
  for (const name of names) {
    const browser = await engines[name].launch();
    try {
      const page = await browser.newPage({ viewport: { width: 360, height: 640 } });
      page.setDefaultTimeout(7_500);
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.goto(`http://127.0.0.1:${port}/${fixture}`);
      const report = page.getByRole("table", { name: "Stock report", exact: true });
      const archive = page.getByRole("table", { name: "Stock report archive", exact: true });
      await report.waitFor({ state: "visible" });
      assert.equal(await report.locator("caption").textContent(), "Stock report");
      assert.equal(await report.getAttribute("role"), null, "table semantics are native");
      assert.deepEqual(await report.getByRole("columnheader").allTextContents(), ["Location", "Stock", "Notes"]);
      assert.deepEqual(await report.getByRole("columnheader").evaluateAll(cells => cells.map(cell => cell.scope)), ["col", "col", "col"]);
      assert.deepEqual(await report.getByRole("rowheader").allTextContents(), [
        "North warehouse", "West warehouse", "South warehouse",
      ]);
      assert.deepEqual(await report.getByRole("rowheader").evaluateAll(cells => cells.map(cell => cell.scope)), ["row", "row", "row"]);

      const rows = report.locator("tbody").getByRole("row");
      assert.equal(await rows.count(), 3);
      assert.deepEqual(await rows.nth(0).getByRole("cell").allTextContents(), ["12045.75", "View details"]);
      assert.deepEqual(await rows.nth(1).getByRole("cell").allTextContents(), ["0", "<del>Pending</del>"]);
      assert.equal(await rows.nth(1).locator("del").count(), 0, "strings render as text");
      assert.deepEqual(await rows.nth(2).getByRole("cell").allTextContents(), ["", ""]);
      assert.deepEqual(await archive.getByRole("columnheader").allTextContents(), ["Location", "Stock", "Notes"]);
      assert.equal(await archive.locator("caption").count(), 0);
      assert.equal(await archive.getByRole("cell", { name: "No archived records" }).getAttribute("colspan"), "3");

      const stock = report.getByRole("columnheader", { name: "Stock" });
      const headerStyle = await stock.evaluate(cell => {
        const sample = document.createElement("span");
        sample.style.backgroundColor = "var(--mtrl-sys-color-surface-container)";
        cell.append(sample);
        const header = cell.closest("thead");
        const style = {
          align: getComputedStyle(cell).textAlign,
          variants: getComputedStyle(cell).fontVariantNumeric,
          fill: getComputedStyle(header).backgroundColor,
          token: getComputedStyle(sample).backgroundColor,
        };
        sample.remove();
        return style;
      });
      assert.equal(headerStyle.align, "end");
      assert.equal(headerStyle.variants, "tabular-nums");
      assert.equal(headerStyle.fill, headerStyle.token);
      assert.notEqual(headerStyle.fill, "rgba(0, 0, 0, 0)");
      await report.evaluate(table => { table.dir = "rtl"; });
      assert.equal(await stock.evaluate(cell => getComputedStyle(cell).direction), "rtl");
      assert.equal(await stock.evaluate(cell => getComputedStyle(cell).textAlign), "end");

      const scroller = page.getByRole("region", { name: "Scrollable report" });
      assert.ok(await scroller.evaluate(node => node.scrollWidth > node.clientWidth));
      await scroller.evaluate(node => { node.scrollLeft = node.scrollWidth; });
      assert.ok(await scroller.evaluate(node => node.scrollLeft > 0));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

      await page.locator("#before").focus();
      await page.keyboard.press("Tab");
      assert.ok(await scroller.evaluate(node => document.activeElement === node));
      await page.keyboard.press("Tab");
      assert.ok(await report.getByRole("link", { name: "View details" }).evaluate(node => document.activeElement === node));
      assert.deepEqual(errors, []);
      console.log(`${name}: native table name, scoped headers, text and numeric cells, empty data, styling and keyboard scrolling passed.`);
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
