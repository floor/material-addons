// The line and area chart's incremental size row, against the budget guess in
// the chart decisions (4 KiB for the chart, excluding material and the shared
// core). Line and area share one factory and one element, so they share one
// row.
//
// Measured the way the other size scripts measure: standalone minified ESM
// bundles, gzipped, with `material` and the shared chart core external as they
// are in an app's bundle, plus the compiled, compressed component stylesheet.
//
//   bun scripts/line-chart-size.mjs
import { gzipSync } from "node:zlib";
import { resolve } from "node:path";
import * as sass from "sass";

const GUESS = 4 * 1024;

const coreExternal = {
  name: "chart-core-external",
  setup(build) {
    build.onResolve({ filter: /^\.\.\/\.\.\/core\/charts$/ }, () => ({
      path: "material-addons/charts",
      external: true,
    }));
  },
};

const factoryExternal = {
  name: "line-factory-external",
  setup(build) {
    build.onResolve({ filter: /^\.\.\/components\/line-chart$/ }, () => ({
      path: "../components/line-chart",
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

const factory = await bundle(resolve("src/components/line-chart/index.ts"), [coreExternal]);
const element = await bundle(resolve("src/elements/line-chart.ts"), [factoryExternal, coreExternal]);
const css = sass.compile("src/styles/components/_line-chart.scss", {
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
console.log(`| \`createLineChart\` | ${kb(gzipSync(Buffer.from(await factory.text())).length)} KB gzip | — | — |`);
console.log(`| \`<m-line-chart>\` | ${kb(gzipSync(Buffer.from(await element.text())).length)} KB gzip | — | — |`);
console.log(`| \`_line-chart.scss\` (compiled) | ${kb(cssBytes)} KB gzip | — | — |`);
console.log(`| Combined increment (JS + CSS) | ${kb(total)} KB gzip | ${kb(GUESS)} KB gzip | ${compare(total)} |`);
console.log(`\nExcludes material and the shared chart core (measured separately).`);
