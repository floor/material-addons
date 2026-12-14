import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { createServer } from "vite";

const fixture = "test/browser/navigation-menu.html";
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
      const page = await browser.newPage({ viewport: { width: 640, height: 480 } });
      page.setDefaultTimeout(7_500);
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.goto(`http://127.0.0.1:${port}/${fixture}`);
      const nav = page.getByRole("navigation", { name: "Site navigation" });
      const products = nav.getByRole("button", { name: "Products" });
      const resources = nav.getByRole("button", { name: "Resources" });
      const home = nav.getByRole("link", { name: "Home" });
      const overview = nav.getByRole("link", { name: "Overview" });
      const guides = nav.getByRole("link", { name: "Guides" });
      const docs = nav.getByRole("link", { name: "Documentation" });
      const contact = nav.getByRole("link", { name: "Contact" });
      const outside = page.getByRole("textbox", { name: "Outside" });
      const expectFocus = async locator => {
        assert.ok(await locator.evaluate(element => document.activeElement === element));
      };
      const key = async (value, focus) => {
        await page.keyboard.press(value);
        await expectFocus(focus);
      };
      const panelFor = async trigger => nav.locator(`[id="${await trigger.getAttribute("aria-controls")}"]`);
      const expectExpanded = async (trigger, expanded) => {
        assert.equal(await trigger.getAttribute("aria-expanded"), String(expanded));
        assert.equal(await (await panelFor(trigger)).isVisible(), expanded);
      };

      assert.equal(await nav.evaluate(element => element.localName), "nav");
      assert.equal(await nav.getByRole("menu").count(), 0);
      assert.equal(await nav.getByRole("menuitem").count(), 0);
      assert.equal(await home.getAttribute("href"), "#home");
      assert.equal(await home.getAttribute("aria-current"), "page");
      assert.equal(await nav.locator("[aria-current=page]").count(), 1);
      const productPanel = await panelFor(products);
      const resourcePanel = await panelFor(resources);
      assert.notEqual(await productPanel.getAttribute("id"), await resourcePanel.getAttribute("id"));
      assert.equal(await productPanel.evaluate(panel => panel.localName), "ul");
      await expectExpanded(products, false);
      await expectExpanded(resources, false);

      await page.locator("#before").focus();
      await key("Tab", home);
      await key("Tab", products);
      await key("Tab", resources);
      await key("Shift+Tab", products);
      await key("Enter", products);
      await expectExpanded(products, true);
      await key("Tab", overview);
      await key("Tab", guides);
      await key("Shift+Tab", overview);
      await key("Shift+Tab", products);
      await key("Tab", overview);
      await key("Escape", products);
      await expectExpanded(products, false);
      await key("Space", products);
      await expectExpanded(products, true);
      await key("Space", products);
      await expectExpanded(products, false);

      await products.click();
      await expectExpanded(products, true);
      await resources.click();
      await expectExpanded(products, false);
      await expectExpanded(resources, true);
      await docs.focus();
      await key("Tab", contact);
      await key("Tab", outside);
      await expectExpanded(resources, false);
      await products.click();
      await overview.focus();
      await outside.click();
      await expectExpanded(products, false);
      await expectFocus(outside);

      await resources.focus();
      await key("Enter", resources);
      await key("Tab", docs);
      assert.equal(await docs.getAttribute("href"), "#docs");
      assert.equal(await docs.getAttribute("tabindex"), null);
      await docs.press("Enter");
      await page.waitForURL(/#docs$/);
      await page.evaluate(() => window.navigationMenu.setCurrent("#docs"));
      assert.equal(await nav.locator("[aria-current=page]").getAttribute("href"), "#docs");
      await page.evaluate(() => window.navigationMenu.setCurrent(null));
      assert.equal(await nav.locator("[aria-current=page]").count(), 0);

      await nav.evaluate(element => { element.dir = "rtl"; });
      await products.focus();
      await key("Enter", products);
      await expectExpanded(products, true);
      const wide = await productPanel.boundingBox();
      const bounds = await nav.boundingBox();
      assert.equal(await productPanel.evaluate(panel => getComputedStyle(panel).position), "absolute");
      assert.ok(Math.abs(wide.x + wide.width - bounds.x - bounds.width) < 1, "RTL panel aligns at inline start");
      await page.setViewportSize({ width: 320, height: 480 });
      const stableLayout = await page.waitForFunction(({ panel, products, resources, state }) => {
        // Playwright calls the predicate once before scheduling animation frames.
        if (!state.onAnimationFrame) {
          state.onAnimationFrame = true;
          return false;
        }
        if (innerWidth !== 320 || getComputedStyle(panel).position !== "static") {
          state.previous = null;
          return false;
        }
        const read = element => {
          const { x, y, width, height } = element.getBoundingClientRect();
          return { x, y, width, height };
        };
        const layout = { narrow: read(panel), trigger: read(products), following: read(resources) };
        const reading = JSON.stringify(layout);
        const stable = state.previous === reading;
        state.previous = reading;
        return stable && layout;
      }, {
        panel: await productPanel.elementHandle(),
        products: await products.elementHandle(),
        resources: await resources.elementHandle(),
        state: { onAnimationFrame: false, previous: null },
      }, { polling: "raf", timeout: 5_000 });
      const { narrow, trigger, following } = await stableLayout.jsonValue();
      assert.ok(narrow.y >= trigger.y + trigger.height && narrow.y + narrow.height <= following.y);
      assert.ok(narrow.x >= 0 && narrow.x + narrow.width <= 320);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

      await page.evaluate(() => {
        const { element } = window.navigationMenu;
        window.detachedButton = element.querySelector("button");
        window.navigationMenu.destroy();
        window.navigationMenu.destroy();
        window.detachedButton.click();
      });
      assert.equal(await nav.count(), 0);
      assert.equal(await page.evaluate(() => window.detachedButton.getAttribute("aria-expanded")), "false");
      await page.locator("#before").focus();
      await key("Tab", outside);
      assert.deepEqual(errors, []);
      console.log(`${name}: navigation landmark, native links, disclosure focus, dismissal, narrow RTL layout and teardown passed.`);
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
