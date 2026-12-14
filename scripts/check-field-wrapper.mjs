import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { createServer } from "vite";

const fixture = "test/browser/field-wrapper.html";
const engines = { chromium, firefox, webkit };
const requested = process.argv.slice(2);
const names = requested.length ? requested : Object.keys(engines);
for (const name of names) assert.ok(Object.hasOwn(engines, name), `Unknown browser: ${name}`);

const server = await createServer({
  configFile: false,
  optimizeDeps: { include: ["material/components/text-field"], entries: [fixture] },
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
      const native = page.getByRole("textbox", { name: "Display name" });
      const material = page.getByRole("textbox", { name: "City" });
      const external = page.getByRole("combobox", { name: "Delivery method" });
      const expectFocus = async (control) => {
        await page.waitForFunction(control => document.activeElement === window.inputs[control], control);
      };
      const descriptions = control => control.evaluate(input => {
        const ids = input.getAttribute("aria-describedby")?.match(/\S+/g) ?? [];
        return ids.map(id => input.ownerDocument.getElementById(id)?.textContent);
      });
      const namesAndIds = await page.locator(".mtrl-field-wrapper__label").evaluateAll(labels => labels.map(label => ({
        id: label.htmlFor,
        name: label.textContent,
        control: label.control?.id,
        form: label.control?.form?.id,
      })));
      assert.equal(namesAndIds.length, 3);
      assert.equal(new Set(namesAndIds.map(label => label.id)).size, 3);
      assert.deepEqual(namesAndIds.map(label => label.name), ["Display name", "City", "Delivery method"]);
      for (const label of namesAndIds) {
        assert.equal(label.id, label.control);
        assert.equal(label.form, "profile");
      }
      assert.equal(await native.getAttribute("id"), "display-name");
      assert.deepEqual(await descriptions(native), [
        "Shown to teammates.", "The organization can see this name.", "Use your full name.",
      ]);
      assert.deepEqual(await descriptions(material), ["Material supporting text.", "Enter your home city."]);
      assert.deepEqual(await descriptions(external), ["Choose a delivery method."]);
      assert.equal(await external.getAttribute("aria-invalid"), "true");
      assert.equal(await page.locator(".mtrl-field-wrapper [aria-live], .mtrl-field-wrapper [role=alert]").count(), 1,
        "the wrapper leaves the Material live region and adds no duplicate one");

      const wrapperIds = await page.locator(".mtrl-field-wrapper [id]").evaluateAll(nodes => nodes.map(node => node.id));
      assert.equal(new Set(wrapperIds).size, wrapperIds.length);
      await page.locator("#before").focus();
      await page.keyboard.press("Tab");
      await expectFocus("native");
      await page.keyboard.press("Tab");
      await expectFocus("material");
      await page.locator(".mtrl-field-wrapper__label").getByText("Display name", { exact: true }).click();
      await expectFocus("native");
      await page.locator(".mtrl-field-wrapper__label").getByText("City", { exact: true }).click();
      await expectFocus("material");

      await page.evaluate(() => {
        window.wrappers.native.setDescription("Use the name shown on your badge.");
        window.wrappers.native.setError("The name is incomplete.");
        window.wrappers.material.setError("Enter a city.");
      });
      const nativeErrorId = await page.locator("#native-slot .mtrl-field-wrapper__error").getAttribute("id");
      assert.equal(await native.getAttribute("aria-invalid"), "true");
      assert.equal(await material.getAttribute("aria-invalid"), "true");
      assert.deepEqual(await descriptions(native), [
        "Shown to teammates.", "The organization can see this name.",
        "Use the name shown on your badge.", "The name is incomplete.",
      ]);
      await page.evaluate(() => {
        window.wrappers.native.setError("Update the name.");
        window.wrappers.native.setError("Update the name.");
        window.material.setSupportingText("Updated Material supporting text.");
      });
      const nativeRefs = (await native.getAttribute("aria-describedby")).split(/\s+/);
      assert.equal(nativeRefs.filter(id => id === nativeErrorId).length, 1);
      assert.deepEqual(await descriptions(material), [
        "Updated Material supporting text.", "Enter your home city.", "Enter a city.",
      ]);
      await page.evaluate(() => {
        window.wrappers.native.setDescription();
        window.wrappers.native.setError();
        window.wrappers.material.setError();
        window.wrappers.external.setError();
      });
      assert.equal(await native.getAttribute("aria-invalid"), "grammar");
      assert.equal(await native.getAttribute("aria-describedby"), "legacy-hint  privacy-hint");
      assert.equal(await material.getAttribute("aria-invalid"), null);
      assert.equal(await external.getAttribute("aria-invalid"), null);
      assert.equal(await external.getAttribute("aria-describedby"), null);
      assert.deepEqual(await descriptions(material), ["Updated Material supporting text.", "Enter your home city."]);

      const save = page.getByRole("button", { name: "Save profile" });
      await native.fill("");
      await save.click();
      assert.equal(await native.evaluate(input => input.validity.valueMissing), true);
      assert.deepEqual(await page.evaluate(() => window.submissions), []);
      await native.fill("Grace");
      await material.fill("Paris");
      await external.selectOption("mail");
      await page.evaluate(() => window.wrappers.native.setError("Check the profile name."));
      await save.click();
      assert.deepEqual(await page.evaluate(() => window.submissions), [
        { displayName: "Grace", city: "Paris", delivery: "mail" },
      ]);
      await page.getByRole("button", { name: "Reset profile" }).click();
      assert.equal(await native.inputValue(), "Ada");
      assert.equal(await material.inputValue(), "Berlin");
      assert.equal(await external.inputValue(), "email");

      await page.evaluate(() => {
        const { native, material, external } = window.inputs;
        native.setAttribute("aria-describedby", `${native.getAttribute("aria-describedby")} caller-added`);
        window.wrappers.material.setError("A final wrapper error.");
        material.setAttribute("aria-invalid", "spelling");
        external.id = "caller-delivery";
        for (const wrapper of Object.values(window.wrappers)) {
          wrapper.destroy();
          wrapper.setError("Ignored after destroy.");
        }
      });
      assert.equal(await page.locator(".mtrl-field-wrapper").count(), 0);
      assert.deepEqual(await page.evaluate(() => Object.values(window.inputs).map(input => input.form.id)),
        ["profile", "profile", "profile"]);
      assert.ok(await page.evaluate(() => document.querySelector("#native-slot").firstElementChild === window.inputs.native));
      assert.ok(await page.evaluate(() => document.querySelector("#material-slot").firstElementChild === window.material.element));
      assert.deepEqual(await page.evaluate(() => ({
        nativeId: window.inputs.native.id,
        nativeDescription: window.inputs.native.getAttribute("aria-describedby"),
        nativeInvalid: window.inputs.native.getAttribute("aria-invalid"),
        materialId: window.inputs.material.getAttribute("id"),
        materialInvalid: window.inputs.material.getAttribute("aria-invalid"),
        externalId: window.inputs.external.id,
      })), {
        nativeId: "display-name",
        nativeDescription: "legacy-hint privacy-hint caller-added",
        nativeInvalid: "grammar",
        materialId: null,
        materialInvalid: "spelling",
        externalId: "caller-delivery",
      });
      assert.deepEqual(await descriptions(page.locator("#material-slot input")), ["Updated Material supporting text."]);
      for (const id of wrapperIds.filter(id => id.startsWith("mtrl-field-"))) {
        assert.equal(await page.evaluate(id => document.getElementById(id), id), null);
      }
      assert.deepEqual(errors, []);
      console.log(`${name}: field labels, native form ownership, dynamic descriptions and errors, and owned ID/ARIA cleanup passed.`);
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
