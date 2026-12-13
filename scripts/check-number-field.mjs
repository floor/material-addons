import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { createServer } from "vite";

const path = "/test/browser/number-field.html";
const server = await createServer({
  configFile: false,
  optimizeDeps: {
    include: ["material/components/text-field", "material/components/icon-button"],
    entries: ["test/browser/number-field.html"],
  },
  server: { host: "127.0.0.1", port: 0, hmr: false },
});

try {
  await server.listen();
  const { port } = server.httpServer.address();
  for (const engine of [chromium, firefox, webkit]) {
    const browser = await engine.launch();
    try {
      const page = await browser.newPage({ locale: "en-US" });
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.goto(`http://127.0.0.1:${port}${path}`);
      await page.waitForFunction(() => Boolean(window.numberField));
      const field = page.getByRole("spinbutton", { name: "Allocation" });
      const plus = page.getByRole("button", { name: "Increase Allocation" });
      const minus = page.getByRole("button", { name: "Decrease Allocation" });
      const save = page.getByRole("button", { name: "Save" });
      const expectValue = async (number, raw) => {
        assert.equal(await page.evaluate(() => window.numberField.getValue()), number);
        assert.equal(await field.inputValue(), raw);
      };
      const expectInvalid = name => field.evaluate((input, key) => input.validity[key], name);
      const submitted = () => page.evaluate(() => window.submissions);

      await expectValue(null, "");
      assert.equal(await expectInvalid("valueMissing"), true);
      await save.click();
      assert.deepEqual(await submitted(), []);
      await field.focus();
      await field.pressSequentially("-");
      await expectValue(null, "");
      assert.equal(await expectInvalid("badInput"), true);
      await field.pressSequentially("0.");
      await field.pressSequentially("2");
      await expectValue(-0.2, "-0.2");

      await field.fill("12");
      await field.press("Home");
      await field.pressSequentially("34");
      await expectValue(3412, "3412");
      assert.equal(await expectInvalid("rangeOverflow"), true);
      await save.click();
      assert.deepEqual(await submitted(), []);

      await field.fill("0.15");
      assert.equal(await expectInvalid("stepMismatch"), true);
      await field.press("ArrowUp");
      await expectValue(0.2, "0.2");
      await plus.focus();
      await page.keyboard.press("Space");
      await expectValue(0.3, "0.3");
      assert.equal(await plus.getAttribute("aria-disabled"), "true");
      assert.equal(await plus.evaluate(button => button === document.activeElement), true, "focus stays on a button at the bound");
      await plus.dispatchEvent("click");
      await field.press("ArrowUp");
      await expectValue(0.3, "0.3");
      assert.equal(await page.evaluate(() => window.values.at(-1)), 0.3);
      assert.deepEqual(await submitted(), [], "step controls never submit a form");
      await save.click();
      assert.deepEqual(await submitted(), [{ allocation: "0.3" }]);

      await field.fill("-0.2");
      await minus.click();
      await expectValue(-0.3, "-0.3");
      await field.press("ArrowDown");
      await expectValue(-0.3, "-0.3");
      assert.equal(await minus.getAttribute("aria-disabled"), "true");
      await page.getByRole("button", { name: "Reset" }).click();
      await expectValue(null, "");
      await page.waitForFunction(() => document.querySelector('[aria-label="Decrease Allocation"]').getAttribute("aria-disabled") === "false");
      await field.press("ArrowDown");
      await expectValue(-0.1, "-0.1");

      await page.evaluate(() => window.numberField.setReadOnly(true));
      assert.equal(await field.evaluate(input => input.readOnly), true);
      assert.ok(await plus.isDisabled() && await minus.isDisabled());
      await field.press("ArrowUp");
      await plus.dispatchEvent("click");
      await expectValue(-0.1, "-0.1");
      await save.click();
      assert.deepEqual((await submitted()).at(-1), { allocation: "-0.1" });

      await page.evaluate(() => {
        window.numberField.setReadOnly(false);
        window.numberField.disable();
      });
      assert.ok(await field.isDisabled() && await plus.isDisabled() && await minus.isDisabled());
      await minus.dispatchEvent("click");
      await expectValue(-0.1, "-0.1");
      await save.click();
      assert.deepEqual((await submitted()).at(-1), {});
      await page.evaluate(() => window.numberField.enable());
      await field.press("ArrowUp");
      await expectValue(0, "0");

      const count = page.getByRole("spinbutton", { name: "Count" });
      await count.press("ArrowUp");
      assert.equal(await count.inputValue(), "3");
      await page.evaluate(() => window.numberField.destroy());
      assert.equal(await field.count(), 0);
      assert.deepEqual(errors, []);
      console.log(`${engine.name()}: numeric drafts and caret, labeled spinbutton, exact decimal bounds, form submission and reset, and disabled/read-only guards passed.`);
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
