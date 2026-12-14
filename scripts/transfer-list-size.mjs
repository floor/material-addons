// The transfer list's size rows, against the 5-7 KiB guess for the
// component's minified, gzipped JS + CSS with material core external.
//
//   bun scripts/transfer-list-size.mjs
//
// Method, matching the other size scripts:
// - `createTransferList` is a standalone minified ESM bundle of the factory
//   entry, gzipped, with `material` external (the app supplies material core,
//   including its list rows and styles).
// - `<m-transfer-list>` is the element wrapper with material, the factory
//   entry external.
// - the stylesheet is this component's compiled, compressed sheet; the core
//   list row styles are material's and stay external.
import { gzipSync } from "node:zlib";
import { resolve } from "node:path";
import * as sass from "sass";

const GUESS_LOW = 5 * 1024;
const GUESS_HIGH = 7 * 1024;

const factoryExternal = {
  name: "transfer-list-factory-external",
  setup(build) {
    build.onResolve({ filter: /^\.\.\/components\/transfer-list$/ }, () => ({
      path: "../components/transfer-list",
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

const factory = await bundle(resolve("src/components/transfer-list/index.ts"));
const element = await bundle(resolve("src/elements/transfer-list.ts"), [factoryExternal]);
const css = sass.compile("src/styles/components/_transfer-list.scss", {
  loadPaths: [resolve("node_modules")],
  style: "compressed",
  logger: sass.Logger.silent,
}).css;
// The element's shadow sheet also carries the core list rules it reuses, so
// it is self-contained even where material's page stylesheet cannot reach.
const shadowCss = sass.compile("src/styles/elements/_transfer-list.scss", {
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
console.log(`| \`createTransferList\` | ${kb(factoryBytes)} KB gzip | — | — |`);
console.log(`| \`<m-transfer-list>\` | ${kb(elementBytes)} KB gzip | — | — |`);
console.log(`| \`_transfer-list.scss\` (compiled) | ${kb(cssBytes)} KB gzip | — | — |`);
console.log(`| Combined component increment (factory + element JS + component CSS) | ${kb(total)} KB gzip | ${kb(GUESS_LOW)}–${kb(GUESS_HIGH)} KB gzip | ${compare(total)} |`);
console.log(`| Element shadow sheet (component + reused core list CSS) | ${kb(shadowBytes)} KB gzip | — | — |`);
console.log(`| Element packaged increment (factory + element JS + shadow sheet) | ${kb(elementTotal)} KB gzip | ${kb(GUESS_LOW)}–${kb(GUESS_HIGH)} KB gzip | ${compare(elementTotal)} |`);
console.log(`\nMaterial core JS (list behavior, selection and page styles) stays external; the element shadow sheet bundles the core list CSS it reuses because a shadow root cannot reach the page sheet. No vlist dependency.`);
