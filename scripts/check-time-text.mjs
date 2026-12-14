// The time text's browser conformance run.
//
// Uses Playwright's fake clock (no wall-clock waits) to check the production
// fixture: semantic <time> with valid ISO datetime, Intl locale/timeZone/
// hourCycle formatting, minute-boundary ticks, immediate reformat and timer
// realignment on option changes, hidden-document pause with immediate read
// and realignment on return, silent ticks with no live region, factory
// destroy cleanup, element disconnect/reconnect, and theme/forced colours.
//
//   bun run build --production && node scripts/check-time-text.mjs
//
// Browser runs hold the server's browser lock; run it as
//   bash ~/repos/team-briefs/conformance-browser-lock.sh builder@material-addons-charts \
//     node scripts/check-time-text.mjs
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { chromium } from "playwright";
import { createServer } from "vite";

const DIST = "dist/components/time-text/index.mjs";
if (!existsSync(DIST)) {
  console.error(`check-time-text: ${DIST} is missing; run \`bun run build --production\` first.`);
  process.exit(2);
}

const server = await createServer({
  configFile: false,
  cacheDir: "node_modules/.vite-time-text",
  optimizeDeps: { entries: ["test/browser/time-text.html"] },
  server: { host: "127.0.0.1", port: 0, hmr: false },
});

const rgb = (value) => {
  const text = String(value ?? "").trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text);
  if (hex) {
    const digits = hex[1].length === 3 ? [...hex[1]].map((d) => d + d).join("") : hex[1];
    return [0, 2, 4].map((at) => parseInt(digits.slice(at, at + 2), 16));
  }
  const match = /^rgba?\(([^)]+)\)$/i.exec(text);
  if (!match) return null;
  const parts = match[1].split(/[\s,/]+/).filter(Boolean).slice(0, 3).map(Number);
  return parts.length === 3 && parts.every(Number.isFinite) ? parts : null;
};
const hex = (value) => {
  const parts = rgb(value);
  return parts ? `#${parts.map((p) => p.toString(16).padStart(2, "0")).join("")}` : value;
};

const failures = [];
const check = (condition, message) => {
  try {
    assert.ok(condition, message);
  } catch (error) {
    failures.push(error.message);
  }
};

const BASE = "2026-12-14T10:21:30.000Z";

let browser;
try {
  await server.listen();
  const { port } = server.httpServer.address();
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 800, height: 700 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.install({ time: new Date("2026-12-14T10:20:30.000Z") });
  await page.goto(`http://127.0.0.1:${port}/test/browser/time-text.html`, { waitUntil: "load" });
  const ready = await page.evaluate(() => window.timeTextReady === true);
  check(ready, "the fixture did not become ready");
  await page.clock.pauseAt(new Date(BASE));
  await page.evaluate(() => window.timeTextFixture.reset());

  const currentIso = () => page.evaluate(() => new Date().toISOString());
  const expectedText = (locale, timeZone, hourCycle, iso) => page.evaluate(
    ([loc, zone, cycle, time]) => new Intl.DateTimeFormat(loc ?? undefined, {
      hour: "numeric",
      minute: "2-digit",
      ...(zone ? { timeZone: zone } : {}),
      ...(cycle ? { hourCycle: cycle } : {}),
    }).format(new Date(time)),
    [locale, timeZone, hourCycle, iso],
  );
  const readLight = (id) => page.evaluate((target) => {
    const el = document.getElementById(target);
    const datetime = el?.getAttribute("datetime") ?? "";
    const parsed = new Date(datetime);
    return {
      tag: el?.tagName ?? "",
      cls: el?.className ?? "",
      text: el?.textContent ?? "",
      datetime,
      valid: datetime !== "" && !Number.isNaN(parsed.getTime()) && parsed.toISOString() === datetime,
      role: el?.getAttribute("role"),
      live: el?.getAttribute("aria-live"),
    };
  }, id);
  const readShadow = () => page.evaluate(() => {
    const host = window.timeTextFixture.element();
    const el = host.shadowRoot?.querySelector("time");
    const datetime = el?.getAttribute("datetime") ?? "";
    const parsed = new Date(datetime);
    return {
      hostTag: host.tagName,
      display: getComputedStyle(host).display,
      tag: el?.tagName ?? "",
      cls: el?.className ?? "",
      text: el?.textContent ?? "",
      datetime,
      valid: datetime !== "" && !Number.isNaN(parsed.getTime()) && parsed.toISOString() === datetime,
      role: el?.getAttribute("role") ?? null,
      live: el?.getAttribute("aria-live") ?? null,
      present: Boolean(el),
    };
  });
  const events = () => page.evaluate(() => window.timeTextFixture.events.length);

  // ── Initial semantic rendering and options ──────────────────────
  const now0 = await currentIso();
  check(now0 === BASE, `the paused clock reads ${now0}`);
  const initialDefault = await readLight("default-time");
  const initialTokyo = await readLight("tokyo-time");
  const initialCleanup = await readLight("cleanup-time");
  const initialElement = await readShadow();
  check(initialDefault.tag === "TIME" && initialDefault.cls === "mtrl-time-text" && initialDefault.valid,
    `the default time reads ${JSON.stringify(initialDefault)}`);
  check(initialDefault.text === await expectedText("en-US", "UTC", "h12", BASE)
    && initialDefault.datetime === BASE,
  `the default clock reads "${initialDefault.text}" / ${initialDefault.datetime}`);
  check(initialTokyo.text === await expectedText("en-GB", "Asia/Tokyo", "h23", BASE)
    && initialTokyo.text.includes("19:21")
    && initialTokyo.datetime === BASE && initialTokyo.valid,
  `the Tokyo clock reads "${initialTokyo.text}" / ${initialTokyo.datetime}`);
  check(initialCleanup.text === await expectedText("en-GB", "UTC", "h23", BASE)
    && initialCleanup.datetime === BASE,
  `the cleanup clock reads "${initialCleanup.text}" / ${initialCleanup.datetime}`);
  check(initialElement.hostTag === "M-TIME-TEXT" && initialElement.display === "inline"
    && initialElement.tag === "TIME" && initialElement.cls === "mtrl-time-text"
    && initialElement.text === await expectedText("fr-FR", "Europe/Paris", "h23", BASE)
    && initialElement.datetime === BASE && initialElement.valid,
  `the element clock reads ${JSON.stringify(initialElement)}`);
  check(initialDefault.role === null && initialDefault.live === null
    && initialTokyo.role === null && initialTokyo.live === null
    && initialElement.role === null && initialElement.live === null,
  "a time element carries a role or aria-live");
  const liveRegions = await page.evaluate(() => document.querySelectorAll("[aria-live]").length);
  check(liveRegions === 0, `the page has ${liveRegions} aria-live regions`);
  check((await events()) === 0, "creating the clocks emitted events");

  // ── Minute-boundary ticks ───────────────────────────────────────
  await page.clock.runFor(29_999);
  const beforeBoundary = await currentIso();
  const stillDefault = await readLight("default-time");
  check(beforeBoundary === "2026-12-14T10:21:59.999Z" && stillDefault.text === initialDefault.text
    && stillDefault.datetime === BASE,
  `the clock changed before the boundary: ${JSON.stringify({ beforeBoundary, stillDefault })}`);
  await page.clock.runFor(1);
  const atBoundary = await currentIso();
  const tickedDefault = await readLight("default-time");
  const tickedTokyo = await readLight("tokyo-time");
  check(atBoundary === "2026-12-14T10:22:00.000Z" && tickedDefault.datetime === "2026-12-14T10:22:00.000Z"
    && tickedDefault.text === await expectedText("en-US", "UTC", "h12", "2026-12-14T10:22:00.000Z")
    && tickedTokyo.text === await expectedText("en-GB", "Asia/Tokyo", "h23", "2026-12-14T10:22:00.000Z"),
  `the minute boundary tick reads ${JSON.stringify({ atBoundary, tickedDefault, tickedTokyo })}`);
  await page.clock.runFor(60_000);
  const minuteLater = await currentIso();
  const nextDefault = await readLight("default-time");
  check(minuteLater === "2026-12-14T10:23:00.000Z"
    && nextDefault.text === await expectedText("en-US", "UTC", "h12", minuteLater)
    && nextDefault.datetime === minuteLater,
  `the next minute reads ${JSON.stringify({ minuteLater, nextDefault })}`);

  // ── Option changes reformat immediately and realign ────────────
  const optionsApplied = await page.evaluate(() => {
    const list = window.timeTextFixture.list("default");
    list.setOptions({ locale: "fr-FR", timeZone: "Europe/Paris", hourCycle: "h23" });
    const first = list.getOptions();
    first.locale = "mutated";
    first.timeZone = "UTC";
    return { first, again: list.getOptions() };
  });
  check(optionsApplied.again.locale === "fr-FR" && optionsApplied.again.timeZone === "Europe/Paris"
    && optionsApplied.again.hourCycle === "h23",
  `the options snapshot was bypassed: ${JSON.stringify(optionsApplied)}`);
  const reformatted = await readLight("default-time");
  check(reformatted.text === await expectedText("fr-FR", "Europe/Paris", "h23", "2026-12-14T10:23:00.000Z")
    && reformatted.datetime === "2026-12-14T10:23:00.000Z",
  `setOptions did not reformat immediately: ${JSON.stringify(reformatted)}`);
  await page.clock.runFor(30_000);
  const midMinute = await currentIso();
  await page.evaluate(() => {
    window.timeTextFixture.list("default").setOptions({
      locale: "en-US", timeZone: "America/New_York", hourCycle: "h12",
    });
  });
  const midReformat = await readLight("default-time");
  check(midMinute === "2026-12-14T10:23:30.000Z"
    && midReformat.text === await expectedText("en-US", "America/New_York", "h12", midMinute)
    && midReformat.datetime === midMinute,
  `the mid-minute reformat reads ${JSON.stringify({ midMinute, midReformat })}`);
  await page.clock.runFor(29_999);
  const noEarlyTick = await readLight("default-time");
  check(noEarlyTick.datetime === midMinute && noEarlyTick.text === midReformat.text,
    "the realigned timer fired early");
  await page.clock.runFor(1);
  const realignedBoundary = await currentIso();
  const afterRealign = await readLight("default-time");
  check(realignedBoundary === "2026-12-14T10:24:00.000Z"
    && afterRealign.text === await expectedText("en-US", "America/New_York", "h12", realignedBoundary)
    && afterRealign.datetime === realignedBoundary,
  `the realigned boundary reads ${JSON.stringify({ realignedBoundary, afterRealign })}`);
  await page.evaluate(() => window.timeTextFixture.list("default").setOptions({ timeZone: null, hourCycle: null }));
  const resetOptions = await readLight("default-time");
  const resetWanted = await expectedText("en-US", undefined, undefined, realignedBoundary);
  check(resetOptions.text === resetWanted && resetOptions.datetime === realignedBoundary,
    `the null reset reads ${JSON.stringify({ resetOptions, resetWanted })}`);

  // ── Hidden pause and immediate realign on return ───────────────
  const hiddenBefore = {
    default: await readLight("default-time"),
    tokyo: await readLight("tokyo-time"),
  };
  await page.evaluate(() => window.timeTextFixture.setHidden(true));
  await page.clock.runFor(120_000);
  const hiddenAt = await currentIso();
  const whileHidden = {
    default: await readLight("default-time"),
    tokyo: await readLight("tokyo-time"),
  };
  check(hiddenAt === "2026-12-14T10:26:00.000Z"
    && whileHidden.default.text === hiddenBefore.default.text
    && whileHidden.default.datetime === hiddenBefore.default.datetime
    && whileHidden.tokyo.text === hiddenBefore.tokyo.text
    && whileHidden.tokyo.datetime === hiddenBefore.tokyo.datetime,
  `the hidden clocks changed: ${JSON.stringify({ hiddenAt, hiddenBefore, whileHidden })}`);
  await page.evaluate(() => window.timeTextFixture.setHidden(false));
  const resumed = {
    default: await readLight("default-time"),
    tokyo: await readLight("tokyo-time"),
  };
  check(resumed.default.datetime === hiddenAt && resumed.tokyo.datetime === hiddenAt
    && resumed.default.text === await expectedText("en-US", undefined, undefined, hiddenAt)
    && resumed.tokyo.text === await expectedText("en-GB", "Asia/Tokyo", "h23", hiddenAt)
    && resumed.tokyo.text.includes("19:26"),
  `returning from hidden did not read the current time at once: ${JSON.stringify(resumed)}`);
  await page.clock.runFor(59_999);
  const beforeResumedBoundary = await readLight("tokyo-time");
  check(beforeResumedBoundary.datetime === hiddenAt, "the resumed timer fired early");
  await page.clock.runFor(1);
  const resumedBoundary = await currentIso();
  const afterResumedBoundary = await readLight("tokyo-time");
  check(resumedBoundary === "2026-12-14T10:27:00.000Z"
    && afterResumedBoundary.datetime === resumedBoundary
    && afterResumedBoundary.text === await expectedText("en-GB", "Asia/Tokyo", "h23", resumedBoundary),
  `the resumed boundary reads ${JSON.stringify({ resumedBoundary, afterResumedBoundary })}`);
  check((await events()) === 0, "routine ticks emitted events");

  // ── Factory destroy cleanup ────────────────────────────────────
  const beforeDestroy = await readLight("cleanup-time");
  await page.evaluate(() => window.timeTextFixture.list("cleanup").destroy());
  const destroyed = await readLight("cleanup-time");
  check(beforeDestroy.datetime === "2026-12-14T10:27:00.000Z"
    && destroyed.text === "" && destroyed.datetime === "",
  `destroy did not empty the clock: ${JSON.stringify({ beforeDestroy, destroyed })}`);
  await page.clock.runFor(180_000);
  const afterDestroyAdvance = await readLight("cleanup-time");
  await page.evaluate(() => window.timeTextFixture.setHidden(false));
  const afterDestroyVisibility = await readLight("cleanup-time");
  check(afterDestroyAdvance.text === "" && afterDestroyAdvance.datetime === ""
    && afterDestroyVisibility.text === "" && afterDestroyVisibility.datetime === "",
  "the destroyed clock kept updating");

  // ── Element disconnect cleanup and reconnect ───────────────────
  const elementBefore = await readShadow();
  const elementIso = await currentIso();
  check(elementBefore.text === await expectedText("fr-FR", "Europe/Paris", "h23", elementIso)
    && elementBefore.datetime === elementIso,
  `the connected element reads ${JSON.stringify({ elementBefore, elementIso })}`);
  await page.evaluate(async () => {
    const host = window.timeTextFixture.element();
    host.remove();
    await Promise.resolve();
    await Promise.resolve();
  });
  const disconnected = await readShadow();
  check(!disconnected.present, "the disconnected element kept its time node");
  await page.clock.runFor(90_000);
  const disconnectedAfterAdvance = await readShadow();
  check(!disconnectedAfterAdvance.present, "a disconnected element scheduled work");
  await page.evaluate(async () => {
    const host = window.timeTextFixture.element();
    document.getElementById("fixture").append(host);
    await Promise.resolve();
  });
  const reconnectIso = await currentIso();
  const reconnected = await readShadow();
  check(reconnected.present && reconnected.datetime === reconnectIso
    && reconnected.text === await expectedText("fr-FR", "Europe/Paris", "h23", reconnectIso),
  `the reconnected element reads ${JSON.stringify({ reconnectIso, reconnected })}`);
  await page.clock.runFor(30_000);
  const reconnectBoundary = await currentIso();
  const reconnectedTick = await readShadow();
  check(reconnectBoundary === "2026-12-14T10:32:00.000Z"
    && reconnectedTick.datetime === reconnectBoundary
    && reconnectedTick.text === await expectedText("fr-FR", "Europe/Paris", "h23", reconnectBoundary),
  `the reconnected element did not tick: ${JSON.stringify({ reconnectBoundary, reconnectedTick })}`);
  await page.evaluate(() => {
    const host = window.timeTextFixture.element();
    host.setAttribute("locale", "en-GB");
    host.setAttribute("time-zone", "UTC");
    host.setAttribute("hour-cycle", "h23");
    host.options = { locale: "en-GB", timeZone: "UTC", hourCycle: "h23" };
  });
  const elementOptions = await page.evaluate(() => window.timeTextFixture.element().component?.getOptions());
  const elementText = await readShadow();
  check(elementOptions?.locale === "en-GB" && elementOptions?.timeZone === "UTC"
    && elementText.text === await expectedText("en-GB", "UTC", "h23", reconnectBoundary)
    && elementText.datetime === reconnectBoundary,
  `the element options read ${JSON.stringify({ elementOptions, elementText })}`);

  // ── Themes and forced colours ──────────────────────────────────
  const light = await page.evaluate(() => {
    window.timeTextFixture.setTheme("baseline");
    const el = document.getElementById("default-time");
    const style = getComputedStyle(el);
    return { color: style.color, size: style.fontSize };
  });
  const dark = await page.evaluate(() => {
    window.timeTextFixture.setTheme("baseline", undefined, "dark");
    const style = getComputedStyle(document.getElementById("default-time"));
    return { color: style.color, bg: getComputedStyle(document.body).backgroundColor };
  });
  const high = await page.evaluate(() => {
    window.timeTextFixture.setTheme("highcontrast", "high");
    const style = getComputedStyle(document.getElementById("default-time"));
    return { color: style.color };
  });
  check(light.size === "14px" && rgb(light.color) !== null && rgb(dark.color) !== null && rgb(high.color) !== null,
    `the time text theme colours/metrics read ${JSON.stringify({ light, dark, high })}`);
  check(hex(light.color) !== hex(dark.color),
    `the time text colour does not change between light and dark (${hex(light.color)})`);
  await page.emulateMedia({ forcedColors: "active" });
  const forced = await page.evaluate(() => {
    window.timeTextFixture.setTheme("baseline");
    const el = document.getElementById("default-time");
    return { color: getComputedStyle(el).color, live: el.getAttribute("aria-live") };
  });
  check(/^rgb\((0, 0, 0|255, 255, 255)\)$/.test(forced.color) && forced.live === null,
    `forced colours: the time text reads "${forced.color}" live "${forced.live}"`);
  await page.emulateMedia({ forcedColors: "none" });
  await page.evaluate(() => window.timeTextFixture.setTheme("baseline"));

  check((await events()) === 0, "clocks emitted events during the run");
  const identity = await page.evaluate(() => {
    const ids = [...document.querySelectorAll("[id]")].map((node) => node.id);
    return ids.filter((id, at) => ids.indexOf(id) !== at);
  });
  check(identity.length === 0, `duplicate ids: ${identity.join(", ")}`);
  check(errors.length === 0, `page errors: ${errors.join("; ")}`);

  console.log("Time text browser conformance");
  console.log(`Initial ${BASE}: default "${initialDefault.text}", Tokyo "${initialTokyo.text}", element "${initialElement.text}" (${initialDefault.tag} datetime valid).`);
  console.log(`Minute boundary: ${beforeBoundary} -> "${stillDefault.text}"; ${atBoundary} -> "${tickedDefault.text}" / "${tickedTokyo.text}"; ${minuteLater} -> "${nextDefault.text}".`);
  console.log(`Options: Paris "${reformatted.text}" at ${reformatted.datetime}; New York "${midReformat.text}" at ${midReformat.datetime}; realigned ${realignedBoundary} -> "${afterRealign.text}".`);
  console.log(`Visibility: hidden ${hiddenAt} preserved "${whileHidden.default.text}" / "${whileHidden.tokyo.text}"; resume -> "${resumed.tokyo.text}" at ${resumed.tokyo.datetime}; boundary ${resumedBoundary} -> "${afterResumedBoundary.text}".`);
  console.log(`Cleanup: destroy emptied the element; disconnected element removed its time node; reconnect at ${reconnectIso} -> "${reconnected.text}", tick ${reconnectBoundary} -> "${reconnectedTick.text}".`);
  console.log(`Forced colours: ${hex(forced.color)}; font size ${light.size}; events ${await events()}; live regions ${liveRegions}.`);

  if (failures.length > 0) {
    console.error(`\n${failures.length} time text check ${failures.length === 1 ? "failure" : "failures"}:`);
    for (const failure of failures) console.error(`- ${failure}`);
    process.exitCode = 1;
  } else {
    console.log("All time text checks passed.");
  }
} finally {
  await browser?.close();
  await server.close();
}
