import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { createServer } from "vite";

const fixture = "test/browser/preview-card.html";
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

      const trigger = page.getByRole("link", { name: "Read the guide" });
      const preview = page.locator(".mtrl-preview-card");
      const before = page.locator("#before");
      const after = page.locator("#after");
      const expectFocus = async locator =>
        assert.ok(await locator.evaluate(element => document.activeElement === element));
      const expectOpen = () => preview.waitFor({ state: "visible" });
      const expectClosed = () => preview.waitFor({ state: "hidden" });
      const placement = (side, inline) => page.waitForFunction(({ side, inline }) => {
        const link = document.querySelector("#guide").getBoundingClientRect();
        const card = window.preview.element.getBoundingClientRect();
        const aligned = Math.abs(link[inline] - card[inline]) < 1;
        const gap = side === "top" ? link.top - card.bottom : card.top - link.bottom;
        return aligned && Math.abs(gap) < 1 &&
          card.left >= 7 && card.right <= innerWidth - 7 &&
          card.top >= 7 && card.bottom <= innerHeight - 7;
      }, { side, inline });

      await preview.waitFor({ state: "attached" });
      await expectClosed();
      const id = await preview.getAttribute("id");
      assert.deepEqual((await trigger.getAttribute("aria-describedby")).split(" "), ["existing", id]);
      assert.equal(await preview.getAttribute("role"), "tooltip");
      assert.equal(await trigger.getAttribute("tabindex"), null);

      await before.focus();
      await page.keyboard.press("Tab");
      await expectFocus(trigger);
      await expectOpen();
      await placement("bottom", "left");
      await page.keyboard.press("Escape");
      await expectClosed();
      await expectFocus(trigger);
      await page.keyboard.press("Tab");
      await expectFocus(after);
      await page.keyboard.press("Shift+Tab");
      await expectOpen();
      await expectFocus(trigger);
      await page.keyboard.press("Enter");
      await page.waitForURL(/#destination$/);

      await page.evaluate(() => { window.scrollTo(0, 0); document.querySelector("#before").focus(); });
      await expectClosed();
      await trigger.hover();
      await expectOpen();
      await expectFocus(before);
      const card = await preview.boundingBox();
      await page.mouse.move(card.x + 12, card.y + 12, { steps: 4 });
      await page.waitForTimeout(220); // Remain visible beyond the pointer-leave grace period.
      assert.ok(await preview.isVisible());
      await before.hover();
      await expectClosed();

      await trigger.hover();
      await expectOpen();
      await page.keyboard.press("Escape");
      await expectClosed();
      await expectFocus(before);
      await before.hover();
      await page.evaluate(() => { history.replaceState(null, "", location.pathname); });
      await trigger.click();
      await page.waitForURL(/#destination$/);
      await expectClosed();

      await before.focus();
      await before.hover();
      await trigger.focus();
      await expectOpen();
      await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
      await expectClosed();

      await before.focus();
      await before.hover();
      await expectClosed();
      await trigger.evaluate(link => {
        link.dir = "rtl";
        Object.assign(link.style, { position: "fixed", right: "12px", bottom: "12px" });
      });
      await page.setViewportSize({ width: 320, height: 400 });
      await trigger.focus();
      await expectOpen();
      await placement("top", "right");
      await trigger.evaluate(link => {
        link.setAttribute("aria-describedby", `updated ${window.preview.element.id}`);
        window.preview.destroy();
        window.preview.destroy();
      });
      assert.equal(await trigger.getAttribute("aria-describedby"), "updated");
      assert.equal(await trigger.getAttribute("href"), "#destination");
      await expectFocus(trigger);
      assert.equal(await preview.count(), 0);
      await before.focus();
      await trigger.focus();
      assert.equal(await preview.count(), 0);
      assert.deepEqual(errors, []);
      console.log(`${name}: Preview card hover, focus, Escape, native link activation, RTL fitting and teardown passed.`);
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
