import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { createServer } from "vite";

const fixture = "test/browser/page-indicator.html";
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
      const page = await browser.newPage({ viewport: { width: 360, height: 480 } });
      page.setDefaultTimeout(7_500);
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.goto(url);

      const indicator = page.getByRole("status", { name: "Photo gallery" });
      const dots = indicator.locator(".mtrl-page-indicator__dot");
      const selected = indicator.locator("[data-current]");
      const next = page.getByRole("button", { name: "Next slide" });
      assert.match(await indicator.ariaSnapshot(), /Page 2 of 5/);
      assert.equal(await dots.count(), 5);
      assert.equal(await selected.count(), 1);
      assert.ok(await dots.nth(1).evaluate(dot => dot.hasAttribute("data-current")));
      assert.equal(await indicator.locator(".mtrl-page-indicator__dots").getAttribute("aria-hidden"), "true");
      assert.equal(await indicator.getAttribute("tabindex"), null);
      assert.equal(await indicator.getByRole("button").count(), 0);

      await indicator.evaluate(element => {
        element.style.setProperty("--mtrl-sys-color-primary", "#123456");
        element.style.setProperty("--mtrl-sys-color-outline", "#654321");
      });
      const dotStyle = dot => {
        const { backgroundColor, width } = getComputedStyle(dot);
        return { backgroundColor, width };
      };
      assert.deepEqual(await selected.evaluate(dotStyle), { backgroundColor: "rgb(18, 52, 86)", width: "16px" });
      assert.deepEqual(await dots.first().evaluate(dotStyle), { backgroundColor: "rgb(101, 67, 33)", width: "6px" });

      const firstTwo = element => [...element.querySelectorAll(".mtrl-page-indicator__dot")].slice(0, 2)
        .map(dot => dot.getBoundingClientRect().left);
      const [first, second] = await indicator.evaluate(firstTwo);
      assert.ok(first < second);
      await indicator.evaluate(element => { element.dir = "rtl"; });
      const [rtlFirst, rtlSecond] = await indicator.evaluate(firstTwo);
      assert.ok(rtlFirst > rtlSecond);

      await selected.click();
      assert.equal(await indicator.textContent(), "Page 2 of 5");
      await page.locator("#before").focus();
      await page.keyboard.press("Tab");
      assert.ok(await next.evaluate(element => document.activeElement === element));
      await page.keyboard.press("Enter");
      assert.match(await indicator.ariaSnapshot(), /Page 3 of 5/);
      assert.ok(await dots.nth(2).evaluate(dot => dot.hasAttribute("data-current")));

      await page.evaluate(() => window.indicator.setPosition(8, 20));
      assert.match(await indicator.ariaSnapshot(), /Page 8 of 20/);
      assert.equal(await dots.count(), 0);
      assert.equal(await indicator.locator(".mtrl-page-indicator__dots").isVisible(), false);
      const rejectsInvalid = await page.evaluate(() => {
        try {
          window.indicator.setPosition(21);
          return false;
        } catch (error) {
          return error instanceof RangeError;
        }
      });
      assert.ok(rejectsInvalid);
      assert.equal(await indicator.textContent(), "Page 8 of 20");
      await page.evaluate(() => window.indicator.setPosition(1, 3));
      assert.equal(await dots.count(), 3);
      assert.match(await indicator.ariaSnapshot(), /Page 1 of 3/);
      assert.deepEqual(errors, []);
      console.log(`${name}: Page indicator name, live position, passive dots, token styles and RTL passed.`);
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
