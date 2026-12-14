import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { createServer } from "vite";
import { MATERIAL_DEPS } from "./vite-deps.mjs";

const fixture = "test/browser/popover.html";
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
      const page = await browser.newPage({ viewport: { width: 640, height: 480 } });
      page.setDefaultTimeout(7_500);
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.goto(`http://127.0.0.1:${port}/${fixture}`);
      const trigger = page.getByRole("button", { name: "Project settings" });
      const panel = page.getByRole("dialog", { name: "Edit project settings" });
      const expectFocus = async (id) => {
        await page.waitForFunction(id => document.activeElement?.id === id, id);
      };
      const expectOpen = async () => {
        await panel.waitFor({ state: "visible" });
        await page.waitForFunction(() => document.querySelector("#trigger").getAttribute("aria-expanded") === "true");
      };
      const expectClosed = async () => {
        await panel.waitFor({ state: "hidden" });
        await page.waitForFunction(() => document.querySelector("#trigger").getAttribute("aria-expanded") === "false");
      };
      const fits = async () => {
        const { x, y, width, height } = await panel.boundingBox();
        const viewport = page.viewportSize();
        assert.ok(x >= 7 && y >= 7 && x + width <= viewport.width - 7 && y + height <= viewport.height - 7,
          `panel fits the viewport: ${JSON.stringify({ x, y, width, height })}`);
      };
      const placement = async (side, inline = "either") => {
        await page.waitForFunction(({ side, inline }) => {
          const anchor = document.querySelector("#trigger").getBoundingClientRect();
          const surface = window.panel.element.getBoundingClientRect();
          const gap = side === "top" ? anchor.top - surface.bottom : surface.top - anchor.bottom;
          const aligned = inline === "either" || Math.abs(anchor[inline] - surface[inline]) < 1;
          return Math.abs(gap - 8) < 1 && aligned;
        }, { side, inline });
      };

      assert.equal(await trigger.getAttribute("aria-haspopup"), "dialog");
      assert.equal(await trigger.getAttribute("aria-expanded"), "false");
      await page.locator("#before").focus();
      await page.keyboard.press("Tab");
      await expectFocus("trigger");
      await page.keyboard.press("Enter");
      await expectOpen();
      const panelId = await panel.getAttribute("id");
      assert.equal(await trigger.getAttribute("aria-controls"), panelId);
      assert.notEqual(panelId, "mtrl-popover-1");
      assert.equal(await panel.getAttribute("aria-modal"), null);
      await expectFocus(panelId);
      await placement("bottom", "left");
      await page.keyboard.press("Tab");
      await expectFocus("name");
      await page.keyboard.press("Shift+Tab");
      await expectFocus("trigger");
      await page.keyboard.press("Tab");
      await expectFocus("name");
      await page.keyboard.press("Tab");
      await expectFocus("done");
      await page.keyboard.press("Tab");
      await expectFocus("after");
      await page.keyboard.press("Shift+Tab");
      await expectFocus("done");
      await page.keyboard.press("Escape");
      await expectClosed();
      await expectFocus("trigger");
      assert.equal(await page.evaluate(() => window.submits), 0);

      await page.keyboard.press("Space");
      await expectOpen();
      await page.locator("#outside").click();
      await expectClosed();
      await expectFocus("outside");

      await trigger.click();
      await expectOpen();
      await panel.getByRole("textbox", { name: "Project name" }).fill("Migration");
      assert.ok(await panel.isVisible(), "interaction inside the popover keeps it open");
      await panel.getByRole("button", { name: "Done" }).click();
      await expectClosed();
      await expectFocus("trigger");

      await page.evaluate(() => window.panel.open());
      await expectOpen();
      await trigger.click();
      await expectClosed();
      await trigger.click();
      await expectOpen();
      await page.locator("#scroller").evaluate(node => { node.scrollTop = 30; });
      await placement("bottom", "left");
      await fits();
      await page.evaluate(() => window.panel.close());
      await expectClosed();

      await trigger.evaluate(node => {
        document.body.append(node, window.panel.element);
        node.dir = "rtl";
        Object.assign(node.style, { position: "fixed", left: "300px", top: "60px" });
      });
      await trigger.click();
      await expectOpen();
      await placement("bottom", "right");

      for (const style of [
        { top: "0", left: "0", right: "auto", bottom: "auto" },
        { top: "0", left: "auto", right: "0", bottom: "auto" },
        { top: "auto", left: "0", right: "auto", bottom: "0" },
        { top: "auto", left: "auto", right: "0", bottom: "0" },
      ]) {
        await trigger.evaluate((node, style) => Object.assign(node.style, style), style);
        await page.evaluate(() => window.dispatchEvent(new Event("resize")));
        await placement(style.bottom === "0" ? "top" : "bottom");
        await fits();
      }
      await page.setViewportSize({ width: 370, height: 285 });
      await placement("top");
      await fits();

      await page.locator("#panel-content").evaluate(node => node.classList.add("tall"));
      await page.waitForFunction(() => window.panel.element.scrollHeight > window.panel.element.clientHeight);
      await placement("top");
      await fits();

      await panel.getByRole("textbox", { name: "Project name" }).focus();
      await page.evaluate(() => {
        window.panel.destroy();
        window.panel.open();
      });
      assert.equal(await page.locator(".mtrl-popover").count(), 0);
      await expectFocus("trigger");
      assert.equal(await trigger.getAttribute("type"), "submit");
      assert.equal(await trigger.getAttribute("popovertarget"), "old-target");
      assert.equal(await trigger.getAttribute("popovertargetaction"), "show");
      assert.equal(await trigger.getAttribute("aria-haspopup"), "menu");
      assert.equal(await trigger.getAttribute("aria-controls"), "old-target");
      assert.equal(await trigger.getAttribute("aria-expanded"), "true");
      assert.deepEqual(errors, []);
      console.log(`${name}: popover keyboard traversal, focus, dismissal, viewport fitting, RTL, scroll, resize and teardown passed.`);
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
