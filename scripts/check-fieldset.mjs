import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { createServer } from "vite";

const fixture = "test/browser/fieldset.html";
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
      const page = await browser.newPage();
      page.setDefaultTimeout(7_500);
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.goto(`http://127.0.0.1:${port}/${fixture}`);
      const outer = page.getByRole("group", { name: "Delivery preferences", exact: true });
      const nested = page.getByRole("group", { name: "Postal details", exact: true });
      const city = page.getByRole("textbox", { name: "City" });
      const postal = page.getByRole("textbox", { name: "Postal code" });
      const account = page.getByRole("textbox", { name: "Account" });
      const before = page.getByRole("button", { name: "Before the groups" });
      const save = page.getByRole("button", { name: "Save preferences" });
      const reset = page.getByRole("button", { name: "Reset preferences" });
      const data = () => page.locator("#preferences").evaluate(form => Object.fromEntries(new FormData(form)));
      const submissions = () => page.evaluate(() => window.submissions);
      const expectFocus = async locator => {
        assert.ok(await locator.evaluate(element => document.activeElement === element));
      };
      const tab = async locator => {
        await page.keyboard.press("Tab");
        await expectFocus(locator);
      };
      const ownDisabled = locator => locator.evaluate(input => input.disabled);

      await outer.waitFor({ state: "visible" });
      assert.equal(await outer.getAttribute("role"), null);
      assert.equal(await outer.locator(":scope > legend").textContent(), "Delivery preferences");
      assert.equal(await nested.locator(":scope > legend").textContent(), "Postal details");
      const descriptionId = await outer.getAttribute("aria-describedby");
      assert.equal(await page.evaluate(id => document.getElementById(id).textContent, descriptionId), "Used to prepare your delivery.");
      assert.ok(await city.isDisabled() && await postal.isDisabled() && await account.isDisabled());
      assert.equal(await ownDisabled(city), false);
      assert.equal(await ownDisabled(postal), false);
      assert.equal(await ownDisabled(account), true);
      assert.deepEqual(await data(), {});
      await before.focus();
      await tab(save);

      await page.evaluate(() => { window.fieldset.element.disabled = false; });
      assert.ok(await city.isEnabled() && await postal.isEnabled() && await account.isDisabled());
      assert.deepEqual(await data(), { city: "Berlin", postal: "10115" });
      await before.focus();
      await tab(city);
      await tab(postal);
      await tab(save);

      await city.fill("Paris");
      await postal.fill("75001");
      await save.click();
      assert.deepEqual(await submissions(), [{ city: "Paris", postal: "75001" }]);

      await page.evaluate(() => {
        window.nested.element.disabled = true;
        window.fieldset.element.disabled = true;
        window.fieldset.element.disabled = false;
      });
      assert.ok(await city.isEnabled() && await postal.isDisabled() && await account.isDisabled());
      assert.deepEqual(await data(), { city: "Paris" });
      await before.focus();
      await tab(city);
      await tab(save);
      await reset.click();
      assert.equal(await city.inputValue(), "Berlin");
      assert.equal(await postal.inputValue(), "10115");
      await page.evaluate(() => { window.nested.element.disabled = false; });
      assert.deepEqual(await data(), { city: "Berlin", postal: "10115" });
      assert.equal(await ownDisabled(account), true);

      await page.evaluate(() => {
        window.extra = document.createElement("span");
        window.extra.textContent = "Extra caller content";
        window.fieldset.element.append(window.extra);
        window.fieldset.element.setAttribute("aria-describedby",
          `${window.fieldset.element.getAttribute("aria-describedby")} caller-hint`);
        window.nested.element.disabled = true;
        window.fieldset.element.disabled = true;
        window.fieldset.destroy();
        window.fieldset.destroy();
      });
      await outer.waitFor({ state: "detached" });
      assert.equal(await page.evaluate(id => document.getElementById(id), descriptionId), null);
      assert.equal(await page.evaluate(() => window.fieldset.element.getAttribute("aria-describedby")), "caller-hint");
      assert.ok(await city.isEnabled() && await postal.isDisabled() && await account.isDisabled());
      assert.ok(await page.evaluate(() => {
        const [city, nested, extra] = document.querySelector("#mount").children;
        return city === window.controls[0] && nested === window.nested.element && extra === window.extra;
      }));
      await page.evaluate(() => window.nested.destroy());
      assert.ok(await city.isEnabled() && await postal.isEnabled() && await account.isDisabled());
      assert.deepEqual(await data(), { city: "Berlin", postal: "10115" });
      assert.equal(await page.locator(".mtrl-fieldset").count(), 0);

      const detached = await page.evaluate(() => {
        const child = document.createElement("input");
        child.value = "Preserved";
        const group = window.createFieldset({ legend: "Detached", children: [child] });
        group.destroy();
        const released = !child.parentNode && child.value === "Preserved";
        group.element.append(child);
        group.destroy();
        return released && child.parentNode === group.element;
      });
      assert.equal(detached, true);
      const rejectsBlank = await page.evaluate(() => {
        try {
          window.createFieldset({ legend: " " });
          return false;
        } catch (error) {
          return error instanceof TypeError;
        }
      });
      assert.equal(rejectsBlank, true);
      assert.deepEqual(errors, []);
      console.log(`${name}: fieldset naming, nested disabling, keyboard traversal, FormData, reset and caller-owned cleanup passed.`);
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
