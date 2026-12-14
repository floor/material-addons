import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { createServer } from "vite";

const fixture = "test/browser/otp-field.html";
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
      const page = await browser.newPage({ viewport: { width: 360, height: 640 } });
      page.setDefaultTimeout(7_500);
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.goto(`http://127.0.0.1:${port}/${fixture}`);
      const code = page.getByRole("textbox", { name: "Verification code" });
      const backup = page.getByRole("textbox", { name: "Backup code" });
      const submit = page.getByRole("button", { name: "Verify" });
      const source = page.getByRole("textbox", { name: "Clipboard source" });
      const submitted = () => page.evaluate(() => window.submissions);
      const fieldValue = () => page.evaluate(() => window.otp.getValue());
      const setValue = value => page.evaluate(value => window.otp.setValue(value), value);
      const selection = () => code.evaluate(input => [input.selectionStart, input.selectionEnd]);
      const validity = flag => code.evaluate((input, flag) => input.validity[flag], flag);
      const copy = async (text) => {
        await source.fill(text);
        await source.selectText();
        await source.press("Control+c");
        await code.focus();
      };
      const paste = async (text) => {
        await code.press("Control+v");
        await page.waitForFunction(text => window.pastes.at(-1)?.text === text, text);
        assert.deepEqual(await page.evaluate(() => window.pastes.at(-1)), { trusted: true, text });
      };

      assert.equal(await code.getAttribute("type"), "text");
      assert.equal(await code.getAttribute("autocomplete"), "one-time-code");
      assert.equal(await code.getAttribute("inputmode"), "numeric");
      assert.equal(await code.getAttribute("pattern"), "[0-9]{6}");
      assert.equal(await backup.getAttribute("pattern"), "[0-9]{4}");
      assert.ok(await backup.evaluate(input => input.checkValidity()), "the optional empty field is valid");
      assert.equal(await page.locator("#mount .mtrl-otp-field__slots[aria-hidden=true] > span").count(), 6);
      assert.equal(await page.locator("#mount input").count(), 1);
      const hintId = await code.getAttribute("aria-describedby");
      assert.equal(await page.locator("#mount .mtrl-otp-field__hint").textContent(), "Enter 6 digits.");
      assert.notEqual(hintId, await backup.getAttribute("aria-describedby"));
      await page.locator("#before").focus();
      await page.keyboard.press("Tab");
      assert.ok(await code.evaluate(input => input === document.activeElement));
      await page.keyboard.press("Tab");
      assert.ok(await submit.evaluate(button => button === document.activeElement));
      await page.locator("#mount .mtrl-otp-field__title").click();
      assert.ok(await code.evaluate(input => input === document.activeElement));

      assert.equal(await fieldValue(), "00", "the initial partial draft preserves leading zeros");
      assert.equal(await validity("patternMismatch"), true);
      await submit.click();
      assert.deepEqual(await submitted(), []);
      await code.fill("");
      assert.equal(await validity("valueMissing"), true);
      await submit.click();
      assert.deepEqual(await submitted(), []);
      const editCount = await page.evaluate(() => window.edits.length);
      await setValue("012345");
      assert.equal(await page.evaluate(() => window.edits.length), editCount, "programmatic updates are silent");
      await code.focus();
      await code.press("Home");
      await code.press("ArrowRight");
      await code.press("ArrowRight");
      await code.press("Shift+ArrowRight");
      await code.press("Shift+ArrowRight");
      assert.deepEqual(await selection(), [2, 4]);
      await code.press("Backspace");
      assert.equal(await fieldValue(), "0145");
      assert.deepEqual(await selection(), [2, 2]);
      await copy("23");
      await code.evaluate(input => input.setSelectionRange(2, 2));
      await paste("23");
      assert.equal(await fieldValue(), "012345");
      assert.deepEqual(await selection(), [4, 4]);
      assert.equal(await validity("valid"), true);

      await copy("000731");
      await code.press("Control+a");
      await paste("000731");
      assert.equal(await fieldValue(), "000731");
      await code.press("End");
      assert.equal(await code.evaluate(input => input.scrollLeft), 0, "a complete code and caret fit in the narrow field");
      assert.deepEqual(await submitted(), [], "completing a code does not submit the form");
      await submit.click();
      assert.deepEqual(await submitted(), [{ code: "000731" }]);

      await copy("59");
      await code.press("Home");
      await code.press("ArrowRight");
      await code.press("ArrowRight");
      await code.press("Shift+ArrowRight");
      await code.press("Shift+ArrowRight");
      assert.deepEqual(await selection(), [2, 4]);
      await paste("59");
      assert.equal(await fieldValue(), "005931");
      assert.deepEqual(await selection(), [4, 4]);
      await code.press("Control+a");
      await code.pressSequentially("00x123");
      assert.equal(await fieldValue(), "00x123", "invalid characters stay visible for correction");
      assert.equal(await validity("patternMismatch"), true);
      await submit.click();
      assert.equal((await submitted()).length, 1);
      await copy("0123456");
      await code.press("Control+a");
      await paste("0123456");
      assert.equal(await fieldValue(), "0123456", "an overlong paste is not silently shortened");
      assert.equal(await validity("patternMismatch"), true);

      await page.getByRole("button", { name: "Reset code" }).click();
      assert.equal(await fieldValue(), "00");
      assert.equal(await validity("patternMismatch"), true);
      await setValue("000731");
      await code.evaluate(input => { input.readOnly = true; });
      await code.press("Control+a");
      await code.press("Backspace");
      assert.equal(await fieldValue(), "000731");
      await submit.click();
      assert.deepEqual((await submitted()).at(-1), { code: "000731" });
      await code.evaluate(input => {
        input.readOnly = false;
        input.disabled = true;
      });
      assert.ok(await code.isDisabled());
      await page.locator("#before").focus();
      await page.keyboard.press("Tab");
      assert.ok(await submit.evaluate(button => button === document.activeElement));
      await submit.click();
      assert.deepEqual((await submitted()).at(-1), {});
      assert.ok(await page.evaluate(() => window.edits.some(edit => edit.type === "input" && edit.trusted)));
      assert.ok(await page.evaluate(() => window.edits.some(edit => edit.type === "change" && edit.trusted)));

      await page.evaluate(() => {
        window.otp.destroy();
        window.backup.destroy();
      });
      assert.equal(await page.locator(".mtrl-otp-field").count(), 0);
      assert.equal(await page.evaluate(id => document.getElementById(id), hintId), null);
      assert.equal(await page.locator("#verification input").count(), 0);
      assert.deepEqual(errors, []);
      console.log(`${name}: OTP native selection, trusted paste, leading zeros, validation, form behavior and teardown passed.`);
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
