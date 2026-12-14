import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { createServer } from "vite";

const fixture = "test/browser/surface.html";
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
  const { port } = server.httpServer.address();
  for (const name of names) {
    const browser = await engines[name].launch();
    try {
      const page = await browser.newPage({ viewport: { width: 360, height: 480 } });
      page.setDefaultTimeout(7_500);
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.goto(`http://127.0.0.1:${port}/${fixture}`);

      const surface = page.locator("#surface");
      const empty = page.locator("#empty");
      const field = surface.getByRole("textbox", { name: "Name" });
      const link = surface.getByRole("link", { name: "Details" });
      assert.equal(await surface.evaluate(element => element.localName), "div");
      assert.equal(await surface.getAttribute("role"), null);
      assert.equal(await surface.getAttribute("tabindex"), null);
      assert.match(await surface.textContent(), /^Your details NameDetails$/);
      assert.equal(await empty.evaluate(element => element.childNodes.length), 0);
      assert.equal(await field.inputValue(), "Ada");

      const visual = element => {
        const { backgroundColor, color, borderTopLeftRadius, boxShadow, overflow } = getComputedStyle(element);
        return { backgroundColor, color, borderTopLeftRadius, boxShadow, overflow };
      };
      const defaults = await empty.evaluate(visual);
      const raised = await surface.evaluate(visual);
      assert.equal(defaults.boxShadow, "none");
      assert.notEqual(raised.boxShadow, "none");
      assert.notEqual(defaults.borderTopLeftRadius, raised.borderTopLeftRadius);
      assert.equal(raised.overflow, "visible");
      await surface.evaluate(element => {
        element.style.setProperty("--mtrl-sys-shape-corner-large", "23px");
        element.style.setProperty("--mtrl-sys-color-surface-container", "#123456");
        element.style.setProperty("--mtrl-sys-color-on-surface", "#fedcba");
      });
      assert.deepEqual(await surface.evaluate(visual), {
        ...raised,
        backgroundColor: "rgb(18, 52, 86)",
        color: "rgb(254, 220, 186)",
        borderTopLeftRadius: "23px",
      });

      await page.locator("#before").focus();
      await page.keyboard.press("Tab");
      assert.ok(await field.evaluate(element => document.activeElement === element));
      await field.fill("Grace");
      await page.keyboard.press("Tab");
      assert.ok(await link.evaluate(element => document.activeElement === element));
      assert.equal(await field.getAttribute("data-changed"), "true");
      await page.keyboard.press("Enter");
      await page.waitForURL(/#details$/);
      await surface.locator("label").click();
      assert.ok(await field.evaluate(element => document.activeElement === element));
      await surface.evaluate(element => element.remove());
      assert.equal(await surface.count(), 0);
      assert.deepEqual(errors, []);
      console.log(`${name}: surface tokens, child identity and state, native focus and link activation passed.`);
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
