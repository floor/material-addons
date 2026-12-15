import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { createServer } from "vite";

const fixture = "test/browser/date-time-range.html";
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
      const page = await browser.newPage({ timezoneId: "America/New_York", viewport: { width: 360, height: 640 } });
      await checkRange(page, url);
      await page.close();
      const apia = await browser.newPage({ timezoneId: "Pacific/Apia" });
      await checkSkippedDate(apia, url);
      console.log(`Date-time range passed in ${name}`);
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}

async function checkRange(page, url) {
  page.setDefaultTimeout(7500);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(url);
  await page.waitForFunction(() => window.fixture);
  const field = page.getByRole("group", { name: "Workshop window" });
  const optional = page.getByRole("group", { name: "Backup window" });
  const start = field.getByRole("textbox", { name: "Start date (YYYY-MM-DD)" });
  const end = field.getByRole("textbox", { name: "End date (YYYY-MM-DD)" });
  const chooseDates = field.getByRole("button", { name: "Choose date range" });
  const startTime = field.getByRole("button", { name: /Choose start time|Start time:/ });
  const endTime = field.getByRole("button", { name: /Choose end time|End time:/ });
  const calendar = page.getByRole("dialog", { name: "Choose date range" });
  const time = page.getByRole("dialog", { name: /Choose (start|end) time/ });
  const form = page.locator("#schedule");
  const submit = page.getByRole("button", { name: "Submit", exact: true });
  const reset = page.getByRole("button", { name: "Reset", exact: true });
  const initial = "2026-03-08T02:30/2026-03-08T04:00";
  const data = () => form.evaluate(element => [...new FormData(element)]);
  const valid = () => form.evaluate(element => element.checkValidity());
  const getChanges = () => page.evaluate(() => window.fixture.changes);
  const setValue = value => page.evaluate(value => window.fixture.range.setValue(value), value);
  const focused = field => field.evaluate(element => element === document.activeElement);
  const selectDays = async (first, last) => {
    await calendar.locator(`[data-date="${first}"]`).click();
    await calendar.locator(`[data-date="${last}"]`).click();
  };
  const timeInput = name => time.getByRole("spinbutton", { name, exact: true });

  assert.deepEqual(await data(), [["workshopWindow", initial]]);
  assert.equal(await valid(), true);
  assert.equal(await start.getAttribute("name"), null);
  const optionalStart = optional.getByRole("textbox", { name: "Start date (YYYY-MM-DD)" });
  await optionalStart.fill("2026-03-08");
  assert.equal(await valid(), false, "an optional partial range still blocks submission");
  await page.evaluate(value => window.fixture.optional.setValue(value), initial);
  assert.equal(await valid(), true);
  assert.deepEqual(await data(), [["workshopWindow", initial]], "the unnamed range is omitted");
  await page.evaluate(() => window.fixture.optional.setValue(null));
  const fit = await field.evaluate(element => element.getBoundingClientRect().right <= document.documentElement.clientWidth);
  assert.ok(fit);

  await chooseDates.press("Enter");
  await calendar.waitFor();
  await selectDays("2026-03-09", "2026-03-10");
  assert.deepEqual(await data(), [["workshopWindow", initial]], "calendar selections remain a draft");
  await calendar.getByRole("button", { name: "Cancel" }).click();
  await calendar.waitFor({ state: "hidden" });
  assert.equal(await start.inputValue(), "2026-03-08");
  assert.ok(await focused(chooseDates));
  await chooseDates.click();
  await selectDays("2026-03-09", "2026-03-10");
  await calendar.getByRole("button", { name: "OK", exact: true }).click();
  await calendar.waitFor({ state: "hidden" });
  assert.deepEqual(await data(), [["workshopWindow", "2026-03-09T02:30/2026-03-10T04:00"]]);

  await startTime.press("Space");
  await time.waitFor();
  assert.equal(await time.getAttribute("open"), "");
  assert.equal(await timeInput("Hour").evaluate(input => input.form), null);
  assert.equal(await time.getByRole("spinbutton").count(), 2);
  await timeInput("Minute").fill("41");
  await page.keyboard.press("Escape");
  await time.waitFor({ state: "hidden" });
  assert.ok(await focused(startTime));
  assert.deepEqual(await data(), [["workshopWindow", "2026-03-09T02:30/2026-03-10T04:00"]]);

  await endTime.click();
  await timeInput("Minute").fill("47");
  await time.getByRole("button", { name: "OK", exact: true }).click();
  await time.waitFor({ state: "hidden" });
  assert.deepEqual(await data(), [["workshopWindow", "2026-03-09T02:30/2026-03-10T04:47"]]);

  await end.fill("2026-03-08");
  assert.equal(await valid(), false);
  assert.match(await end.evaluate(input => input.validationMessage), /at or after/);
  assert.deepEqual(await data(), []);
  await submit.click();
  assert.deepEqual(await page.evaluate(() => window.fixture.submissions), []);
  assert.ok(await focused(end));
  await end.fill("2026-02-29");
  assert.deepEqual(await data(), []);
  assert.match(await end.evaluate(input => input.validationMessage), /valid date/);

  await field.getByRole("button", { name: "Clear start time" }).click();
  assert.equal(await startTime.textContent(), "Choose start time");
  await end.fill("2026-03-10");
  await startTime.click();
  await time.getByRole("button", { name: "OK", exact: true }).click();
  await time.waitFor({ state: "hidden" });
  const completed = "2026-03-09T00:00/2026-03-10T04:47";
  assert.deepEqual(await data(), [["workshopWindow", completed]]);
  await submit.click();
  assert.deepEqual(await page.evaluate(() => window.fixture.submissions), [[["workshopWindow", completed]]]);
  const edits = await getChanges();

  const same = "2026-11-01T01:30/2026-11-01T01:30";
  await setValue(same);
  assert.deepEqual(await data(), [["workshopWindow", same]], "equal repeated wall times are valid");
  const rejected = await page.evaluate(() => [
    "2026-11-01T02:00/2026-11-01T01:59",
    "2026-02-29T01:30/2026-11-01T01:30",
    "2026-11-01T01:30Z/2026-11-01T02:30Z",
  ].every(value => {
    try {
      window.fixture.range.setValue(value);
      return false;
    } catch (error) {
      return error instanceof RangeError;
    }
  }));
  assert.equal(rejected, true);
  assert.deepEqual(await data(), [["workshopWindow", same]]);
  assert.deepEqual(await getChanges(), edits);

  await endTime.click();
  await timeInput("Minute").fill("15");
  await page.locator("#outer").evaluate(fieldset => { fieldset.disabled = true; });
  await time.waitFor({ state: "hidden" });
  assert.equal(await start.isDisabled(), true);
  assert.deepEqual(await data(), []);
  assert.equal(await valid(), true);
  await page.locator("#outer").evaluate(fieldset => { fieldset.disabled = false; });
  assert.deepEqual(await data(), [["workshopWindow", same]]);

  await form.evaluate(element => element.addEventListener("reset", event => event.preventDefault(), { once: true }));
  await reset.click();
  await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 0)));
  assert.deepEqual(await data(), [["workshopWindow", same]]);
  await reset.click();
  await page.waitForFunction(value => window.fixture.range.getValue() === value, initial);
  assert.deepEqual(await data(), [["workshopWindow", initial]]);

  await chooseDates.click();
  await form.evaluate(element => element.reset());
  await calendar.waitFor({ state: "hidden" });
  await setValue(null);
  assert.equal(await valid(), false);
  assert.deepEqual(await data(), []);
  assert.deepEqual(await getChanges(), edits, "setters and resets stay silent");

  await chooseDates.click();
  await calendar.waitFor();
  await page.evaluate(() => {
    window.fixture.range.destroy();
    window.fixture.range.destroy();
    window.fixture.optional.destroy();
  });
  assert.equal(await page.locator("dialog").count(), 0);
  assert.equal(await page.locator(".mtrl-date-time-range").count(), 0);
  assert.deepEqual(errors, []);
}

async function checkSkippedDate(page, url) {
  await page.goto(url);
  await page.waitForFunction(() => window.fixture);
  const values = [
    "0096-02-29T00:00/0096-02-29T00:01",
    "2011-12-30T06:00/2011-12-30T07:00",
    "9999-12-31T23:58/9999-12-31T23:59",
  ];
  const actual = await page.evaluate(values => values.map(value => {
    window.fixture.range.setValue(value);
    return new FormData(document.querySelector("form")).get("workshopWindow");
  }), values);
  assert.deepEqual(actual, values);
}
