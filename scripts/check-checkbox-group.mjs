import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { createServer } from "vite";
import { MATERIAL_DEPS } from "./vite-deps.mjs";

const fixture = "test/browser/checkbox-group.html";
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
      const page = await browser.newPage();
      page.setDefaultTimeout(7_500);
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.goto(`http://127.0.0.1:${port}/${fixture}`);
      const group = page.getByRole("group", { name: "Notifications" });
      const parent = group.getByRole("checkbox", { name: "Select all channels" });
      const email = group.getByRole("checkbox", { name: "Email" });
      const sms = group.getByRole("checkbox", { name: "Text message" });
      const app = group.getByRole("checkbox", { name: "In-app" });
      const postal = group.getByRole("checkbox", { name: "Postal mail" });
      const submit = page.getByRole("button", { name: "Submit preferences" });
      const values = () => page.evaluate(() => window.group.getValue());
      const setValue = values => page.evaluate(values => window.group.setValue(values), values);
      const changes = () => page.evaluate(() => window.changes);
      const formValues = () => page.locator("#preferences").evaluate(form => [...new FormData(form)]);
      const state = () => parent.evaluate(input => [input.checked, input.indeterminate]);

      assert.deepEqual(await state(), [false, true], "initial partial selection is mixed");
      assert.deepEqual(await values(), ["email", "sms"]);
      assert.deepEqual(await formValues(), [["channel", "email"]]);
      assert.ok(await sms.isDisabled());
      assert.equal(await parent.getAttribute("name"), null);
      assert.match(await parent.ariaSnapshot(), /\[checked=mixed\]/);

      await page.locator("#before").focus();
      await page.keyboard.press("Tab");
      assert.ok(await parent.evaluate(input => document.activeElement === input));
      await page.keyboard.press("Space");
      assert.deepEqual(await state(), [true, false]);
      assert.deepEqual(await values(), ["email", "sms", "app", ""]);
      await page.keyboard.press("Tab");
      assert.ok(await email.evaluate(input => document.activeElement === input));
      await page.keyboard.press("Tab");
      assert.ok(await app.evaluate(input => document.activeElement === input), "Tab skips the disabled option");
      await page.keyboard.press("Space");
      assert.deepEqual(await state(), [false, true]);
      await app.click();
      assert.deepEqual(await state(), [true, false]);

      await submit.click();
      assert.deepEqual(await page.evaluate(() => window.submitted), ["email", "app", ""]);
      assert.deepEqual(await formValues(), [["channel", "email"], ["channel", "app"], ["channel", ""]]);

      await parent.click();
      assert.deepEqual(await state(), [false, false]);
      assert.deepEqual(await values(), ["sms"], "bulk changes leave a selected disabled option alone");
      assert.deepEqual(await formValues(), []);
      assert.deepEqual(await changes(), [
        ["email", "sms", "app", ""], ["email", "sms", ""], ["email", "sms", "app", ""], ["sms"],
      ]);

      await setValue(["app", "", "missing"]);
      assert.deepEqual(await values(), ["app", ""], "programmatic selection can clear a disabled option");
      await parent.click();
      assert.deepEqual(await values(), ["email", "app", ""], "bulk changes leave an unchecked disabled option alone");
      await setValue(["app", ""]);
      await page.evaluate(() => window.group.setDisabled(true));
      for (const control of [parent, email, sms, app, postal]) assert.ok(await control.isDisabled());
      assert.deepEqual(await formValues(), []);
      await page.locator("#before").focus();
      await page.keyboard.press("Tab");
      assert.ok(await submit.evaluate(button => document.activeElement === button));
      await page.evaluate(() => window.group.setDisabled(false));
      assert.ok(await parent.isEnabled());
      assert.ok(await sms.isDisabled(), "enabling the group preserves option-level disabling");

      await page.evaluate(() => {
        const form = document.querySelector("#preferences");
        form.addEventListener("reset", event => event.preventDefault(), { once: true });
        form.reset();
        document.querySelector("#other").reset();
      });
      assert.deepEqual(await values(), ["app", ""], "canceled or unrelated reset leaves selection alone");
      assert.deepEqual(await state(), [false, true]);

      await setValue([]);
      await page.getByRole("button", { name: "Reset preferences" }).click();
      await page.waitForFunction(() => document.querySelector(".mtrl-checkbox-group input").indeterminate);
      assert.deepEqual(await values(), ["email", "sms"]);
      assert.deepEqual(await formValues(), [["channel", "email"]]);
      await setValue(["email", "app", ""]);
      await page.evaluate(() => document.querySelector("#preferences").reset());
      await page.waitForFunction(() => document.querySelector(".mtrl-checkbox-group input").indeterminate);
      assert.deepEqual(await values(), ["email", "sms"]);
      assert.equal((await changes()).length, 5, "programmatic updates, disabling and resets are silent");

      await page.evaluate(() => {
        const allDisabled = window.createCheckboxGroup({
          label: "Unavailable choices",
          options: [{ label: "Locked", value: "locked", disabled: true }],
          value: ["locked"],
          selectAllLabel: "Select unavailable",
        });
        const withoutParent = window.createCheckboxGroup({
          label: "Simple choices",
          options: [{ label: "Solo", value: "solo" }],
        });
        document.body.append(allDisabled.element, withoutParent.element);
        window.group.destroy();
      });
      await group.waitFor({ state: "detached" });
      assert.ok(await page.getByRole("checkbox", { name: "Select unavailable" }).isDisabled());
      assert.equal(await page.getByRole("checkbox", { name: "Select unavailable" }).isChecked(), false);
      assert.equal(await page.getByRole("group", { name: "Simple choices" }).getByRole("checkbox").count(), 1);
      assert.deepEqual(errors, []);
      console.log(`${name}: checkbox group labeling, Tab/Space, bulk and mixed state, disabled options, submission and reset passed.`);
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
