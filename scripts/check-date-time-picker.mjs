import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { createServer } from "vite";

const fixture = "test/browser/date-time-picker.html";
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
      await checkInteraction(browser, url);
      await checkLocalDates(browser, url);
      console.log(`Date-time picker passed in ${name}`);
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}

async function checkInteraction(browser, url) {
  const page = await browser.newPage({ viewport: { width: 360, height: 640 } });
  page.setDefaultTimeout(7500);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  try {
    await page.goto(url);
    await page.waitForFunction(() => window.fixture);
    const field = page.getByRole("group", { name: "Appointment", exact: true });
    const date = field.getByRole("textbox", { name: "Date (YYYY-MM-DD)" });
    const chooseDate = field.getByRole("button", { name: "Choose date" });
    const time = field.getByRole("button", { name: /Choose time|Time:/ });
    const clearTime = field.getByRole("button", { name: "Clear time" });
    const alternate = page.getByRole("group", { name: "Alternate", exact: true });
    const alternateDate = alternate.getByRole("textbox");
    const calendar = page.getByRole("dialog", { name: "Choose date" });
    const clock = page.getByRole("dialog", { name: "Choose time" });
    const data = () => page.evaluate(() => [...new FormData(document.querySelector("#booking"))]);
    const changes = () => page.evaluate(() => window.fixture.changes);
    const valid = () => page.locator("#booking").evaluate(form => form.checkValidity());
    const setValue = value => page.evaluate(value => window.fixture.main.setValue(value), value);
    const initialData = [["appointment", "2026-03-08T02:30"]];
    const waitForClosed = async dialog => dialog.waitFor({ state: "hidden" });
    const fit = await field.evaluate(el => ({
      styled: getComputedStyle(el).display,
      width: el.getBoundingClientRect().right,
    }));
    assert.equal(fit.styled, "grid");
    assert.ok(fit.width <= 360);
    assert.deepEqual(await data(), initialData);
    assert.equal(await time.textContent(), "Time: 2:30 AM");
    assert.equal(await alternateDate.evaluate(input => input.checkValidity()), true);
    assert.equal(await alternateDate.getAttribute("name"), null);
    await date.focus();
    await page.keyboard.press("Tab");
    assert.ok(await chooseDate.evaluate(button => button === document.activeElement));
    await chooseDate.press("Enter");
    await calendar.waitFor();
    assert.equal(await chooseDate.getAttribute("aria-expanded"), "true");
    const nextDay = calendar.locator('[data-date="2026-03-09"]');
    await nextDay.click();
    assert.deepEqual(await data(), initialData, "calendar selection is a draft until confirmation");
    await calendar.getByRole("button", { name: "Cancel" }).click();
    await waitForClosed(calendar);
    assert.ok(await chooseDate.evaluate(button => button === document.activeElement));
    assert.deepEqual(await data(), initialData);
    await chooseDate.click();
    await calendar.locator('[data-date="2026-03-09"]').click();
    await calendar.getByRole("button", { name: "OK", exact: true }).click();
    await waitForClosed(calendar);
    assert.deepEqual(await data(), [["appointment", "2026-03-09T02:30"]]);
    assert.deepEqual(await changes(), ["2026-03-09T02:30"]);

    await chooseDate.click();
    await calendar.waitFor();
    await page.keyboard.press("Escape");
    await waitForClosed(calendar);
    assert.ok(await chooseDate.evaluate(button => button === document.activeElement));

    await time.press("Space");
    await clock.waitFor();
    assert.equal(await time.getAttribute("aria-expanded"), "true");
    const hours = clock.getByRole("spinbutton", { name: "Hour", exact: true });
    const minutes = clock.getByRole("spinbutton", { name: "Minute", exact: true });
    assert.ok(await hours.evaluate(input => input.form === null));
    assert.ok(await minutes.evaluate(input => input.form === null));
    assert.equal(await clock.getByRole("spinbutton").count(), 2);
    await minutes.fill("47");
    await clock.getByRole("button", { name: "Cancel" }).click();
    await waitForClosed(clock);
    assert.ok(await time.evaluate(button => button === document.activeElement));
    assert.deepEqual(await data(), [["appointment", "2026-03-09T02:30"]]);
    await time.click();
    await minutes.fill("47");
    await clock.getByRole("button", { name: "OK", exact: true }).click();
    await waitForClosed(clock);
    assert.deepEqual(await data(), [["appointment", "2026-03-09T02:47"]]);

    await clearTime.click();
    assert.equal(await time.textContent(), "Choose time");
    assert.ok(await time.evaluate(button => button === document.activeElement));
    assert.deepEqual(await data(), []);
    assert.equal(await valid(), false);
    await time.click();
    await clock.getByRole("button", { name: "OK", exact: true }).click();
    await waitForClosed(clock);
    assert.deepEqual(await data(), [["appointment", "2026-03-09T00:00"]]);
    const confirmedEdits = await changes();
    await time.click();
    await clock.getByRole("button", { name: "OK", exact: true }).click();
    await waitForClosed(clock);
    assert.deepEqual(await changes(), confirmedEdits, "confirming the current time emits no user change");

    await date.fill("2026-02-29");
    assert.deepEqual(await data(), [], "an invalid edit omits a previous complete value immediately");
    assert.equal(await valid(), false);
    assert.match(await date.evaluate(input => input.validationMessage), /valid date/);
    await page.getByRole("button", { name: "Submit booking" }).click();
    assert.deepEqual(await page.evaluate(() => window.fixture.submissions), []);
    assert.ok(await date.evaluate(input => input === document.activeElement));
    assert.equal(await date.inputValue(), "2026-02-29");
    await date.fill("2028-02-29");
    await page.getByRole("button", { name: "Submit booking" }).click();
    assert.deepEqual(await page.evaluate(() => window.fixture.submissions), [[["appointment", "2028-02-29T00:00"]]]);
    const edits = await changes();

    await setValue(null);
    assert.equal(await valid(), false, "required and empty");
    assert.deepEqual(await data(), []);
    await page.evaluate(() => window.fixture.main.setDisabled(true));
    assert.equal(await valid(), true, "disabled fields are excluded from validation");
    assert.equal(await chooseDate.isDisabled(), true);
    await page.evaluate(() => window.fixture.main.setDisabled(false));

    await setValue("2026-11-01T01:30");
    const rejected = await page.evaluate(() => {
      try {
        window.fixture.main.setValue("2026-02-29T00:00");
      } catch (error) {
        return error instanceof RangeError;
      }
    });
    assert.equal(rejected, true);
    assert.deepEqual(await data(), [["appointment", "2026-11-01T01:30"]]);
    assert.deepEqual(await changes(), edits, "setters and rejected writes are silent");

    await alternateDate.fill("2000-02-29");
    assert.equal(await valid(), false, "optional partial input is invalid");
    await alternate.getByRole("button", { name: "Choose time" }).click();
    await clock.getByRole("button", { name: "OK", exact: true }).click();
    await waitForClosed(clock);
    await time.click();
    await minutes.fill("13");
    await page.locator("#outer").evaluate(fieldset => { fieldset.disabled = true; });
    await waitForClosed(clock);
    assert.equal(await date.isDisabled(), true);
    assert.equal(await alternateDate.isDisabled(), false, "the native first legend exception is preserved");
    assert.deepEqual(await data(), [["alternate", "2000-02-29T00:00"]]);
    await page.locator("#outer").evaluate(fieldset => { fieldset.disabled = false; });
    assert.deepEqual(await data(), [
      ["alternate", "2000-02-29T00:00"],
      ["appointment", "2026-11-01T01:30"],
    ]);

    await chooseDate.click();
    await page.evaluate(() => document.querySelector("#booking").reset());
    await waitForClosed(calendar);
    await page.waitForFunction(() => window.fixture.main.getValue() === "2026-03-08T02:30");
    assert.deepEqual(await data(), initialData);
    assert.deepEqual(await changes(), edits);
    await date.fill("bad input");
    await page.locator("#booking").evaluate(form => {
      form.addEventListener("reset", event => event.preventDefault(), { once: true });
    });
    await page.getByRole("button", { name: "Reset booking" }).click();
    await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 0)));
    assert.equal(await date.inputValue(), "bad input");
    assert.deepEqual(await data(), []);
    await page.getByRole("button", { name: "Reset booking" }).click();
    await page.waitForFunction(() => window.fixture.main.getValue() === "2026-03-08T02:30");
    assert.deepEqual(await data(), initialData);
    assert.deepEqual(await changes(), [...edits, null]);

    await page.evaluate(() => {
      const field = window.fixture.main;
      field.setDisabled(true);
      field.setValue(null);
      document.querySelector("#booking").reset();
    });
    await page.waitForFunction(() => window.fixture.main.getValue() === "2026-03-08T02:30");
    assert.equal(await date.isDisabled(), true);
    assert.deepEqual(await data(), []);
    await page.evaluate(() => window.fixture.main.setDisabled(false));
    await time.click();
    await clock.waitFor();
    await page.evaluate(() => {
      window.fixture.main.destroy();
      window.fixture.main.destroy();
      window.fixture.alternate.destroy();
      window.fixture.unnamed.destroy();
    });
    assert.equal(await page.locator("dialog").count(), 0);
    assert.equal(await page.locator(".mtrl-date-time-picker").count(), 0);
    assert.deepEqual(await data(), []);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

async function checkLocalDates(browser, url) {
  for (const timezoneId of ["UTC", "America/New_York", "Pacific/Apia"]) {
    const page = await browser.newPage({ timezoneId });
    try {
      await page.goto(url);
      await page.waitForFunction(() => window.fixture);
      const values = await page.evaluate(() => {
        const { main } = window.fixture;
        const form = document.querySelector("#booking");
        const date = main.element.querySelector('input[type="text"]');
        main.setValue("2000-01-01T02:30");
        return ["0001-01-01", "0096-02-29", "2011-12-30", "2026-03-08", "2026-11-01", "9999-12-31"].map(part => {
          date.value = part;
          date.dispatchEvent(new Event("input", { bubbles: true }));
          return [main.getValue(), new FormData(form).get("appointment")];
        });
      });
      const expected = ["0001-01-01", "0096-02-29", "2011-12-30", "2026-03-08", "2026-11-01", "9999-12-31"]
        .map(date => [`${date}T02:30`, `${date}T02:30`]);
      assert.deepEqual(values, expected, timezoneId);
      if (timezoneId !== "America/New_York") {
        const unseeded = timezoneId === "UTC" ? "0096-02-29T12:30" : "2011-12-30T12:30";
        await page.evaluate(value => window.fixture.main.setValue(value), unseeded);
        await page.getByRole("group", { name: "Appointment", exact: true })
          .getByRole("button", { name: "Choose date" }).click();
        const calendar = page.getByRole("dialog", { name: "Choose date" });
        const todayPrefix = await page.evaluate(() => {
          const now = new Date();
          return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-`;
        });
        assert.ok(await calendar.locator(`[data-date^="${todayPrefix}"]`).count(), "calendar opens on the current month");
        await calendar.getByRole("button", { name: "Cancel" }).click();
        assert.equal(await page.evaluate(() => window.fixture.main.getValue()), unseeded);
      }
    } finally {
      await page.close();
    }
  }
}
