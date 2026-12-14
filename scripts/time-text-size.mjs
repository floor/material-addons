// The time text's size rows, against the 2-3 KiB guess for the component's
// minified, gzipped JS + CSS with material core external.
//
//   bun scripts/time-text-size.mjs
//
// Method, matching the other size scripts:
// - `createTimeText` is a standalone minified ESM bundle of the factory
//   entry, gzipped, with `material` external.
// - `<m-time-text>` is the element wrapper with material and the factory
//   entry external.
// - the stylesheet is this component's compiled, compressed sheet.
import { gzipSync } from "node:zlib";
import { resolve } from "node:path";
import * as sass from "sass";

const GUESS_LOW = 2 * 1024;
const GUESS_HIGH = 3 * 1024;

const factoryExternal = {
  name: "time-text-factory-external",
  setup(build) {
    build.onResolve({ filter: /^\.\.\/components\/time-text$/ }, () => ({
      path: "../components/time-text",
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

const factory = await bundle(resolve("src/components/time-text/index.ts"));
const element = await bundle(resolve("src/elements/time-text.ts"), [factoryExternal]);
const css = sass.compile("src/styles/components/_time-text.scss", {
  loadPaths: [resolve("node_modules")],
  style: "compressed",
  logger: sass.Logger.silent,
}).css;

const gzip = (text) => gzipSync(Buffer.from(text)).length;
const factoryBytes = gzip(factory);
const elementBytes = gzip(element);
const cssBytes = gzip(css);
const total = factoryBytes + elementBytes + cssBytes;
const kb = (bytes) => (bytes / 1024).toFixed(2);
const compare = (bytes) => {
  if (bytes < GUESS_LOW) return `under by ${GUESS_LOW - bytes} B to band`;
  if (bytes > GUESS_HIGH) return `over by ${bytes - GUESS_HIGH} B`;
  return `within band by ${Math.min(bytes - GUESS_LOW, GUESS_HIGH - bytes)} B`;
};

console.log("| Artifact | Measured | Budget guess | Result |");
console.log("|---|---|---|---|");
console.log(`| \`createTimeText\` | ${kb(factoryBytes)} KB gzip | — | — |`);
console.log(`| \`<m-time-text>\` | ${kb(elementBytes)} KB gzip | — | — |`);
console.log(`| \`_time-text.scss\` (compiled) | ${kb(cssBytes)} KB gzip | — | — |`);
console.log(`| Combined increment (JS + CSS) | ${kb(total)} KB gzip | ${kb(GUESS_LOW)}–${kb(GUESS_HIGH)} KB gzip | ${compare(total)} |`);
console.log(`\nExcludes material core; no vlist dependency.`);
