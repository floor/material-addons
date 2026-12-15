import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { createServer } from "vite";

const fixture = "test/browser/scrim.html";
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
      const toggle = page.getByRole("button", { name: "Toggle dimming" });
      const action = page.getByRole("button", { name: "Preview action" });
      const outside = page.getByRole("button", { name: "Outside" });
      const scrim = page.locator(".mtrl-scrim");

      assert.equal(await scrim.isVisible(), false);
      await toggle.click();
      assert.equal(await scrim.isVisible(), true);
      assert.equal(await scrim.getAttribute("aria-hidden"), "true");
      assert.deepEqual(await scrim.boundingBox(), await page.locator("#preview").boundingBox());
      const paint = await scrim.evaluate(element => {
        const styles = getComputedStyle(element);
        return [styles.backgroundColor, styles.opacity];
      });
      assert.deepEqual(paint, ["rgb(25, 30, 40)", "0.32"]);

      await scrim.click();
      assert.ok(await scrim.isVisible(), "dismissal is set by the caller");
      await toggle.focus();
      await page.keyboard.press("Tab");
      assert.ok(await action.evaluate(button => button === document.activeElement));
      await page.keyboard.press("Enter");
      assert.equal(await page.evaluate(() => window.fixture.actions()), 1);
      await page.keyboard.press("Tab");
      assert.ok(await outside.evaluate(button => button === document.activeElement));
      const scrollable = await page.evaluate(() => {
        const viewport = document.scrollingElement;
        return viewport.scrollHeight > viewport.clientHeight;
      });
      assert.ok(scrollable, "the fixture has scrollable overflow");
      await page.keyboard.press("End");
      await page.waitForFunction(() => window.scrollY > 0, undefined, { timeout: 7500 });
      await page.keyboard.press("Home");
      await page.waitForFunction(() => window.scrollY === 0, undefined, { timeout: 7500 });
      await page.evaluate(() => window.fixture.dismissOnClick());
      await scrim.click();
      assert.equal(await scrim.isVisible(), false);
      console.log(`Scrim passed in ${name}`);
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
