// The meter's browser conformance run.
//
// Renders the production fixture in test/browser/meter.html and checks the
// component decisions at the platform level: the control is a real <meter>
// with min/max/low/high/optimum/value and the meter semantics, the theme
// accents it through accent-color in light, dark and high contrast, the
// reading, range and bands are printed, a degenerate range falls back to
// 0-100, an out-of-range reading clamps, formatting and units apply, forced
// colours stay readable, updates emit nothing, and the element forwards
// everything.
//
//   bun run build --production && node scripts/check-meter.mjs
//
// Browser runs hold the server's browser lock; run it as
//   bash ~/repos/team-briefs/conformance-browser-lock.sh builder@material-addons-charts \
//     node scripts/check-meter.mjs
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { chromium } from "playwright";
import { createServer } from "vite";

const DIST = "dist/components/meter/index.mjs";
if (!existsSync(DIST)) {
  console.error(`check-meter: ${DIST} is missing; run \`bun run build --production\` first.`);
  process.exit(2);
}

const server = await createServer({
  configFile: false,
  cacheDir: "node_modules/.vite-meter",
  optimizeDeps: { entries: ["test/browser/meter.html"] },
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

const THEMES = [
  { name: "light", theme: "baseline", mode: undefined, contrast: undefined, accent: "#6750a4" },
  { name: "dark", theme: "baseline", mode: "dark", contrast: undefined, accent: "#d0bcff" },
  { name: "high contrast", theme: "highcontrast", mode: undefined, contrast: "high", accent: "#312259" },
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
  const page = await browser.newPage({ viewport: { width: 720, height: 1400 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${port}/test/browser/meter.html`);
  await page.waitForFunction(() => window.meterReady === true);

  const rows = [];
  for (const entry of THEMES) {
    await page.evaluate(([theme, contrast, mode]) => window.meterFixture.setTheme(theme, contrast, mode),
      [entry.theme, entry.contrast, entry.mode]);
    const data = await page.evaluate(() => {
      const root = document.getElementById("chart-default-meter");
      const control = root.querySelector("meter");
      const style = getComputedStyle(control);
      const box = control.getBoundingClientRect();
      return {
        tag: control.tagName,
        accent: style.accentColor,
        readoutColour: getComputedStyle(root.querySelector(".mtrl-meter__readout")).color,
        width: box.width,
        height: box.height,
        readout: root.querySelector(".mtrl-meter__readout")?.textContent ?? "",
      };
    });
    rows.push(`| ${entry.name} | ${hex(data.accent)} | ${data.readout} |`);
    check(data.tag === "METER", `${entry.name}: the control is <${data.tag.toLowerCase()}>`);
    check(data.width > 0 && data.height > 0, `${entry.name}: the meter has no box (${data.width}x${data.height})`);
    check(hex(data.accent) === entry.accent,
      `${entry.name}: accent-color reads ${hex(data.accent)}, expected ${entry.accent}`);
    check(rgb(data.readoutColour) !== null, `${entry.name}: the readout colour is not a colour`);
    check(data.readout === "42 kg of 0–100 kg", `${entry.name}: the readout reads "${data.readout}"`);
  }

  // Native semantics: real <meter> attributes and properties.
  const native = await page.evaluate(() => {
    const root = document.getElementById("chart-default-meter");
    const control = root.querySelector("meter");
    return {
      tag: control.tagName,
      min: control.min,
      max: control.max,
      low: control.low,
      high: control.high,
      optimum: control.optimum,
      value: control.value,
      label: control.getAttribute("aria-label"),
      valueText: control.getAttribute("aria-valuetext"),
      bands: root.querySelector(".mtrl-meter__bands")?.textContent ?? "",
    };
  });
  check(native.tag === "METER" && native.min === 0 && native.max === 100 && native.value === 42,
    `native meter reads min ${native.min}, max ${native.max}, value ${native.value}`);
  check(native.low === 20 && native.high === 80 && native.optimum === 90,
    `native bands read ${native.low}/${native.high}/${native.optimum}`);
  check(native.label === "Meter" && native.valueText === "42 kg of 0–100 kg",
    `native semantics read "${native.label}" / "${native.valueText}"`);
  check(native.bands === "Bands: low 20 kg, high 80 kg, optimal 90 kg", `the bands read "${native.bands}"`);

  // Degenerate bounds, out-of-range readings and formatting.
  const states = await page.evaluate(() => {
    const read = (id) => {
      const root = document.getElementById(id);
      const control = root.querySelector("meter");
      return {
        min: control.getAttribute("min"),
        max: control.getAttribute("max"),
        value: control.getAttribute("value"),
        readout: root.querySelector(".mtrl-meter__readout")?.textContent ?? "",
      };
    };
    return {
      degenerate: read("chart-degenerate-meter"),
      over: read("chart-over-meter"),
      formatted: read("chart-format-meter"),
    };
  });
  check(states.degenerate.min === "0" && states.degenerate.max === "100" && states.degenerate.value === "42",
    `the degenerate range reads ${JSON.stringify(states.degenerate)}`);
  check(states.over.value === "100" && states.over.readout === "100 kg of 0–100 kg",
    `the out-of-range reading reads ${JSON.stringify(states.over)}`);
  check(states.formatted.readout === "$42 of $0–$100", `the formatted reading reads "${states.formatted.readout}"`);

  // A programmatic update announces nothing and emits no events.
  const before = await page.evaluate(() => ({
    events: window.meterFixture.events.length,
    value: document.querySelector("#chart-default-meter meter")?.getAttribute("value"),
  }));
  await page.evaluate(() => window.meterFixture.update());
  const after = await page.evaluate(() => ({
    events: window.meterFixture.events.length,
    value: document.querySelector("#chart-default-meter meter")?.getAttribute("value"),
    readout: document.querySelector("#chart-default-meter .mtrl-meter__readout")?.textContent,
    element: document.getElementById("chart-element").shadowRoot
      ?.querySelector("meter")?.getAttribute("value") ?? "",
  }));
  check(after.events === before.events, `a programmatic update emitted ${after.events - before.events} events`);
  check(after.value === "55" && after.readout === "55 kg of 0–100 kg", `the update left "${after.value}" / "${after.readout}"`);
  check(after.element === "55", `the element update left "${after.element}"`);

  // Forced colours stay readable.
  await page.emulateMedia({ forcedColors: "active" });
  await page.evaluate(() => window.meterFixture.setTheme("baseline"));
  const forced = await page.evaluate(() => {
    const root = document.getElementById("chart-default-meter");
    const control = root.querySelector("meter");
    const box = control.getBoundingClientRect();
    return {
      accent: getComputedStyle(control).accentColor,
      colour: getComputedStyle(root.querySelector(".mtrl-meter__readout")).color,
      width: box.width,
      height: box.height,
    };
  });
  check(/^rgba?\(/.test(forced.accent) && forced.accent !== "rgba(0, 0, 0, 0)",
    `forced colours: accent-color reads "${forced.accent}"`);
  check(/^rgb\(0, 0, 0\)$/.test(forced.colour) || /^rgb\(255, 255, 255\)$/.test(forced.colour),
    `forced colours: the readout colour reads "${forced.colour}"`);
  check(forced.width > 0 && forced.height > 0, "forced colours: the meter lost its box");
  await page.emulateMedia({ forcedColors: "none" });
  await page.evaluate(() => window.meterFixture.setTheme("baseline"));

  // The element: the same factory inside a shadow root.
  const element = await page.evaluate(() => {
    const host = document.getElementById("chart-element");
    const root = host.shadowRoot;
    const control = root?.querySelector("meter");
    return {
      tag: control?.tagName ?? "",
      value: control?.value ?? null,
      label: control?.getAttribute("aria-label") ?? "",
      readout: root?.querySelector(".mtrl-meter__readout")?.textContent ?? "",
      title: root?.querySelector(".mtrl-meter__title")?.textContent ?? "",
      background: root ? getComputedStyle(root.querySelector(".mtrl-meter")).backgroundColor : "",
    };
  });
  check(element.tag === "METER" && element.value === 55, `the element meter reads ${element.tag}/${element.value}`);
  check(element.label === "Meter" && element.readout === "55 kg of 0–100 kg", `the element reads "${element.label}" / "${element.readout}"`);
  check(element.title === "Element meter", `the element title reads "${element.title}"`);

  const identity = await page.evaluate(() => {
    const ids = [...document.querySelectorAll("[id]")].map((node) => node.id);
    return ids.filter((id, at) => ids.indexOf(id) !== at);
  });
  check(identity.length === 0, `duplicate ids: ${identity.join(", ")}`);

  check(errors.length === 0, `page errors: ${errors.join("; ")}`);

  console.log("Meter browser conformance");
  console.log("| Theme | accent-color | Readout |");
  console.log("|---|---|---|");
  console.log(rows.join("\n"));
  console.log(`Native: <${native.tag.toLowerCase()}> min ${native.min}, max ${native.max}, value ${native.value}, `
    + `low/high/optimum ${native.low}/${native.high}/${native.optimum}, label "${native.label}".`);
  console.log(`States: degenerate ${states.degenerate.min}-${states.degenerate.max}, over "${states.over.value}", formatted "${states.formatted.readout}".`);
  console.log(`Forced colours: accent ${hex(forced.accent)}, readout ${hex(forced.colour)}, box ${forced.width}x${forced.height}.`);
  console.log(`Updates: ${after.events - before.events} events, reading "${after.readout}", element "${after.element}".`);
  console.log(`Element: <${element.tag.toLowerCase()}> value ${element.value}, readout "${element.readout}".`);

  if (failures.length > 0) {
    console.error(`\n${failures.length} meter check ${failures.length === 1 ? "failure" : "failures"}:`);
    for (const failure of failures) console.error(`- ${failure}`);
    process.exitCode = 1;
  } else {
    console.log("All meter checks passed.");
  }
} finally {
  await browser?.close();
  await server.close();
}
