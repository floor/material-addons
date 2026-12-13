// The shared chart core's size row, against the budget guess in the chart
// decisions (7 KiB for the core; earlier chart imports pay it once).
//
// Measured the way the other size scripts measure: a standalone minified ESM
// bundle, gzipped, with `material` external as it is in an app's bundle, and
// the compiled, compressed component stylesheet. The script prints the row and
// does not fail the build.
//
//   bun scripts/chart-core-size.mjs
import { gzipSync } from "node:zlib";
import { resolve } from "node:path";
import * as sass from "sass";

// The decisions' initial budget, labelled a guess there.
const GUESS = 7 * 1024;

const bundle = async (entry) => {
  const result = await Bun.build({
    entrypoints: [entry],
    minify: true,
    format: "esm",
    target: "browser",
    external: ["material"],
  });
  if (!result.success) throw new Error(`build failed: ${entry}`);
  return result.outputs[0];
};

const core = await bundle(resolve("src/core/charts/index.ts"));
const css = sass.compile("src/styles/core/_charts.scss", {
  loadPaths: [resolve("node_modules")],
  style: "compressed",
  logger: sass.Logger.silent,
}).css;

const jsBytes = gzipSync(Buffer.from(await core.text())).length;
const cssBytes = gzipSync(Buffer.from(css)).length;
const total = jsBytes + cssBytes;

const kb = (bytes) => (bytes / 1024).toFixed(2);
const compare = (bytes) => {
  const delta = bytes - GUESS;
  return delta <= 0 ? `within by ${Math.abs(delta)} B` : `over by ${delta} B`;
};

console.log("| Artifact | Measured | Budget guess | Result |");
console.log("|---|---|---|---|");
console.log(`| \`material-addons/charts\` JS | ${kb(jsBytes)} KB gzip | — | — |`);
console.log(`| \`_charts.scss\` (compiled) | ${kb(cssBytes)} KB gzip | — | — |`);
// The decisions' guess is for the core's JavaScript and CSS together, so the
// comparison belongs to this row alone.
console.log(`| Combined core (JS + CSS) | ${kb(total)} KB gzip | ${kb(GUESS)} KB gzip | ${compare(total)} |`);
console.log(`\nRaw bundle: ${(await core.text()).length} B minified; ${css.length} B compressed CSS.`);
