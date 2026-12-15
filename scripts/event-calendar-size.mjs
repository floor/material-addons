// The event calendar's size rows, against the 12-18 KiB guess for the
// component's minified, gzipped JS + CSS with material core external.
//
//   bun scripts/event-calendar-size.mjs
//
// Method, matching the other size scripts:
// - `createEventCalendar` is a standalone minified ESM bundle of the factory
//   entry, gzipped, with `material` external (the app supplies material core,
//   including its Button and Icon button components and styles).
// - `<m-event-calendar>` is the element wrapper with material and the factory
//   entry external.
// - the component stylesheet is compiled, compressed and gzipped.
// - the element shadow sheet includes the core Button and Icon button rules
//   it reuses because a shadow root cannot reach the page stylesheet.
import { gzipSync } from "node:zlib";
import { resolve } from "node:path";
import * as sass from "sass";

const GUESS_LOW = 12 * 1024;
const GUESS_HIGH = 18 * 1024;

const factoryExternal = {
  name: "event-calendar-factory-external",
  setup(build) {
    build.onResolve({ filter: /^\.\.\/components\/event-calendar$/ }, () => ({
      path: "../components/event-calendar",
      external: true,
    }));
  },
};

const bundle = async (entry, plugins = []) => {
  const result = await Bun.build({
    entrypoints: [entry],
    minify: true,
    format: "esm",
    target: "browser",
    external: ["material"],
    plugins,
  });
  if (!result.success) throw new Error(`build failed: ${entry}`);
  return await result.outputs[0].text();
};

const factory = await bundle(resolve("src/components/event-calendar/index.ts"));
const element = await bundle(resolve("src/elements/event-calendar.ts"), [factoryExternal]);
const css = sass.compile("src/styles/components/_event-calendar.scss", {
  loadPaths: [resolve("node_modules")],
  style: "compressed",
  logger: sass.Logger.silent,
}).css;
const shadowCss = sass.compile("src/styles/elements/_event-calendar.scss", {
  loadPaths: [resolve("node_modules")],
  style: "compressed",
  logger: sass.Logger.silent,
}).css;

const gzip = (text) => gzipSync(Buffer.from(text)).length;
const factoryBytes = gzip(factory);
const elementBytes = gzip(element);
const cssBytes = gzip(css);
const shadowBytes = gzip(shadowCss);
const total = factoryBytes + elementBytes + cssBytes;
const elementTotal = factoryBytes + elementBytes + shadowBytes;
const kb = (bytes) => (bytes / 1024).toFixed(2);
const compare = (bytes) => {
  if (bytes < GUESS_LOW) return `under by ${GUESS_LOW - bytes} B to band`;
  if (bytes > GUESS_HIGH) return `over by ${bytes - GUESS_HIGH} B`;
  return `within band by ${Math.min(bytes - GUESS_LOW, GUESS_HIGH - bytes)} B`;
};

console.log("| Artifact | Measured | Budget guess | Result |");
console.log("|---|---|---|---|");
console.log(`| \`createEventCalendar\` | ${kb(factoryBytes)} KB gzip | — | — |`);
console.log(`| \`<m-event-calendar>\` | ${kb(elementBytes)} KB gzip | — | — |`);
console.log(`| \`_event-calendar.scss\` (compiled) | ${kb(cssBytes)} KB gzip | — | — |`);
console.log(`| Combined component increment (factory + element JS + component CSS) | ${kb(total)} KB gzip | ${kb(GUESS_LOW)}–${kb(GUESS_HIGH)} KB gzip | ${compare(total)} |`);
console.log(`| Element shadow sheet (component + reused core Button and Icon button CSS) | ${kb(shadowBytes)} KB gzip | — | — |`);
console.log(`| Element packaged increment (factory + element JS + shadow sheet) | ${kb(elementTotal)} KB gzip | ${kb(GUESS_LOW)}–${kb(GUESS_HIGH)} KB gzip | ${compare(elementTotal)} |`);
console.log(`\nMaterial core JS (Button and Icon button behavior plus page styles) stays external; no new runtime dependency.`);
