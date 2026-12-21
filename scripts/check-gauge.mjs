// The gauge's browser conformance run.
//
// Renders the production fixture in test/browser/gauge.html and checks the
// chart decisions at the component level: the reading uses the primary role
// and the track a surface-container role with 3:1 between them in light, dark
// and high contrast, forced colours keep the value and track distinct, the end
// values and an out-of-bounds reading render, invalid input shows no reading,
// the value/range/thresholds text and the accessible name are complete, a
// programmatic update emits nothing, and the element forwards everything.
//
//   bun run build --production && node scripts/check-gauge.mjs
//
// Browser runs hold the server's browser lock; run it as
//   bash ~/repos/team-briefs/conformance-browser-lock.sh builder@material-addons-charts \
//     node scripts/check-gauge.mjs
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { chromium } from "playwright";
import { createServer } from "vite";

const DIST = "dist/components/chart/index.mjs";
if (!existsSync(DIST)) {
  console.error(`check-gauge: ${DIST} is missing; run \`bun run build --production\` first.`);
  process.exit(2);
}

const server = await createServer({
  configFile: false,
  cacheDir: "node_modules/.vite-gauge",
  optimizeDeps: { entries: ["test/browser/gauge.html"] },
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
const luminance = ([r, g, b]) => {
  const channel = (value) => {
    const s = value / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};
const ratio = (a, b) => {
  const left = rgb(a);
  const right = rgb(b);
  assert.ok(left && right, `unreadable colour pair ${a} / ${b}`);
  const [high, low] = [luminance(left), luminance(right)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
};
const hex = (value) => {
  const parts = rgb(value);
  return parts ? `#${parts.map((p) => p.toString(16).padStart(2, "0")).join("")}` : value;
};

const THEMES = [
  { name: "light", theme: "baseline", mode: undefined, contrast: undefined },
  { name: "dark", theme: "baseline", mode: "dark", contrast: undefined },
  { name: "high contrast", theme: "highcontrast", mode: undefined, contrast: "high" },
];

const failures = [];
const check = (condition, message) => {
  try {
    assert.ok(condition, message);
  } catch (error) {
    failures.push(error.message);
  }
};

let browser;
try {
  await server.listen();
  const { port } = server.httpServer.address();
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 720, height: 1800 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${port}/test/browser/gauge.html`);
  await page.waitForFunction(() => window.gaugeReady === true);

  const rows = [];
  for (const entry of THEMES) {
    await page.evaluate(([theme, contrast, mode]) => window.gaugeFixture.setTheme(theme, contrast, mode),
      [entry.theme, entry.contrast, entry.mode]);
    const colours = await page.evaluate(() => {
      const root = document.getElementById("chart-default-chart");
      const value = root.querySelector(".mtrl-gauge__value");
      const track = root.querySelector(".mtrl-gauge__track");
      return {
        surface: getComputedStyle(root).backgroundColor,
        value: getComputedStyle(value).fill,
        track: getComputedStyle(track).fill,
        valueBox: { width: value.getBBox().width, height: value.getBBox().height },
        trackBox: { width: track.getBBox().width, height: track.getBBox().height },
      };
    });
    rows.push(`| ${entry.name} | ${hex(colours.track)} | ${hex(colours.value)} | ${ratio(colours.value, colours.track).toFixed(2)}:1 |`);
    check(colours.valueBox.width > 0 && colours.valueBox.height > 0, `${entry.name}: the value arc has no geometry`);
    check(colours.trackBox.width > 0 && colours.trackBox.height > 0, `${entry.name}: the track has no geometry`);
    const contrast = ratio(colours.value, colours.track);
    check(contrast >= 3, `${entry.name}: value ${hex(colours.value)} is ${contrast.toFixed(2)}:1 against track ${hex(colours.track)}`);
  }

  // Forced colours: the system palette keeps the value and track distinct.
  await page.emulateMedia({ forcedColors: "active" });
  await page.evaluate(() => window.gaugeFixture.setTheme("baseline"));
  const forced = await page.evaluate(() => {
    const root = document.getElementById("chart-default-chart");
    return {
      value: getComputedStyle(root.querySelector(".mtrl-gauge__value")).fill,
      track: getComputedStyle(root.querySelector(".mtrl-gauge__track")).fill,
      valueStroke: getComputedStyle(root.querySelector(".mtrl-gauge__value")).stroke,
      text: getComputedStyle(root.querySelector(".mtrl-gauge__value-text")).fill,
    };
  });
  check(forced.value !== forced.track, "forced colours: value and track share one colour");
  check(/^rgba?\(/.test(forced.value) && /^rgba?\(/.test(forced.track),
    `forced colours: fills read "${forced.value}" / "${forced.track}"`);
  check(/^rgb\(0, 0, 0\)$/.test(forced.valueStroke) || /^rgb\(255, 255, 255\)$/.test(forced.valueStroke),
    `forced colours: the value outline reads "${forced.valueStroke}"`);
  check(/^rgb\(0, 0, 0\)$/.test(forced.text) || /^rgb\(255, 255, 255\)$/.test(forced.text),
    `forced colours: the value text reads "${forced.text}"`);
  await page.emulateMedia({ forcedColors: "none" });
  await page.evaluate(() => window.gaugeFixture.setTheme("baseline"));

  // End values, out-of-bounds clamping and invalid input.
  const states = await page.evaluate(() => {
    const read = (id) => {
      const root = document.getElementById(id);
      const value = root.querySelector(".mtrl-gauge__value");
      return {
        value: root.querySelector(".mtrl-gauge__value-text")?.textContent ?? "",
        range: root.querySelector(".mtrl-gauge__range-text")?.textContent ?? "",
        arc: Boolean(value),
        box: value ? { width: value.getBBox().width, height: value.getBBox().height } : null,
        d: value?.getAttribute("d") ?? "",
        nan: [...root.querySelectorAll("path")].some((path) => (path.getAttribute("d") ?? "").includes("NaN")),
      };
    };
    return {
      min: read("chart-min-chart"),
      max: read("chart-max-chart"),
      over: read("chart-over-chart"),
      invalid: read("chart-invalid-chart"),
    };
  });
  check(states.min.value === "0 kg" && !states.min.arc, `the minimum reads "${states.min.value}" with arc ${states.min.arc}`);
  check(states.max.value === "100 kg" && states.max.arc && states.max.box.width > 0 && states.max.box.height > 0,
    "the maximum did not draw a value arc");
  check(states.over.value === "100 kg", `the out-of-bounds reading reads "${states.over.value}"`);
  check(states.invalid.value === "—" && !states.invalid.arc, `invalid input reads "${states.invalid.value}" with arc ${states.invalid.arc}`);
  check(![states.min, states.max, states.over, states.invalid].some((state) => state.nan),
    "a gauge produced a NaN path");

  // The printed reading and the accessible name.
  const reading = await page.evaluate(() => {
    const root = document.getElementById("chart-default-chart");
    return {
      value: root.querySelector(".mtrl-gauge__value-text")?.textContent ?? "",
      range: root.querySelector(".mtrl-gauge__range-text")?.textContent ?? "",
      thresholds: root.querySelector(".mtrl-gauge__threshold-text")?.textContent ?? "",
      ticks: root.querySelectorAll(".mtrl-gauge__threshold").length,
      label: root.querySelector("svg.mtrl-chart__plot")?.getAttribute("aria-label") ?? "",
      rootLabel: root.getAttribute("aria-label"),
      title: root.querySelector(".mtrl-chart__title")?.textContent ?? "",
      status: Boolean(root.querySelector(".mtrl-chart__status")),
      formatted: document.getElementById("chart-format-chart")
        .querySelector(".mtrl-gauge__value-text")?.textContent ?? "",
    };
  });
  check(reading.value === "42 kg" && reading.range === "0 – 100 kg", `the reading is "${reading.value}" / "${reading.range}"`);
  check(reading.thresholds === "Thresholds 60, 80 kg" && reading.ticks === 2,
    `the thresholds read "${reading.thresholds}" with ${reading.ticks} ticks`);
  check(reading.label.includes("42 kg") && reading.label.includes("range 0 – 100 kg") && reading.label.includes("thresholds 60, 80"),
    `the accessible name reads "${reading.label}"`);
  check(reading.rootLabel === "Gauge", `the root label reads "${reading.rootLabel}"`);
  check(reading.title === "Storage used", `the title reads "${reading.title}"`);
  check(!reading.status, "the gauge has a live status it does not need");
  check(reading.formatted === "$42", `the formatter reads "${reading.formatted}"`);

  // Reduced motion: the geometry is already final.
  await page.emulateMedia({ reducedMotion: "reduce" });
  const reduced = await page.evaluate(() => {
    const value = document.querySelector("#chart-default-chart .mtrl-gauge__value");
    return {
      box: value ? { width: value.getBBox().width, height: value.getBBox().height } : null,
      d: value?.getAttribute("d") ?? "",
    };
  });
  check(reduced.box && reduced.box.width > 0 && !reduced.d.includes("NaN"), "reduced motion lost the value arc");
  await page.emulateMedia({ reducedMotion: "no-preference" });

  // Ids: unique across the charts, every paint reference resolving in its own
  // surface.
  const identity = await page.evaluate(() => {
    const ids = [...document.querySelectorAll("[id]")].map((node) => node.id);
    const duplicates = ids.filter((id, at) => ids.indexOf(id) !== at);
    const broken = [];
    for (const svg of document.querySelectorAll("svg")) {
      for (const node of svg.querySelectorAll("[fill^='url(']")) {
        const value = node.getAttribute("fill") ?? "";
        if (!value.startsWith("url(#")) continue;
        if (!svg.querySelector(`#${value.slice(5, -1)}`)) broken.push(value);
      }
    }
    return { duplicates, broken, svgs: document.querySelectorAll("svg").length };
  });
  check(identity.duplicates.length === 0, `duplicate ids: ${identity.duplicates.join(", ")}`);
  check(identity.broken.length === 0, `unresolved paint references: ${identity.broken.join(", ")}`);

  // A programmatic update announces nothing and emits no events.
  const before = await page.evaluate(() => ({
    events: window.gaugeFixture.events.length,
    text: document.querySelector("#chart-default-chart .mtrl-gauge__value-text")?.textContent,
  }));
  await page.evaluate(() => window.gaugeFixture.update());
  const after = await page.evaluate(() => ({
    events: window.gaugeFixture.events.length,
    text: document.querySelector("#chart-default-chart .mtrl-gauge__value-text")?.textContent,
    element: document.getElementById("chart-element").shadowRoot
      ?.querySelector(".mtrl-gauge__value-text")?.textContent ?? "",
  }));
  check(after.events === before.events, `a programmatic update emitted ${after.events - before.events} events`);
  check(after.text === "55 kg", `the update did not refresh the reading ("${after.text}")`);
  check(after.element === "55 kg", `the element update did not refresh the reading ("${after.element}")`);

  // The element: the same factory inside a shadow root.
  const element = await page.evaluate(() => {
    const host = document.getElementById("chart-element");
    const root = host.shadowRoot;
    const inner = root?.querySelector(".mtrl-chart");
    return {
      value: root?.querySelector(".mtrl-gauge__value") !== null,
      track: root?.querySelector(".mtrl-gauge__track") !== null,
      text: root?.querySelector(".mtrl-gauge__value-text")?.textContent ?? "",
      title: root?.querySelector(".mtrl-chart__title")?.textContent ?? "",
      background: inner ? getComputedStyle(inner).backgroundColor : "",
    };
  });
  check(element.value && element.track, "the element lost its value or track");
  check(element.text === "55 kg" && element.title === "Element gauge", `the element reads "${element.text}" / "${element.title}"`);
  check(element.background !== "" && element.background !== "rgba(0, 0, 0, 0)",
    `the element adopted no chart styles (background "${element.background}")`);

  check(errors.length === 0, `page errors: ${errors.join("; ")}`);

  console.log("Gauge browser conformance");
  console.log("| Theme | Track | Value | Contrast |");
  console.log("|---|---|---|---|");
  console.log(rows.join("\n"));
  console.log(`States: min "${states.min.value}" (arc ${states.min.arc}), max "${states.max.value}" (arc ${states.max.arc}), `
    + `over "${states.over.value}", invalid "${states.invalid.value}".`);
  console.log(`Reading: "${reading.value}" / "${reading.range}" / "${reading.thresholds}" (${reading.ticks} ticks).`);
  console.log(`Accessible name: "${reading.label}".`);
  console.log(`Forced colours: value ${hex(forced.value)}, track ${hex(forced.track)}, outline ${hex(forced.valueStroke)}.`);
  console.log(`Identity: ${identity.svgs} plot surfaces, ${identity.duplicates.length} duplicate ids, ${identity.broken.length} unresolved references.`);
  console.log(`Updates: ${after.events - before.events} events, reading "${after.text}", element "${after.element}".`);
  console.log(`Element: value ${element.value}, track ${element.track}, background ${element.background}.`);

  if (failures.length > 0) {
    console.error(`\n${failures.length} gauge check ${failures.length === 1 ? "failure" : "failures"}:`);
    for (const failure of failures) console.error(`- ${failure}`);
    process.exitCode = 1;
  } else {
    console.log("All gauge checks passed.");
  }
} finally {
  await browser?.close();
  await server.close();
}
