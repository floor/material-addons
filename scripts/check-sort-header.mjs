import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { createServer } from "vite";

const fixture = "test/browser/sort-header.html";
const engines = { chromium, firefox, webkit };
const requested = process.argv.slice(2);
const names = requested.length ? requested : Object.keys(engines);
for (const name of names) assert.ok(Object.hasOwn(engines, name), `Unknown browser: ${name}`);

const server = await createServer({
  configFile: false,
  optimizeDeps: { entries: [fixture] },
  server: { host: "127.0.0.1", port: 0, hmr: false },
});
try {
  await server.listen();
  const url = `http://127.0.0.1:${server.httpServer.address().port}/${fixture}`;
  for (const name of names) {
    const browser = await engines[name].launch();
    try {
      const page = await browser.newPage();
      await page.goto(url);
      await page.waitForFunction(() => window.fixture);
      const table = page.getByRole("table", { name: "Inventory" });
      const item = table.getByRole("columnheader", { name: "Item", exact: true });
      const stock = table.getByRole("columnheader", { name: "Stock", exact: true });
      const action = stock.getByRole("button", { name: "Stock", exact: true });
      const icon = action.locator(".mtrl-button__icon");
      const requests = () => page.evaluate(() => window.fixture.requests);
      assert.equal(await item.getAttribute("aria-sort"), "ascending");
      assert.equal(await stock.getAttribute("scope"), "col");
      assert.equal(await stock.getAttribute("aria-sort"), null);
      assert.equal(await action.getAttribute("type"), "button");
      assert.equal(await icon.getAttribute("aria-hidden"), "true");
      assert.ok(await icon.locator("svg").isVisible());
      const unsorted = await icon.locator("path").getAttribute("d");

      await page.getByRole("button", { name: "Before" }).focus();
      await page.keyboard.press("Tab");
      assert.ok(await item.getByRole("button").evaluate(button => button === document.activeElement));
      await page.keyboard.press("Tab");
      assert.ok(await action.evaluate(button => button === document.activeElement));
      await page.keyboard.press("Enter");
      assert.deepEqual(await requests(), [["stock", "ascending"]]);
      assert.equal(await stock.getAttribute("aria-sort"), null, "the caller controls the sort state");

      await page.evaluate(() => {
        window.fixture.item.setDirection(null);
        window.fixture.stock.setDirection("ascending");
      });
      assert.equal(await item.getAttribute("aria-sort"), null);
      assert.equal(await stock.getAttribute("aria-sort"), "ascending");
      assert.notEqual(await icon.locator("path").getAttribute("d"), unsorted);
      assert.ok(await action.evaluate(button => button === document.activeElement));
      await page.keyboard.press("Space");
      assert.deepEqual(await requests(), [["stock", "ascending"], ["stock", "descending"]]);

      await page.evaluate(() => window.fixture.stock.setDirection("descending"));
      assert.equal(await stock.getAttribute("aria-sort"), "descending");
      await action.click();
      assert.deepEqual(await requests(), [["stock", "ascending"], ["stock", "descending"], ["stock", "ascending"]]);
      assert.equal(await page.evaluate(() => window.fixture.submits()), 0);
      assert.equal(await table.getByRole("cell", { name: "Chair" }).count(), 1);
      await page.evaluate(() => {
        const { stock } = window.fixture;
        const button = stock.element.querySelector("button");
        stock.destroy();
        button.click();
      });
      assert.equal(await stock.count(), 0);
      assert.equal((await requests()).length, 3);
      console.log(`Sort header passed in ${name}`);
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
