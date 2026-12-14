import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { createServer } from "vite";

const fixture = "test/browser/scroll-area.html";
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
      const viewport = { width: 400, height: 480 };
      const page = await browser.newPage({ viewport });
      page.setDefaultTimeout(7_500);
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.goto(url);

      const area = page.getByRole("region", { name: "Item list" });
      const rtl = page.getByRole("region", { name: "Wide content" });
      const button = area.getByRole("button", { name: "Check item" });
      const expectFocus = async locator =>
        assert.ok(await locator.evaluate(element => document.activeElement === element));

      assert.equal(await area.getByRole("listitem").count(), 16);
      assert.ok(await area.evaluate(element => element.scrollHeight > element.clientHeight));
      assert.ok(await rtl.evaluate(element => element.scrollWidth > element.clientWidth));
      const css = await area.evaluate(element => {
        element.style.setProperty("--mtrl-sys-color-outline", "#123456");
        element.style.setProperty("--mtrl-sys-color-surface-container", "#fedcba");
        const style = getComputedStyle(element);
        return {
          overflow: style.overflow,
          touchAction: style.touchAction,
          snap: style.scrollSnapType,
          colors: CSS.supports("scrollbar-color", "red blue") ? style.scrollbarColor : null,
        };
      });
      assert.equal(css.overflow, "auto");
      assert.equal(css.touchAction, "auto");
      assert.equal(css.snap, "none");
      if (css.colors !== null) assert.equal(css.colors, "rgb(18, 52, 86) rgb(254, 220, 186)");

      await page.locator("#before").focus();
      await page.keyboard.press("Tab");
      await expectFocus(area);
      assert.equal(await area.evaluate(element => getComputedStyle(element).outlineStyle), "solid");
      await page.keyboard.press("PageDown");
      await page.waitForFunction(() => document.querySelector("#vertical").scrollTop > 40);
      assert.equal(await page.evaluate(() => window.scrollY), 0);
      await page.keyboard.press("Home");
      await page.waitForFunction(() => document.querySelector("#vertical").scrollTop === 0);
      await page.keyboard.press("Tab");
      await expectFocus(button);
      await page.keyboard.press("Enter");
      assert.equal(await button.getAttribute("data-checked"), "true");
      await page.keyboard.press("Tab");
      await expectFocus(rtl);
      assert.equal(await rtl.evaluate(element => getComputedStyle(element).direction), "rtl");
      assert.equal(await rtl.evaluate(element => element.scrollLeft), 0);
      await page.keyboard.press("ArrowLeft");
      await page.waitForFunction(() => document.querySelector("#horizontal").scrollLeft < -5);
      await page.keyboard.press("Tab");
      await expectFocus(page.locator("#after"));
      await page.keyboard.press("Shift+Tab");
      await expectFocus(rtl);

      await area.hover();
      await page.mouse.wheel(0, 120);
      await page.waitForFunction(() => document.querySelector("#vertical").scrollTop > 40);
      assert.equal(await page.evaluate(() => window.scrollY), 0);
      assert.deepEqual(errors, []);
      console.log(`${name}: named region, native focus and keyboard scrolling, wheel, RTL and scrollbar colors passed.`);

      if (name === "chromium") {
        await page.emulateMedia({ forcedColors: "active" });
        assert.equal(await area.evaluate(element => getComputedStyle(element).scrollbarColor), "auto");

        const touch = await browser.newPage({ hasTouch: true, viewport });
        await touch.goto(url);
        const box = await touch.locator("#vertical").boundingBox();
        const client = await touch.context().newCDPSession(touch);
        const x = box.x + box.width / 2;
        const y = box.y + box.height - 25;
        await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
        for (const distance of [25, 50, 75, 100]) {
          await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - distance }] });
        }
        await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        await touch.waitForFunction(() => document.querySelector("#vertical").scrollTop > 40);
        assert.equal(await touch.evaluate(() => window.scrollY), 0);
        console.log("chromium: trusted touch swipe scrolled the region, and forced colors used the system scrollbar.");
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
