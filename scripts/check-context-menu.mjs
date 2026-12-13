import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { createServer } from "vite";
import { MATERIAL_DEPS } from "./vite-deps.mjs";

const fixture = "/test/browser/context-menu.html";
const server = await createServer({
  configFile: false,
  optimizeDeps: { include: MATERIAL_DEPS, entries: ["test/browser/context-menu.html"] },
  server: { host: "127.0.0.1", port: 0, hmr: false },
});

try {
  await server.listen();
  const { port } = server.httpServer.address();
  for (const engine of [chromium, firefox, webkit]) {
    const browser = await engine.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 640, height: 480 }, reducedMotion: "reduce", hasTouch: true });
      page.setDefaultTimeout(7_500);
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.goto(`http://127.0.0.1:${port}${fixture}`);
      await page.waitForFunction(() => Boolean(window.contextMenu));
      const menu = page.locator(".mtrl-context-menu");
      const target = page.locator("#target");
      const open = async () => {
        await menu.waitFor({ state: "visible" });
        await page.waitForFunction(() => document.querySelector(".mtrl-context-menu")?.getAnimations().every(animation => animation.playState !== "running"));
      };
      const closed = () => menu.waitFor({ state: "hidden" });
      const expectFocus = name => page.waitForFunction(name => {
        const element = document.activeElement;
        return element.id === name || element.getAttribute("data-id") === name;
      }, name);
      const nativeContextMenu = selector => page.locator(selector).evaluate(node => {
        const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2 });
        return node.dispatchEvent(event);
      });

      for (const selector of ["#outside", "#editable", "#rich"]) {
        assert.ok(await nativeContextMenu(selector), `${selector} keeps its native context menu`);
      }
      await page.locator("#editable").focus();
      assert.ok(await page.locator("#editable").evaluate(node => node.dispatchEvent(
        new KeyboardEvent("keydown", { key: "F10", shiftKey: true, bubbles: true, cancelable: true }),
      )), "editable fields keep native keyboard behavior");
      assert.equal(await menu.count(), 0);

      const targetBox = await target.boundingBox();
      const point = { x: targetBox.x + 12, y: targetBox.y + 8 };
      await page.mouse.click(point.x, point.y, { button: "right" });
      await open();
      const pointerBox = await menu.boundingBox();
      assert.ok(Math.abs(pointerBox.x - point.x) <= 1 && Math.abs(pointerBox.y - point.y) <= 1, "secondary-click anchors at the pointer");
      await page.locator("#outside").click();
      await closed();
      await expectFocus("outside");

      await target.focus();
      await page.keyboard.press("Shift+F10");
      await open();
      await expectFocus("preview");
      const keyboardBox = await menu.boundingBox();
      assert.ok(Math.abs(keyboardBox.x - targetBox.x) <= 1 && Math.abs(keyboardBox.y - targetBox.y - targetBox.height) <= 1, "keyboard invocation anchors to the focused child");
      await page.keyboard.press("ArrowDown");
      await expectFocus("unavailable");
      await page.keyboard.press("Enter");
      assert.equal(await page.locator("#result").textContent(), "", "disabled actions cannot be selected");
      await page.keyboard.press("ArrowDown");
      await expectFocus("rename");
      await page.keyboard.press("Enter");
      await closed();
      assert.equal(await page.locator("#result").textContent(), "rename");
      await expectFocus("target");

      await target.dispatchEvent("keydown", { key: "ContextMenu", bubbles: true, cancelable: true });
      await open();
      await page.keyboard.press("Escape");
      await closed();
      await expectFocus("target");

      // The scope itself has no tab stop. Traverse from the focused child.
      for (const [key, destination] of [["Tab", "editable"], ["Shift+Tab", "outside"]]) {
        await target.focus();
        await page.keyboard.press("Shift+F10");
        await open();
        await expectFocus("preview");
        await page.keyboard.press(key);
        await closed();
        await expectFocus(destination);
      }

      await page.mouse.click(638, 478, { button: "right" });
      await open();
      const edge = await menu.boundingBox();
      assert.ok(edge.x >= 7 && edge.y >= 7 && edge.x + edge.width <= 633 && edge.y + edge.height <= 473, "the full surface stays inside the viewport");
      await page.keyboard.press("Escape");
      await closed();
      await expectFocus("edge");

      const touch = (type, options = {}) => target.dispatchEvent(type, {
        bubbles: true, composed: true, isPrimary: true, pointerId: 5, pointerType: "touch",
        clientX: point.x, clientY: point.y, ...options,
      });
      for (const cancel of [
        () => touch("pointermove", { clientX: point.x + 16 }),
        () => touch("pointercancel"),
        () => page.evaluate(() => window.dispatchEvent(new Event("scroll"))),
        () => touch("pointerup"),
      ]) {
        await touch("pointerdown");
        await cancel();
        await page.waitForTimeout(550);
        assert.equal(await menu.count(), 0, "a cancelled hold leaves the menu closed");
      }
      await touch("pointerdown");
      await open();
      await touch("pointerup");
      assert.equal(await target.evaluate(node => node.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }))), false, "the long press consumes its follow-up click");
      assert.ok(await menu.isVisible());
      await page.keyboard.press("Escape");
      await closed();

      if (engine === chromium) {
        const protocol = await page.context().newCDPSession(page);
        try {
          await protocol.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
          await open();
          await protocol.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
          assert.ok(await menu.isVisible(), "releasing a trusted hold leaves the menu open");
          await page.keyboard.press("Escape");
          await closed();
        } finally {
          await protocol.detach();
        }
      }

      await touch("pointerdown");
      await page.evaluate(() => window.contextMenu.destroy());
      await page.waitForTimeout(550);
      assert.ok(await nativeContextMenu("#target"), "destroy removes trigger listeners");
      assert.equal(await menu.count(), 0, "destroy cancels the pending hold and removes the surface");
      assert.equal(await page.locator("#scope").getAttribute("aria-controls"), "previous");
      assert.equal(await page.locator("#scope").getAttribute("aria-haspopup"), null);
      assert.deepEqual(errors, []);
      console.log(`${engine.name()}: pointer and keyboard positioning, arrow navigation, Tab and Shift+Tab traversal, Escape focus return, native behavior, touch cancellation, fitting, and teardown passed.`);
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
