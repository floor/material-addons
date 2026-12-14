// The long list's size rows, measured in ink and gzip:
//
//   bun scripts/long-list-size.mjs
//
// Method, matching the other size scripts:
// - `createLongList` is a standalone minified ESM bundle of the factory entry,
//   gzipped, with `material` and `vlist` external (the app supplies both).
// - `<m-long-list>` is the element wrapper bundled with material, vlist and
//   the factory entry external.
// - the stylesheet is the compiled, compressed component sheet.
// - the vlist dependency share is the minified ESM bundle of the one vlist
//   export this component uses (`createVList`), tree-shaken and gzipped; the
//   same vlist code is also bundled into a factory copy to report the
//   combined total an app pays when vlist is not split out separately.
//
// Budget: 4 KiB gzip for the component's own JS+CSS (the catalogue's medium
// size guess), plus vlist's own published ~11 KiB base line.
import { gzipSync } from "node:zlib";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as sass from "sass";

const GUESS_EXTERNAL = 4 * 1024;
const GUESS_VLIST = 11 * 1024;
const GUESS_COMBINED = GUESS_EXTERNAL + GUESS_VLIST;

const factoryExternal = {
  name: "long-list-factory-external",
  setup(build) {
    build.onResolve({ filter: /^\.\.\/components\/long-list$/ }, () => ({
      path: "../components/long-list",
      external: true,
    }));
  },
};

const bundle = async (entry, external, plugins = []) => {
  const result = await Bun.build({
    entrypoints: [entry],
    minify: true,
    format: "esm",
    target: "browser",
    external,
    plugins,
  });
  if (!result.success) throw new Error(`build failed: ${entry}`);
  return await result.outputs[0].text();
};

// vlist lazy-loads its synthetic scroll driver past the browser's native
// height limit; mark that chunk external so the base share is what a
// code-splitting bundler serves on first load, and measure it separately.
const resolveVlist = {
  name: "long-list-vlist-resolve",
  setup(build) {
    build.onResolve({ filter: /^vlist$/ }, () => ({ path: fileURLToPath(import.meta.resolve("vlist")) }));
    build.onResolve({ filter: /(?:^|\/)synthetic-driver\.js$/ }, (args) => ({ path: args.path, external: true }));
  },
};

const factory = await bundle(resolve("src/components/long-list/index.ts"), ["material", "vlist"]);
const factoryWithVlist = await bundle(resolve("src/components/long-list/index.ts"), ["material"], [resolveVlist]);
const element = await bundle(resolve("src/elements/long-list.ts"), ["material", "vlist", "../components/long-list"], [factoryExternal]);
const css = sass.compile("src/styles/components/_long-list.scss", {
  loadPaths: [resolve("node_modules")],
  style: "compressed",
  logger: sass.Logger.silent,
}).css;

const scratch = mkdtempSync(join(tmpdir(), "long-list-size-"));
let vlistShare;
try {
  const entry = join(scratch, "vlist-entry.js");
  writeFileSync(entry, 'import { createVList } from "vlist";\nexport { createVList };\n');
  // The entry lives outside the checkout's node_modules; resolve vlist from here.
  vlistShare = await bundle(entry, [], [resolveVlist]);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}

const gzip = (text) => gzipSync(Buffer.from(text)).length;
const lazyDriver = readFileSync(resolve("node_modules/vlist/dist/synthetic-driver.js"));
const factoryBytes = gzip(factory);
const elementBytes = gzip(element);
const cssBytes = gzip(css);
const externalTotal = factoryBytes + elementBytes + cssBytes;
const vlistBytes = gzip(vlistShare);
const lazyBytes = gzipSync(lazyDriver).length;
const combinedTotal = gzip(factoryWithVlist) + elementBytes + cssBytes;
const kb = (bytes) => (bytes / 1024).toFixed(2);
const compare = (bytes, guess) => {
  const delta = bytes - guess;
  return delta <= 0 ? `within by ${Math.abs(delta)} B` : `over by ${delta} B`;
};

console.log("| Artifact | Measured | Budget guess | Result |");
console.log("|---|---|---|---|");
console.log(`| \`createLongList\` (vlist external) | ${kb(factoryBytes)} KB gzip | — | — |`);
console.log(`| \`<m-long-list>\` (factory and vlist external) | ${kb(elementBytes)} KB gzip | — | — |`);
console.log(`| \`_long-list.scss\` (compiled) | ${kb(cssBytes)} KB gzip | — | — |`);
console.log(`| Combined component increment (JS + CSS, vlist external) | ${kb(externalTotal)} KB gzip | ${kb(GUESS_EXTERNAL)} KB gzip | ${compare(externalTotal, GUESS_EXTERNAL)} |`);
console.log(`| vlist dependency share (\`createVList\` base, lazy driver external) | ${kb(vlistBytes)} KB gzip | ${kb(GUESS_VLIST)} KB gzip | ${compare(vlistBytes, GUESS_VLIST)} |`);
console.log(`| vlist lazy scroll driver (loaded past the native height limit) | ${kb(lazyBytes)} KB gzip | — | — |`);
console.log(`| Combined with vlist (factory with vlist + element + CSS) | ${kb(combinedTotal)} KB gzip | ${kb(GUESS_COMBINED)} KB gzip | ${compare(combinedTotal, GUESS_COMBINED)} |`);
console.log(`\nExcludes material. Gzip rows are separate streams summed as the other size scripts do; vlist is bundled from the checkout's lockfile version with its lazy synthetic scroll driver chunk kept external.`);
