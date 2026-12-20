import { gzipSync } from "node:zlib";
import { mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as sass from "sass";

const COMPONENT_BUDGET = 4 * 1024;
const COMBINED_BUDGET = 15 * 1024;
const factory = resolve("src/components/virtual-list/index.ts");
const recipes = resolve("src/components/virtual-list/recipes.ts");
const vlistEntry = fileURLToPath(import.meta.resolve("vlist"));
const scratch = mkdtempSync(join(process.env.TMPDIR, "virtual-list-size."));
const probe = join(scratch, "probe.ts");
const resolveEngine = {
  name: "virtual-list-engine",
  setup(build) {
    build.onResolve({ filter: /^vlist$/ }, () => ({ path: vlistEntry }));
    build.onResolve({ filter: /(?:^|\/)synthetic-driver\.js$/ }, ({ path }) => ({ path, external: true }));
  },
};

async function gzipBundle(entry, external, plugins = []) {
  const result = await Bun.build({ entrypoints: [entry], minify: true, format: "esm", target: "browser", external, plugins });
  if (!result.success) throw new Error(`Build failed: ${entry}`);
  return gzipSync(await result.outputs[0].text()).length;
}

const kb = (bytes) => (bytes / 1024).toFixed(2);
const css = sass.compile("src/styles/components/_virtual-list.scss", {
  loadPaths: [resolve("node_modules")],
  style: "compressed",
  logger: sass.Logger.silent,
}).css;
const cssBytes = gzipSync(css).length;
const recipeCss = sass.compile("src/styles/components/_virtual-list-recipes.scss", {
  loadPaths: [resolve("node_modules")],
  style: "compressed",
  logger: sass.Logger.silent,
}).css;
const recipeCssBytes = gzipSync(recipeCss).length;
const ownBytes = await gzipBundle(factory, ["material", "vlist"]);
const recipeBytes = await gzipBundle(recipes, ["material", "vlist"]);
const withEngine = await gzipBundle(factory, ["material"], [resolveEngine]);
const componentBytes = ownBytes + cssBytes;
const combinedBytes = withEngine + cssBytes;

try {
  writeFileSync(probe, 'export { createVList } from "vlist";\n');
  const baseBytes = await gzipBundle(probe, [], [resolveEngine]);
  console.log(`Factory ${kb(ownBytes)} KiB, stylesheet ${kb(cssBytes)} KiB, component ${kb(componentBytes)} KiB gzip (budget ${kb(COMPONENT_BUDGET)} KiB)`);
  console.log(`Recipes ${kb(recipeBytes)} KiB JS, recipe stylesheet ${kb(recipeCssBytes)} KiB CSS gzip (optional material-addons/virtual-list/recipes and recipes.css entries)`);
  console.log(`Engine base ${kb(baseBytes)} KiB, combined initial ${kb(combinedBytes)} KiB gzip (budget ${kb(COMBINED_BUDGET)} KiB)`);
  const driver = readFileSync(new URL("./synthetic-driver.js", import.meta.resolve("vlist")));
  console.log(`Lazy synthetic driver ${kb(gzipSync(driver).length)} KiB gzip`);
  for (const plugin of ["selection", "a11y", "groups", "scrollbar", "autosize", "data", "page", "snapshots", "search", "sortable", "transition", "carousel"]) {
    writeFileSync(probe, `export { createVList, ${plugin} } from "vlist";\n`);
    const pluginBytes = await gzipBundle(probe, [], [resolveEngine]);
    console.log(`${plugin} adds ${kb(pluginBytes - baseBytes)} KiB gzip to the tree-shaken engine`);
  }
  if (componentBytes > COMPONENT_BUDGET) {
    throw new Error(`Virtual list component is ${kb(componentBytes)} KiB gzip, over the ${kb(COMPONENT_BUDGET)} KiB budget`);
  }
  if (combinedBytes > COMBINED_BUDGET) {
    throw new Error(`Virtual list combined initial is ${kb(combinedBytes)} KiB gzip, over the ${kb(COMBINED_BUDGET)} KiB budget`);
  }
} finally {
  unlinkSync(probe);
  rmdirSync(scratch);
}
