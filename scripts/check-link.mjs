import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { createServer } from "vite";

const fixture = "test/browser/link.html";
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
      const shipping = page.getByRole("link", { name: "View shipping information" });
      const newTab = page.getByRole("link", { name: "Open shipping information in a new tab" });
      await page.getByRole("button", { name: "Before" }).focus();
      await page.keyboard.press("Tab");
      const appearance = await shipping.evaluate(anchor => {
        const styles = getComputedStyle(anchor);
        return {
          focused: anchor === document.activeElement,
          ring: styles.outlineStyle,
          underline: styles.textDecorationLine,
        };
      });
      assert.deepEqual(appearance, { focused: true, ring: "solid", underline: "underline" });
      assert.equal(await shipping.getAttribute("href"), "#shipping");
      assert.equal(await shipping.getAttribute("target"), null);
      await page.keyboard.press("Enter");
      await page.waitForURL(`${url}#shipping`);
      assert.equal(await newTab.getAttribute("rel"), "noopener");
      const [popup] = await Promise.all([page.context().waitForEvent("page"), newTab.click()]);
      await popup.waitForURL(`${url}#shipping`);
      assert.equal(await popup.evaluate(() => window.opener), null);
      await popup.close();
      console.log(`Link passed in ${name}`);
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
