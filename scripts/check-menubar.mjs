import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { createServer } from "vite";
import { MATERIAL_DEPS } from "./vite-deps.mjs";

const fixture = "test/browser/menubar.html";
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
      const page = await browser.newPage({ viewport: { width: 640, height: 480 }, reducedMotion: "reduce" });
      page.setDefaultTimeout(7_500);
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.goto(`http://127.0.0.1:${port}/${fixture}`);
      const bar = page.getByRole("menubar", { name: "Editor commands" });
      const file = bar.getByRole("menuitem", { name: "File", exact: true });
      const edit = bar.getByRole("menuitem", { name: "Edit", exact: true });
      const view = bar.getByRole("menuitem", { name: "View", exact: true });
      const help = bar.getByRole("menuitem", { name: "Help", exact: true });
      const popup = (label) => page.getByRole("menu", { name: label, exact: true });
      const command = (label, text) => popup(label).getByRole("menuitem", { name: text, exact: true });
      const before = page.locator("#before");
      const after = page.locator("#after");
      const actions = () => page.evaluate(() => window.commands);
      const expectFocus = async locator => {
        const element = await locator.elementHandle();
        try {
          await page.waitForFunction(element => document.activeElement === element, element);
        } finally {
          await element.dispose();
        }
      };
      const key = async (value, focus) => {
        await page.keyboard.press(value);
        await expectFocus(focus);
      };
      const expectOpen = async (label, trigger) => {
        await popup(label).waitFor({ state: "visible" });
        assert.equal(await trigger.getAttribute("aria-expanded"), "true");
        assert.equal(await trigger.getAttribute("aria-controls"), await popup(label).getAttribute("id"));
        assert.equal(await popup(label).count(), 1);
      };

      assert.equal(await file.getAttribute("tabindex"), "0");
      assert.equal(await edit.getAttribute("tabindex"), "-1");
      assert.equal(await view.getAttribute("aria-disabled"), "true");
      assert.equal(await file.getAttribute("aria-haspopup"), "menu");
      await before.focus();
      await key("Tab", file);
      await key("ArrowRight", edit);
      await key("End", help);
      await key("Home", file);
      await key("ArrowLeft", help);
      await key("ArrowRight", file);
      await key("Tab", after);
      await key("Shift+Tab", file);
      await key("ArrowDown", command("File", "New"));
      await expectOpen("File", file);
      await key("ArrowDown", command("File", "Rename"));
      assert.ok(await command("File", "Rename").isDisabled());
      await page.keyboard.press("Enter");
      assert.deepEqual(await actions(), []);
      assert.ok(await popup("File").isVisible());
      await command("File", "Rename").click({ force: true });
      assert.deepEqual(await actions(), []);
      assert.ok(await popup("File").isVisible());
      await key("ArrowRight", command("Edit", "Undo"));
      await expectOpen("Edit", edit);
      await popup("File").waitFor({ state: "hidden" });
      await key("ArrowLeft", command("File", "New"));
      await key("End", command("File", "Export"));
      await key("Home", command("File", "New"));
      await key("Escape", file);
      await popup("File").waitFor({ state: "hidden" });

      await key("ArrowUp", command("File", "Export"));
      await key("Tab", after);
      await popup("File").waitFor({ state: "hidden" });
      await key("Shift+Tab", file);
      await key("Enter", command("File", "New"));
      await key("Shift+Tab", before);
      await popup("File").waitFor({ state: "hidden" });
      await key("Tab", file);
      await key("Space", command("File", "New"));
      await key("ArrowRight", command("Edit", "Undo"));
      await key("ArrowRight", view);
      await page.keyboard.press("Enter");
      assert.equal(await view.getAttribute("aria-expanded"), "false");
      assert.deepEqual(await actions(), []);

      await file.click();
      await expectOpen("File", file);
      await edit.hover();
      await expectOpen("Edit", edit);
      await popup("File").waitFor({ state: "hidden" });
      await command("Edit", "Redo").click();
      await popup("Edit").waitFor({ state: "hidden" });
      assert.deepEqual(await actions(), [["edit", "redo"]]);
      await file.click();
      await expectOpen("File", file);
      await page.locator("#outside").click();
      await popup("File").waitFor({ state: "hidden" });
      await expectFocus(page.locator("#outside"));

      await bar.evaluate(element => { element.dir = "rtl"; });
      await file.focus();
      await key("ArrowLeft", edit);
      await key("ArrowRight", file);
      await key("ArrowDown", command("File", "New"));
      await key("ArrowRight", command("Help", "About"));
      await expectOpen("Help", help);
      await key("ArrowLeft", command("File", "New"));
      await expectOpen("File", file);
      await page.evaluate(() => window.bar.destroy());
      assert.equal(await page.locator(".mtrl-menu").count(), 0);
      assert.equal(await bar.count(), 0);
      await before.focus();
      await key("Tab", after);
      assert.deepEqual(errors, []);
      console.log(`${name}: menubar roles, roving focus, LTR/RTL switching, Tab, disabled actions, pointer and teardown passed.`);
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
