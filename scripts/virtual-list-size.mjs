import { gzipSync } from "node:zlib";
import { mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as sass from "sass";

const factory = resolve("src/components/virtual-list/index.ts");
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
const ownBytes = await gzipBundle(factory, ["material", "vlist"]);
const withEngine = await gzipBundle(factory, ["material"], [resolveEngine]);

try {
  writeFileSync(probe, 'export { createVList } from "vlist";\n');
  const baseBytes = await gzipBundle(probe, [], [resolveEngine]);
  console.log(`Factory ${kb(ownBytes)} KiB, stylesheet ${kb(cssBytes)} KiB, component ${kb(ownBytes + cssBytes)} KiB gzip`);
  console.log(`Engine base ${kb(baseBytes)} KiB, combined initial ${kb(withEngine + cssBytes)} KiB gzip`);
  const driver = readFileSync(new URL("./synthetic-driver.js", import.meta.resolve("vlist")));
  console.log(`Lazy synthetic driver ${kb(gzipSync(driver).length)} KiB gzip`);
  for (const plugin of ["selection", "a11y", "groups", "scrollbar"]) {
    writeFileSync(probe, `export { createVList, ${plugin} } from "vlist";\n`);
    const pluginBytes = await gzipBundle(probe, [], [resolveEngine]);
    console.log(`${plugin} adds ${kb(pluginBytes - baseBytes)} KiB gzip to the tree-shaken engine`);
  }
} finally {
  unlinkSync(probe);
  rmdirSync(scratch);
}
