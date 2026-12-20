import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve, sep } from "node:path";
import { gzipSync } from "node:zlib";
import ts from "typescript";
import { componentElements, componentModules, readComponents } from "./component-inventory.mjs";
import { releasePack } from "./release-pack.mjs";
import { publishedExports } from "./generate-components.mjs";

const root = process.cwd();
const expectedComponentPaths = () => {
  const declarationConfig = ts.getParsedCommandLineOfConfigFile(
    join(root, "tsconfig.json"), { emitDeclarationOnly: true },
    {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic(diagnostic) {
        throw new Error(ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"));
      },
    },
  );
  assert.equal(declarationConfig.errors.length, 0, "Invalid declaration configuration");
  const packagePath = file => relative(root, file).split(sep).join("/");
  const components = readComponents();
  const slugs = new Set(components.map(({ slug }) => slug));
  const declarations = declarationConfig.fileNames
    .filter(file => {
      const match = /^src\/components\/([^/]+)\//.exec(packagePath(file));
      return match && slugs.has(match[1]) && !file.endsWith(".d.ts");
    })
    .flatMap(file => ts.getOutputFileNames(declarationConfig, file, false))
    .map(packagePath);
  const runtime = componentModules().map(({ outDir, basename }) => `${outDir}/${basename}.mjs`);
  const styles = components
    .map(({ slug }) => `src/styles/components/_${slug}.scss`)
    .filter(file => existsSync(join(root, file)));
  const elementFiles = componentElements().flatMap(({ slug, shadow }) => [
    `dist/elements/${slug}.d.ts`,
    `dist/elements/${slug}.mjs`,
    ...(shadow ? [
      shadow,
      `dist/elements/css/${slug}.css`,
      `dist/elements/css/${slug}.d.ts`,
      `dist/elements/css/${slug}.js`,
    ] : []),
  ]);
  return [...declarations, ...runtime, ...styles, ...elementFiles];
};

// Other paths and component bundles with special build behavior stay explicit.
const EXPECTED_PATHS = [
  ...expectedComponentPaths(),
  "dist/components/index.d.ts",
  "dist/adapters/navigation-tabs/contract.d.ts",
  "dist/adapters/navigation-tabs/react.d.ts",
  "dist/adapters/navigation-tabs/solid.d.ts",
  "dist/adapters/navigation-tabs/svelte.d.ts",
  "dist/adapters/navigation-tabs/vue.d.ts",
  "dist/elements/navigation-tabs.d.ts",
  "dist/elements/navigation-tabs.mjs",
  "dist/elements/css/navigation-tabs.css",
  "dist/elements/css/navigation-tabs.d.ts",
  "dist/elements/css/navigation-tabs.js",
  "dist/svelte/NavigationTabs.svelte",
  "dist/svelte/NavigationTabs.svelte.d.ts",
  "dist/svelte/navigation-tabs-runtime.mjs",
  "src/styles/elements/_navigation-tabs.scss",
  "dist/adapters/alert/contract.d.ts",
  "dist/adapters/alert/react.d.ts",
  "dist/adapters/alert/solid.d.ts",
  "dist/adapters/alert/svelte.d.ts",
  "dist/adapters/alert/vue.d.ts",
  "dist/elements/alert.d.ts",
  "dist/elements/alert.mjs",
  "dist/elements/css/alert.css",
  "dist/elements/css/alert.d.ts",
  "dist/elements/css/alert.js",
  "dist/svelte/Alert.svelte",
  "dist/svelte/Alert.svelte.d.ts",
  "dist/svelte/alert-runtime.mjs",
  "src/styles/elements/_alert.scss",
  "dist/components/tree/virtual.mjs",
  "dist/elements/css/tree.css",
  "dist/elements/css/tree.d.ts",
  "dist/elements/css/tree.js",
  "dist/elements/tree.d.ts",
  "dist/elements/tree.mjs",
  "src/styles/elements/_tree.scss",
  "dist/adapters/skeleton/contract.d.ts",
  "dist/adapters/skeleton/react.d.ts",
  "dist/adapters/skeleton/solid.d.ts",
  "dist/adapters/skeleton/svelte.d.ts",
  "dist/adapters/skeleton/vue.d.ts",
  "dist/svelte/skeleton-runtime.mjs",
  "dist/elements/css/skeleton.css",
  "dist/elements/css/skeleton.d.ts",
  "dist/elements/css/skeleton.js",
  "dist/elements/skeleton.d.ts",
  "dist/elements/skeleton.mjs",
  "dist/svelte/Skeleton.svelte",
  "dist/svelte/Skeleton.svelte.d.ts",
  "LICENSE",
  "README.md",
  "dist/adapters/paginator.d.ts",
  "dist/adapters/paginator/svelte.d.ts",
  "dist/adapters/react-paginator.d.ts",
  "dist/adapters/solid-paginator.d.ts",
  "dist/adapters/vue-paginator.d.ts",
  "dist/components/playground/playground.css",
  "dist/components/virtual-list/recipes.css",
  "src/styles/components/_virtual-list-recipes.scss",
  "dist/components/playground/schema.mjs",
  "dist/elements/css/paginator.css",
  "dist/elements/css/paginator.d.ts",
  "dist/elements/css/paginator.js",
  "dist/elements/paginator.d.ts",
  "dist/elements/paginator.mjs",
  "dist/svelte/Paginator.svelte",
  "dist/svelte/Paginator.svelte.d.ts",
  "dist/svelte/paginator-runtime.mjs",
  "src/styles/elements/_paginator.scss",
  "dist/adapters/breadcrumb.d.ts",
  "dist/adapters/breadcrumb/svelte.d.ts",
  "dist/adapters/react-breadcrumb.d.ts",
  "dist/adapters/solid-breadcrumb.d.ts",
  "dist/adapters/vue-breadcrumb.d.ts",
  "dist/elements/breadcrumb.d.ts",
  "dist/elements/breadcrumb.mjs",
  "dist/elements/css/breadcrumb.css",
  "dist/elements/css/breadcrumb.d.ts",
  "dist/elements/css/breadcrumb.js",
  "dist/svelte/Breadcrumb.svelte",
  "dist/svelte/Breadcrumb.svelte.d.ts",
  "dist/svelte/breadcrumb-runtime.mjs",
  "src/styles/elements/_breadcrumb.scss",
  "dist/adapters/avatar/contract.d.ts",
  "dist/adapters/avatar/react.d.ts",
  "dist/adapters/avatar/solid.d.ts",
  "dist/adapters/avatar/svelte.d.ts",
  "dist/adapters/avatar/vue.d.ts",
  "dist/adapters/rating/contract.d.ts",
  "dist/adapters/rating/react.d.ts",
  "dist/adapters/rating/solid.d.ts",
  "dist/adapters/rating/svelte.d.ts",
  "dist/adapters/rating/vue.d.ts",
  "dist/adapters/expansion-panel.d.ts",
  "dist/adapters/react-expansion.d.ts",
  "dist/adapters/react.d.ts",
  "dist/adapters/solid-expansion.d.ts",
  "dist/adapters/solid.d.ts",
  "dist/adapters/stepper.d.ts",
  "dist/adapters/svelte-expansion.d.ts",
  "dist/adapters/svelte.d.ts",
  "dist/adapters/vue-expansion.d.ts",
  "dist/adapters/vue.d.ts",
  "dist/components/bar-chart/index.mjs",
  "dist/components/line-chart/index.mjs",
  "dist/components/pie-chart/index.mjs",
  "dist/components/sparkline/index.mjs",
  "dist/components/gauge/index.mjs",
  "dist/components/scatter-chart/index.mjs",
  "dist/components/radar-chart/index.mjs",
  "dist/components/index.mjs",
  "dist/core/compose/features/gestures/index.d.ts",
  "dist/core/compose/features/gestures/longpress.d.ts",
  "dist/core/compose/features/gestures/pan.d.ts",
  "dist/core/compose/features/gestures/pinch.d.ts",
  "dist/core/compose/features/gestures/rotate.d.ts",
  "dist/core/compose/features/gestures/swipe.d.ts",
  "dist/core/compose/features/gestures/tap.d.ts",
  "dist/core/compose/features/index.d.ts",
  "dist/core/compose/index.d.ts",
  "dist/core/gestures/index.d.ts",
  "dist/core/gestures/index.mjs",
  "dist/core/gestures/longpress.d.ts",
  "dist/core/gestures/manager.d.ts",
  "dist/core/gestures/pan.d.ts",
  "dist/core/gestures/pinch.d.ts",
  "dist/core/gestures/rotate.d.ts",
  "dist/core/gestures/swipe.d.ts",
  "dist/core/gestures/tap.d.ts",
  "dist/core/gestures/types.d.ts",
  "dist/core/gestures/utils.d.ts",
  "dist/core/index.d.ts",
  "dist/core/layout/config.d.ts",
  "dist/core/layout/index.d.ts",
  "dist/core/layout/index.mjs",
  "dist/core/layout/jsx.d.ts",
  "dist/core/layout/schema.d.ts",
  "dist/core/layout/types.d.ts",
  "dist/core/charts/a11y.d.ts",
  "dist/core/charts/contrast.d.ts",
  "dist/core/charts/index.d.ts",
  "dist/core/charts/index.mjs",
  "dist/core/charts/legend.d.ts",
  "dist/core/charts/navigate.d.ts",
  "dist/core/charts/scale.d.ts",
  "dist/core/charts/svg.d.ts",
  "dist/core/charts/theme.d.ts",
  "dist/core/charts/types.d.ts",
  "dist/elements/avatar.d.ts",
  "dist/elements/avatar.mjs",
  "dist/elements/css/avatar.css",
  "dist/elements/css/avatar.d.ts",
  "dist/elements/css/avatar.js",
  "dist/elements/css/rating.css",
  "dist/elements/css/rating.d.ts",
  "dist/elements/css/rating.js",
  "dist/elements/css/bar-chart.css",
  "dist/elements/css/bar-chart.d.ts",
  "dist/elements/css/bar-chart.js",
  "dist/elements/css/line-chart.css",
  "dist/elements/css/line-chart.d.ts",
  "dist/elements/css/line-chart.js",
  "dist/elements/css/pie-chart.css",
  "dist/elements/css/pie-chart.d.ts",
  "dist/elements/css/pie-chart.js",
  "dist/elements/css/sparkline.css",
  "dist/elements/css/sparkline.d.ts",
  "dist/elements/css/sparkline.js",
  "dist/elements/css/gauge.css",
  "dist/elements/css/gauge.d.ts",
  "dist/elements/css/gauge.js",
  "dist/elements/css/scatter-chart.css",
  "dist/elements/css/scatter-chart.d.ts",
  "dist/elements/css/scatter-chart.js",
  "dist/elements/css/radar-chart.css",
  "dist/elements/css/radar-chart.d.ts",
  "dist/elements/css/radar-chart.js",
  "dist/elements/css/expansion-panel.css",
  "dist/elements/css/expansion-panel.d.ts",
  "dist/elements/css/expansion-panel.js",
  "dist/elements/css/stepper.css",
  "dist/elements/css/stepper.d.ts",
  "dist/elements/css/stepper.js",
  "dist/elements/expansion-panel.d.ts",
  "dist/elements/expansion-panel.mjs",
  "dist/elements/index.d.ts",
  "dist/elements/index.mjs",
  "dist/elements/preupgrade.css",
  "dist/elements/rating.d.ts",
  "dist/elements/rating.mjs",
  "dist/elements/bar-chart.d.ts",
  "dist/elements/bar-chart.mjs",
  "dist/elements/line-chart.d.ts",
  "dist/elements/line-chart.mjs",
  "dist/elements/pie-chart.d.ts",
  "dist/elements/pie-chart.mjs",
  "dist/elements/sparkline.d.ts",
  "dist/elements/sparkline.mjs",
  "dist/elements/gauge.d.ts",
  "dist/elements/gauge.mjs",
  "dist/elements/scatter-chart.d.ts",
  "dist/elements/scatter-chart.mjs",
  "dist/elements/radar-chart.d.ts",
  "dist/elements/radar-chart.mjs",
  "dist/elements/stepper.d.ts",
  "dist/elements/stepper.mjs",
  "dist/index.d.ts",
  "dist/index.mjs",
  "dist/react/index.d.ts",
  "dist/react/index.mjs",
  "dist/solid/index.d.ts",
  "dist/solid/index.mjs",
  "dist/styles.css",
  "dist/svelte/Accordion.svelte",
  "dist/svelte/Accordion.svelte.d.ts",
  "dist/svelte/Avatar.svelte",
  "dist/svelte/Avatar.svelte.d.ts",
  "dist/svelte/ExpansionPanel.svelte",
  "dist/svelte/ExpansionPanel.svelte.d.ts",
  "dist/svelte/Step.svelte",
  "dist/svelte/Step.svelte.d.ts",
  "dist/svelte/Stepper.svelte",
  "dist/svelte/Stepper.svelte.d.ts",
  "dist/svelte/avatar-runtime.mjs",
  "dist/svelte/Rating.svelte",
  "dist/svelte/Rating.svelte.d.ts",
  "dist/svelte/rating-runtime.mjs",
  "dist/svelte/index.d.ts",
  "dist/svelte/index.js",
  "dist/svelte/runtime.mjs",
  "dist/vue/index.d.ts",
  "dist/vue/index.mjs",
  "package.json",
  "src/styles/core/_layout.scss",
  "src/styles/core/_charts.scss",
  "src/styles/elements/_avatar.scss",
  "src/styles/elements/_bar-chart.scss",
  "src/styles/elements/_preupgrade.scss",
  "src/styles/elements/_rating.scss",
  "src/styles/elements/_line-chart.scss",
  "src/styles/elements/_pie-chart.scss",
  "src/styles/elements/_sparkline.scss",
  "src/styles/elements/_gauge.scss",
  "src/styles/elements/_scatter-chart.scss",
  "src/styles/elements/_radar-chart.scss",
  "src/styles/elements/_expansion-panel.scss",
  "src/styles/elements/_stepper.scss",
  "src/styles/index.scss",
];

const SHIPPED_FIELDS = [
  "name",
  "version",
  "type",
  "exports",
  "main",
  "module",
  "types",
  "files",
  "peerDependencies",
  "peerDependenciesMeta",
  "sideEffects",
  "repository",
  "bugs",
  "homepage",
  "license",
  "keywords",
  "description",
  "author",
];

const run = (command, args, cwd) => {
  const result = spawnSync(command, args, { cwd, encoding: "utf8" });
  assert.equal(result.status, 0, `${command} ${args.join(" ")}\n${result.error ?? ""}\n${result.stdout}\n${result.stderr}`);
  return result.stdout;
};

const wildcardValues = (entry, conditions) => {
  const target = typeof conditions === "string" ? conditions : conditions.import;
  const parts = target?.slice(2).split("*");
  assert.equal(parts?.length, 2, `Expected a wildcard runtime target for ${entry}`);
  const [prefix, suffix] = parts;
  // Match runtime files so declaration-only components do not become imports.
  const values = EXPECTED_PATHS
    .filter(path => path.startsWith(prefix) && path.endsWith(suffix))
    .map(path => path.slice(prefix.length, path.length - suffix.length))
    .filter(Boolean);
  assert.ok(values.length, `No packed runtime targets match ${entry}`);
  return values;
};

// Exercise the release tarball consumers receive, outside the source checkout.
const source = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const fixture = mkdtempSync(join(tmpdir(), "material-addons-package-"));
try {
  const packed = releasePack({ root, destination: fixture, log: false });
  assert.deepEqual([...packed.files].sort(), [...EXPECTED_PATHS].sort());

  const modules = join(fixture, "node_modules");
  const addon = join(modules, "material-addons");
  mkdirSync(addon, { recursive: true });
  run("tar", ["-xzf", packed.tarball, "--strip-components=1", "-C", addon], root);
  // The default tree entry must not pull vlist: the virtual entry is the
  // only tree module that may, and it keeps vlist external.
  {
    const read = (path) => readFileSync(join(addon, path), "utf8");
    assert(!read("dist/components/tree/index.mjs").includes("vlist"), "the default tree entry bundles vlist");
    assert(read("dist/components/tree/virtual.mjs").includes("vlist"), "the virtual tree entry lost its vlist import");
  }
  symlinkSync(resolve(root, "node_modules/material"), join(modules, "material"), "junction");
  // The package's one runtime dependency installs with it; the fixture links
  // the copy the checkout tested against
  symlinkSync(resolve(root, "node_modules/vlist"), join(modules, "vlist"), "junction");
  const pkg = JSON.parse(readFileSync(join(addon, "package.json"), "utf8"));
  assert.equal(Object.hasOwn(pkg, "scripts"), false);
  assert.equal(Object.hasOwn(pkg, "devDependencies"), false);
  const expected = { ...source, exports: publishedExports(source.exports, root) };
  for (const field of SHIPPED_FIELDS) {
    assert.deepEqual(pkg[field], expected[field], field);
  }
  // The published peer tracks the tested release with a caret, as the release
  // brief requires: the development dependency may pin, the peer may not.
  assert.equal(pkg.peerDependencies.material, `^${source.devDependencies.material}`);
  // The Svelte entry is a bundler condition first and an import second, as
  // Material's own entry is: a plain import (md3.io's) must resolve it too.
  assert.equal(pkg.exports["./svelte"].svelte, "./dist/svelte/index.js");
  assert.equal(pkg.exports["./svelte"].import, "./dist/svelte/index.js");
  // An open major range would claim a Solid 2 that this package was never
  // tested against; the peer is the tested 1.x.
  assert.equal(pkg.peerDependencies["solid-js"], ">=1.8 <2");

  const specifiers = new Set();
  const adapters = new Map([["./react", "react"], ["./vue", "vue"], ["./solid", "solid-js"]]);
  for (const [entry, conditions] of Object.entries(pkg.exports)) {
    const values = entry.includes("*") ? wildcardValues(entry, conditions) : [""];
    for (const value of values) {
      const paths = typeof conditions === "string" ? [conditions] : Object.values(conditions);
      for (const path of paths) {
        const resolvedPath = path.replace("*", value);
        assert.ok(existsSync(join(addon, resolvedPath)), `Missing export: ${resolvedPath}`);
      }
      if (typeof conditions !== "string" && !adapters.has(entry) && entry !== "./svelte") {
        specifiers.add(entry === "." ? pkg.name : pkg.name + entry.slice(1).replace("*", value));
      }
    }
  }
  run(process.execPath, ["--input-type=module", "-e", `
    import assert from 'node:assert/strict';
    import { createRequire } from 'node:module';
    assert.equal(process.versions.bun, undefined);
    for (const name of ['window', 'document', 'HTMLElement', 'customElements']) {
      assert.equal(typeof globalThis[name], 'undefined', name);
    }
    const { FIRST_FIT, SURFACE_EVENTS, surfaceKit } = await import('material-addons/playground');
    assert.match(FIRST_FIT, /window\.playgroundFirstFit/);
    assert.deepEqual(SURFACE_EVENTS, { OPEN: 'playground:open', STATE: 'playground:state', EDIT: 'playground:edit' });
    assert.equal(typeof surfaceKit, 'function');
    const require = createRequire(import.meta.url);
    for (const specifier of ${JSON.stringify([...specifiers])}) {
      const esm = await import(specifier);
      if (!specifier.includes('/elements/css/')) assert.ok(Object.keys(esm).length, specifier + ' has no exports');
      // ESM only, as material 3: no require condition, so require does not resolve
      assert.throws(() => require(specifier), { code: 'ERR_PACKAGE_PATH_NOT_EXPORTED' }, specifier);
    }
  `], fixture);
  for (const [entry, peer] of adapters) {
    symlinkSync(resolve(root, "node_modules", peer), join(modules, peer), "junction");
    const name = entry === "./vue" ? "MStepper" : "Stepper";
    const child = entry === "./vue" ? "MStep" : "Step";
    const prefix = entry === "./vue" ? "M" : "";
    run(process.execPath, ["--input-type=module", "-e", `
      import assert from 'node:assert/strict';
      const adapter = await import(${JSON.stringify(pkg.name + entry.slice(1))});
      assert.ok(adapter.${name} && adapter.${child});
      assert.ok(adapter.${prefix}Avatar);
      assert.ok(adapter.${prefix}Alert);
      assert.ok(adapter.${prefix}Rating);
      assert.ok(adapter.${prefix}NavigationTabs);
    `], fixture);
  }
  assert.match(readFileSync(join(addon, "dist/react/index.mjs"), "utf8"), /^"use client";/);
  run(process.execPath, ["--conditions=svelte", "--input-type=module", "-e", `
    import assert from 'node:assert/strict';
    assert.match(import.meta.resolve("material-addons/svelte"), new RegExp("dist/svelte/index[.]js$"));
  `], fixture);
  for (const peer of ["react", "vue", "solid-js", "svelte"]) {
    assert.equal(pkg.peerDependenciesMeta[peer]?.optional, true, peer);
  }
  console.log(`Packed ${pkg.name}@${pkg.version}: manifest has no scripts or devDependencies; ${packed.files.length} paths; ${specifiers.size} entry points import as ESM and refuse require.`);
  for (const path of [
    "dist/elements/preupgrade.css",
    "dist/components/avatar/index.mjs",
    "dist/elements/avatar.mjs", "dist/elements/css/avatar.css",
    "dist/components/alert/index.mjs",
    "dist/elements/alert.mjs", "dist/elements/css/alert.css",
    "dist/components/rating/index.mjs",
    "dist/elements/rating.mjs", "dist/elements/css/rating.css",
  ]) {
    const bytes = readFileSync(join(addon, path));
    console.log(`${path}: ${bytes.length} B raw, ${gzipSync(bytes, { level: 9 }).length} B gzip`);
  }
} finally {
  rmSync(fixture, { recursive: true, force: true });
}
