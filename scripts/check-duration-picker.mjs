import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { createServer } from "vite";

const fixture = "test/browser/duration-picker.html";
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
      const page = await browser.newPage({ viewport: { width: 320, height: 640 } });
      await checkDuration(page, url);
      console.log(`Duration picker passed in ${name}`);
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}

async function checkDuration(page, url) {
  page.setDefaultTimeout(7500);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(url);
  await page.waitForFunction(() => window.fixture);

  const main = page.getByRole("group", { name: "Duration", exact: true });
  const alternate = page.getByRole("group", { name: "Alternate duration", exact: true });
  const hours = main.getByRole("spinbutton", { name: "Hours" });
  const minutes = main.getByRole("spinbutton", { name: "Minutes" });
  const seconds = main.getByRole("spinbutton", { name: "Seconds" });
  const submit = page.getByRole("button", { name: "Save schedule" });
  const reset = page.getByRole("button", { name: "Reset schedule" });
  const data = () => page.evaluate(() => [...new FormData(document.querySelector("#schedule"))]);
  const valid = () => page.locator("#schedule").evaluate(form => form.checkValidity());
  const changes = () => page.evaluate(() => window.fixture.changes);
  const getValue = () => page.evaluate(() => window.fixture.main.getValue());
  const setValue = value => page.evaluate(value => window.fixture.main.setValue(value), value);
  const setDisabled = disabled => page.evaluate(disabled => window.fixture.main.setDisabled(disabled), disabled);
  const setParentDisabled = disabled => page.locator("#outer").evaluate((el, disabled) => { el.disabled = disabled; }, disabled);
  const focused = field => field.evaluate(input => input === document.activeElement);

  const initial = [["elapsed", "3661"]];
  assert.deepEqual(await data(), initial);
  assert.equal(await getValue(), 3661);
  assert.equal(await valid(), true);
  assert.equal(await alternate.getByRole("spinbutton", { name: "Hours" }).inputValue(), "");
  assert.equal(await hours.getAttribute("name"), null);
  assert.equal(await minutes.getAttribute("name"), null);
  assert.equal(await seconds.getAttribute("name"), null);
  await main.locator("label").filter({ hasText: "Hours" }).click();
  assert.ok(await focused(hours));
  await page.keyboard.press("Tab");
  assert.ok(await focused(minutes));
  await page.keyboard.press("Tab");
  assert.ok(await focused(seconds));
  await page.keyboard.press("Shift+Tab");
  assert.ok(await focused(minutes));

  await minutes.press("ArrowUp");
  assert.equal(await minutes.inputValue(), "2");
  assert.deepEqual(await data(), [["elapsed", "3721"]]);
  await minutes.press("ArrowDown");
  assert.deepEqual(await changes(), [3721, 3661]);

  await seconds.fill("");
  assert.equal(await getValue(), null);
  assert.deepEqual(await data(), []);
  assert.equal(await valid(), false);
  assert.match(await seconds.evaluate(input => input.validationMessage), /all three parts/);
  await submit.click();
  assert.ok(await focused(seconds));
  assert.deepEqual(await page.evaluate(() => window.fixture.submissions), []);

  await seconds.fill("0.5");
  assert.equal(await seconds.inputValue(), "0.5");
  assert.equal(await valid(), false);
  assert.deepEqual(await data(), []);
  await seconds.fill("-1");
  assert.equal(await seconds.evaluate(input => input.validity.rangeUnderflow), true);
  assert.deepEqual(await data(), []);
  await seconds.fill("60");
  assert.equal(await seconds.evaluate(input => input.validity.rangeOverflow), true);
  assert.deepEqual(await data(), []);
  await seconds.fill("0");
  assert.deepEqual(await data(), [["elapsed", "3660"]]);

  await hours.fill("2");
  assert.equal(await getValue(), null, "total exceeds the bound even though the parts fit");
  assert.match(await hours.evaluate(input => input.validationMessage), /7200 seconds/);
  assert.deepEqual(await data(), []);
  await minutes.fill("0");
  assert.deepEqual(await data(), [["elapsed", "7200"]]);
  await hours.fill("0");
  assert.equal(await getValue(), 0);
  assert.deepEqual(await data(), [["elapsed", "0"]]);
  await submit.click();
  assert.deepEqual(await page.evaluate(() => window.fixture.submissions), [[["elapsed", "0"]]]);
  const edited = await changes();

  await setValue(null);
  assert.equal(await getValue(), null);
  assert.equal(await valid(), false);
  assert.deepEqual(await data(), []);
  await setDisabled(true);
  assert.equal(await valid(), true);
  assert.equal(await hours.isDisabled(), true);
  await setValue(3599);
  assert.equal(await minutes.inputValue(), "59");
  assert.equal(await seconds.inputValue(), "59");
  assert.deepEqual(await data(), []);
  await setDisabled(false);
  assert.deepEqual(await data(), [["elapsed", "3599"]]);
  assert.deepEqual(await changes(), edited, "programmatic operations are silent");

  const rejected = await page.evaluate(() => [-1, 7201, 1.5, Infinity, NaN].map(value => {
    try {
      window.fixture.main.setValue(value);
      return false;
    } catch (error) {
      return error instanceof RangeError;
    }
  }));
  assert.ok(rejected.every(Boolean));
  assert.deepEqual(await data(), [["elapsed", "3599"]], "an invalid programmatic write preserves the value");
  const largest = await page.evaluate(() => {
    const { unnamed, createDurationPicker } = window.fixture;
    unnamed.setValue(Number.MAX_SAFE_INTEGER);
    let invalidMaxRejected = false;
    try {
      createDurationPicker({ label: "Invalid maximum", max: -1 });
    } catch (error) {
      invalidMaxRejected = error instanceof RangeError;
    }
    return { value: unnamed.getValue(), invalidMaxRejected };
  });
  assert.deepEqual(largest, { value: Number.MAX_SAFE_INTEGER, invalidMaxRejected: true });
  assert.deepEqual(await data(), [["elapsed", "3599"]]);

  const alternateHours = alternate.getByRole("spinbutton", { name: "Hours" });
  await alternateHours.fill("0");
  assert.equal(await valid(), false, "an optional partial duration is invalid");
  await alternate.getByRole("spinbutton", { name: "Minutes" }).fill("0");
  await alternate.getByRole("spinbutton", { name: "Seconds" }).fill("1");
  await setParentDisabled(true);
  assert.equal(await hours.isDisabled(), true);
  assert.equal(await alternateHours.isDisabled(), false, "the first legend retains native enablement");
  assert.deepEqual(await data(), [["alternate", "1"]]);
  assert.equal(await getValue(), 3599);
  await setParentDisabled(false);
  assert.deepEqual(await data(), [["alternate", "1"], ["elapsed", "3599"]]);

  await page.locator("#schedule").evaluate(form => {
    form.addEventListener("reset", event => event.preventDefault(), { once: true });
  });
  await reset.click();
  await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 0)));
  assert.deepEqual(await data(), [["alternate", "1"], ["elapsed", "3599"]]);
  await reset.click();
  await page.waitForFunction(() => new FormData(document.querySelector("#schedule")).get("elapsed") === "3661");
  assert.deepEqual(await data(), initial);
  assert.equal(await alternateHours.inputValue(), "");
  assert.deepEqual(await changes(), edited, "button reset does not emit a change");

  await setValue(null);
  await setDisabled(true);
  await page.locator("#schedule").evaluate(form => form.reset());
  await page.waitForFunction(() => window.fixture.main.getValue() === 3661);
  await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 0)));
  assert.equal(await hours.isDisabled(), true);
  assert.deepEqual(await data(), []);
  await setDisabled(false);
  assert.deepEqual(await data(), initial);
  assert.deepEqual(await changes(), edited, "scripted reset does not emit a change");

  const fit = await main.evaluate(element => ({
    layout: getComputedStyle(element.querySelector(".mtrl-duration-picker__row")).display,
    right: element.getBoundingClientRect().right,
    viewport: document.documentElement.clientWidth,
  }));
  assert.equal(fit.layout, "flex");
  assert.ok(fit.right <= fit.viewport);
  await page.evaluate(() => {
    window.fixture.main.destroy();
    window.fixture.main.destroy();
    window.fixture.alternate.destroy();
    window.fixture.unnamed.destroy();
  });
  assert.equal(await page.locator(".mtrl-duration-picker").count(), 0);
  assert.deepEqual(await data(), []);
  assert.deepEqual(errors, []);
}
