// The meter's incremental size row, against the budget guess in the chart
// decisions (2-3 KiB for the component, excluding material). A meter is not a
// chart, so it has no shared-core dependency to exclude.
//
// Measured the way the other size scripts measure: standalone minified ESM
// bundles, gzipped, with `material` external as it is in an app's bundle, plus
// the compiled, compressed component stylesheet.
//
//   bun scripts/meter-size.mjs
import { gzipSync } from "node:zlib";
import { resolve } from "node:path";
import * as sass from "sass";

const GUESS = 3 * 1024;

const factoryExternal = {
  name: "meter-factory-external",
  setup(build) {
    build.onResolve({ filter: /^\.\.\/components\/meter$/ }, () => ({
      path: "../components/meter",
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
  return result.outputs[0];
};

const factory = await bundle(resolve("src/components/meter/index.ts"));
const element = await bundle(resolve("src/elements/meter.ts"), [factoryExternal]);
const css = sass.compile("src/styles/components/_meter.scss", {
  loadPaths: [resolve("node_modules")],
  style: "compressed",
  logger: sass.Logger.silent,
}).css;

const jsBytes = gzipSync(Buffer.from(await factory.text())).length
  + gzipSync(Buffer.from(await element.text())).length;
const cssBytes = gzipSync(Buffer.from(css)).length;
const total = jsBytes + cssBytes;
const kb = (bytes) => (bytes / 1024).toFixed(2);
const compare = (bytes) => {
  const delta = bytes - GUESS;
  return delta <= 0 ? `within by ${Math.abs(delta)} B` : `over by ${delta} B`;
};

console.log("| Artifact | Measured | Budget guess | Result |");
console.log("|---|---|---|---|");
console.log(`| \`createMeter\` | ${kb(gzipSync(Buffer.from(await factory.text())).length)} KB gzip | — | — |`);
console.log(`| \`<m-meter>\` | ${kb(gzipSync(Buffer.from(await element.text())).length)} KB gzip | — | — |`);
console.log(`| \`_meter.scss\` (compiled) | ${kb(cssBytes)} KB gzip | — | — |`);
console.log(`| Combined increment (JS + CSS) | ${kb(total)} KB gzip | ${kb(GUESS)} KB gzip | ${compare(total)} |`);
console.log(`\nExcludes material only; the meter carries no chart-core dependency.`);
