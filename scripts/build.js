import { writeSvelteAdapters } from "./generate-adapters.mjs";
// build.js
import { mkdir, rm } from "fs/promises";
import { existsSync } from "fs";
import { join, dirname, extname } from "path";
import { fileURLToPath } from "url";
import { watch } from "fs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = join(__dirname, "..");
const isWatch = process.argv.includes("--watch");
const isProduction =
  process.argv.includes("--production") ||
  process.env.NODE_ENV === "production";

// Define consistent output paths
const DIST_DIR = join(ROOT_DIR, "dist");
const MJS_OUTPUT = join(DIST_DIR, "index.mjs");
const CSS_OUTPUT = join(DIST_DIR, "styles.css");
const STYLES_ENTRY = join(ROOT_DIR, "src/styles/index.scss");
const PREUPGRADE_CSS = join(DIST_DIR, "elements/preupgrade.css");

// Granular module entry points for tree-shaking
// Adapter bundles import their public element entry instead of duplicating it.
const adapterPlugin = {
  name: "adapter-element-entry",
  setup(build) {
    build.onResolve({ filter: /^(?:\.\.\/)+elements\/(stepper|avatar|alert|rating|navigation-tabs)$/ }, ({ path }) => ({
      path: `material-addons/${path.slice(path.lastIndexOf("elements/"))}`, external: true,
    }));
  },
};

const externalEntry = (filter, path) => ({
  name: "reuse-addon-entry",
  setup(build) { build.onResolve({ filter }, () => ({ path, external: true })); },
});

const MODULES = [
  {
    name: "menubar", entry: "src/components/menubar/index.ts", outDir: "dist/components/menubar",
  },
  {
    name: "navigation menu", entry: "src/components/navigation-menu/index.ts", outDir: "dist/components/navigation-menu",
  },
  {
    name: "fieldset", entry: "src/components/fieldset/index.ts", outDir: "dist/components/fieldset",
  },
  {
    name: "OTP field", entry: "src/components/otp-field/index.ts", outDir: "dist/components/otp-field",
  },
  {
    name: "field wrapper", entry: "src/components/field-wrapper/index.ts", outDir: "dist/components/field-wrapper",
  },
  {
    name: "table", entry: "src/components/table/index.ts", outDir: "dist/components/table",
  },
  {
    name: "popover", entry: "src/components/popover/index.ts", outDir: "dist/components/popover",
  },
  {
    name: "checkbox group", entry: "src/components/checkbox-group/index.ts", outDir: "dist/components/checkbox-group",
  },
  {
    name: "number field", entry: "src/components/number-field/index.ts", outDir: "dist/components/number-field",
  },
  {
    name: "context menu", entry: "src/components/context-menu/index.ts", outDir: "dist/components/context-menu",
  },
  {
    name: "playground", entry: "src/components/playground/index.ts", outDir: "dist/components/playground",
  },
  {
    name: "playground layouts", entry: "src/components/playground/layouts.ts", outDir: "dist/components/playground", basename: "layouts",
  },
  {
    name: "playground schema", entry: "src/components/playground/schema.ts", outDir: "dist/components/playground", basename: "schema",
    plugins: [externalEntry(/^\.\/layouts$/, "./layouts.mjs")],
  },
  {
    name: "navigation tabs", entry: "src/components/navigation-tabs/index.ts", outDir: "dist/components/navigation-tabs",
  },
  {
    name: "navigation tabs element", entry: "src/elements/navigation-tabs.ts", outDir: "dist/elements", basename: "navigation-tabs",
    plugins: [
      externalEntry(/^\.\.\/components\/navigation-tabs$/, "../components/navigation-tabs/index.mjs"),
    ],
  },
  {
    name: "line chart", entry: "src/components/line-chart/index.ts", outDir: "dist/components/line-chart",
    // A chart imports the shared core from its own entry, so the first chart
    // pays the core once and the line bundle carries only its increment.
    plugins: [externalEntry(/^\.\.\/\.\.\/core\/charts$/, "material-addons/charts")],
  },
  {
    name: "line chart element", entry: "src/elements/line-chart.ts", outDir: "dist/elements", basename: "line-chart",
    plugins: [externalEntry(/^\.\.\/components\/line-chart$/, "../components/line-chart/index.mjs")],
  },
  {
    name: "pie chart", entry: "src/components/pie-chart/index.ts", outDir: "dist/components/pie-chart",
    // A chart imports the shared core from its own entry, so the first chart
    // pays the core once and the pie bundle carries only its increment.
    plugins: [externalEntry(/^\.\.\/\.\.\/core\/charts$/, "material-addons/charts")],
  },
  {
    name: "pie chart element", entry: "src/elements/pie-chart.ts", outDir: "dist/elements", basename: "pie-chart",
    plugins: [externalEntry(/^\.\.\/components\/pie-chart$/, "../components/pie-chart/index.mjs")],
  },
  {
    name: "sparkline", entry: "src/components/sparkline/index.ts", outDir: "dist/components/sparkline",
    // A chart imports the shared core from its own entry, so the first chart
    // pays the core once and the sparkline bundle carries only its increment.
    plugins: [externalEntry(/^\.\.\/\.\.\/core\/charts$/, "material-addons/charts")],
  },
  {
    name: "sparkline element", entry: "src/elements/sparkline.ts", outDir: "dist/elements", basename: "sparkline",
    plugins: [externalEntry(/^\.\.\/components\/sparkline$/, "../components/sparkline/index.mjs")],
  },
  {
    name: "gauge", entry: "src/components/gauge/index.ts", outDir: "dist/components/gauge",
    // A chart imports the shared core from its own entry, so the first chart
    // pays the core once and the gauge bundle carries only its increment.
    plugins: [externalEntry(/^\.\.\/\.\.\/core\/charts$/, "material-addons/charts")],
  },
  {
    name: "gauge element", entry: "src/elements/gauge.ts", outDir: "dist/elements", basename: "gauge",
    plugins: [externalEntry(/^\.\.\/components\/gauge$/, "../components/gauge/index.mjs")],
  },
  {
    name: "scatter chart", entry: "src/components/scatter-chart/index.ts", outDir: "dist/components/scatter-chart",
    // A chart imports the shared core from its own entry, so the first chart
    // pays the core once and the scatter bundle carries only its increment.
    plugins: [externalEntry(/^\.\.\/\.\.\/core\/charts$/, "material-addons/charts")],
  },
  {
    name: "scatter chart element", entry: "src/elements/scatter-chart.ts", outDir: "dist/elements", basename: "scatter-chart",
    plugins: [externalEntry(/^\.\.\/components\/scatter-chart$/, "../components/scatter-chart/index.mjs")],
  },
  {
    name: "radar chart", entry: "src/components/radar-chart/index.ts", outDir: "dist/components/radar-chart",
    // A chart imports the shared core from its own entry, so the first chart
    // pays the core once and the radar bundle carries only its increment.
    plugins: [externalEntry(/^\.\.\/\.\.\/core\/charts$/, "material-addons/charts")],
  },
  {
    name: "radar chart element", entry: "src/elements/radar-chart.ts", outDir: "dist/elements", basename: "radar-chart",
    plugins: [externalEntry(/^\.\.\/components\/radar-chart$/, "../components/radar-chart/index.mjs")],
  },
  {
    name: "meter", entry: "src/components/meter/index.ts", outDir: "dist/components/meter",
  },
  {
    name: "meter element", entry: "src/elements/meter.ts", outDir: "dist/elements", basename: "meter",
    plugins: [externalEntry(/^\.\.\/components\/meter$/, "../components/meter/index.mjs")],
  },
  {
    name: "timeline", entry: "src/components/timeline/index.ts", outDir: "dist/components/timeline",
  },
  {
    name: "timeline element", entry: "src/elements/timeline.ts", outDir: "dist/elements", basename: "timeline",
    plugins: [externalEntry(/^\.\.\/components\/timeline$/, "../components/timeline/index.mjs")],
  },
  {
    name: "svelte navigation tabs runtime", entry: "src/adapters/navigation-tabs/svelte.ts", outDir: "dist/svelte", basename: "navigation-tabs-runtime", adapter: true,
  },
  ...["react", "vue", "solid"].map(framework => ({
    name: framework, entry: `src/${framework}/index.ts`, outDir: `dist/${framework}`, adapter: true,
  })),
  { name: "svelte runtime", entry: "src/adapters/svelte.ts", outDir: "dist/svelte", basename: "runtime", adapter: true },
  { name: "svelte avatar runtime", entry: "src/adapters/avatar/svelte.ts", outDir: "dist/svelte", basename: "avatar-runtime", adapter: true },
  { name: "svelte skeleton runtime", entry: "src/adapters/skeleton/svelte.ts", outDir: "dist/svelte", basename: "skeleton-runtime", adapter: true },
  { name: "svelte alert runtime", entry: "src/adapters/alert/svelte.ts", outDir: "dist/svelte", basename: "alert-runtime", adapter: true },
  {
    name: "alert", entry: "src/components/alert/index.ts", outDir: "dist/components/alert",
  },
  {
    name: "alert constants", entry: "src/components/alert/constants.ts", outDir: "dist/components/alert", basename: "constants",
  },
  {
    name: "alert element", entry: "src/elements/alert.ts", outDir: "dist/elements", basename: "alert",
    plugins: [externalEntry(/^\.\.\/components\/alert$/, "../components/alert/index.mjs")],
  },
  { name: "svelte rating runtime", entry: "src/adapters/rating/svelte.ts", outDir: "dist/svelte", basename: "rating-runtime", adapter: true },
  {
    name: "avatar", entry: "src/components/avatar/index.ts", outDir: "dist/components/avatar",
  },
  {
    name: "avatar constants", entry: "src/components/avatar/constants.ts", outDir: "dist/components/avatar", basename: "constants",
  },
  {
    name: "avatar element", entry: "src/elements/avatar.ts", outDir: "dist/elements", basename: "avatar",
    plugins: [externalEntry(/^\.\.\/components\/avatar$/, "../components/avatar/index.mjs")],
  },
  {
    name: "paginator", entry: "src/components/paginator/index.ts", outDir: "dist/components/paginator",
  },
  {
    name: "paginator constants", entry: "src/components/paginator/constants.ts", outDir: "dist/components/paginator", basename: "constants",
  },
  {
    name: "paginator element", entry: "src/elements/paginator.ts", outDir: "dist/elements", basename: "paginator",
    plugins: [externalEntry(/^\.\.\/components\/paginator$/, "../components/paginator/index.mjs")],
  },
  {
    name: "svelte paginator runtime", entry: "src/adapters/paginator/svelte.ts", outDir: "dist/svelte", basename: "paginator-runtime", adapter: true,
  },
  {
    name: "breadcrumb", entry: "src/components/breadcrumb/index.ts", outDir: "dist/components/breadcrumb",
  },
  {
    name: "breadcrumb constants", entry: "src/components/breadcrumb/constants.ts", outDir: "dist/components/breadcrumb", basename: "constants",
  },
  {
    name: "breadcrumb element", entry: "src/elements/breadcrumb.ts", outDir: "dist/elements", basename: "breadcrumb",
    plugins: [externalEntry(/^\.\.\/components\/breadcrumb$/, "../components/breadcrumb/index.mjs")],
  },
  {
    name: "svelte breadcrumb runtime", entry: "src/adapters/breadcrumb/svelte.ts", outDir: "dist/svelte", basename: "breadcrumb-runtime", adapter: true,
  },
  {
    name: "rating", entry: "src/components/rating/index.ts", outDir: "dist/components/rating",
  },
  {
    name: "rating constants", entry: "src/components/rating/constants.ts", outDir: "dist/components/rating", basename: "constants",
  },
  {
    name: "rating element", entry: "src/elements/rating.ts", outDir: "dist/elements", basename: "rating",
    plugins: [externalEntry(/^\.\.\/components\/rating$/, "../components/rating/index.mjs")],
  },
  {
    name: "bar chart", entry: "src/components/bar-chart/index.ts", outDir: "dist/components/bar-chart",
    // A chart imports the shared core from its own entry, so the first chart
    // pays the core once and the bar bundle carries only its increment.
    plugins: [externalEntry(/^\.\.\/\.\.\/core\/charts$/, "material-addons/charts")],
  },
  {
    name: "bar chart element", entry: "src/elements/bar-chart.ts", outDir: "dist/elements", basename: "bar-chart",
    plugins: [externalEntry(/^\.\.\/components\/bar-chart$/, "../components/bar-chart/index.mjs")],
  },
  {
    name: "form constants",
    entry: "src/components/form/constants.ts",
    outDir: "dist/components/form",
    basename: "constants",
  },
  {
    name: "colorpicker constants",
    entry: "src/components/colorpicker/constants.ts",
    outDir: "dist/components/colorpicker",
    basename: "constants",
  },
  {
    name: "expansion panel",
    entry: "src/components/expansion-panel/index.ts",
    outDir: "dist/components/expansion-panel",
  },
  {
    name: "expansion panel constants",
    entry: "src/components/expansion-panel/constants.ts",
    outDir: "dist/components/expansion-panel",
    basename: "constants",
  },
  {
    name: "expansion panel element",
    entry: "src/elements/expansion-panel.ts",
    outDir: "dist/elements",
    basename: "expansion-panel",
    plugins: [{
      name: "reuse-expansion-factories",
      setup(build) {
        build.onResolve({ filter: /^\.\.\/components\/expansion-panel$/ }, () => ({
          path: "../components/expansion-panel/index.mjs", external: true,
        }));
      },
    }],
  },
  {
    name: "layout",
    entry: "src/core/layout/index.ts",
    outDir: "dist/core/layout",
    plugins: [{
      // The skeleton creator map is one instance: the layout module imports
      // the public component subpath instead of bundling its own copy, so a
      // registration the consumer made reaches the layout's placeholders.
      name: "skeleton-map-entry",
      setup(build) {
        build.onResolve({ filter: /^\.\.\/\.\.\/components\/skeleton$/ }, () => ({
          path: "material-addons/components/skeleton", external: true,
        }));
      },
    }],
  },
  {
    name: "gestures",
    entry: "src/core/gestures/index.ts",
    outDir: "dist/core/gestures",
  },
  {
    name: "charts",
    entry: "src/core/charts/index.ts",
    outDir: "dist/core/charts",
  },
  {
    name: "components",
    entry: "src/components/index.ts",
    outDir: "dist/components",
  },
  {
    name: "tree constants",
    entry: "src/components/tree/constants.ts",
    outDir: "dist/components/tree",
    basename: "constants",
  },
  {
    name: "tree component",
    entry: "src/components/tree/index.ts",
    outDir: "dist/components/tree",
    basename: "index",
  },
  {
    name: "tree virtual",
    entry: "src/components/tree/virtual.ts",
    outDir: "dist/components/tree",
    basename: "virtual",
    // The ONLY tree module that may touch vlist; the default entry's
    // graph stays vlist-free (asserted by the package check).
    plugins: [{
      name: "tree-vlist-external",
      setup(build) {
        build.onResolve({ filter: /^vlist(\/|$)/ }, (args) => ({ path: args.path, external: true }));
      },
    }],
  },
  {
    name: "tree element",
    entry: "src/elements/tree.ts",
    outDir: "dist/elements",
    basename: "tree",
  },
  {
    name: "skeleton constants",
    entry: "src/components/skeleton/constants.ts",
    outDir: "dist/components/skeleton",
    basename: "constants",
  },
  {
    name: "skeleton component",
    entry: "src/components/skeleton/index.ts",
    outDir: "dist/components/skeleton",
    basename: "index",
  },
  {
    name: "skeleton element",
    entry: "src/elements/skeleton.ts",
    outDir: "dist/elements",
    basename: "skeleton",
  },
  {
    name: "data grid constants",
    entry: "src/components/data-grid/constants.ts",
    outDir: "dist/components/data-grid",
    basename: "constants",
  },
  {
    name: "data grid component",
    entry: "src/components/data-grid/index.ts",
    outDir: "dist/components/data-grid",
    basename: "index",
  },
  {
    name: "stepper constants",
    entry: "src/components/stepper/constants.ts",
    outDir: "dist/components/stepper",
    basename: "constants",
  },
  {
    name: "stepper component",
    entry: "src/components/stepper/index.ts",
    outDir: "dist/components/stepper",
    basename: "index",
  },
  {
    name: "elements",
    entry: "src/elements/index.ts",
    outDir: "dist/elements",
    basename: "index",
    plugins: [
      externalEntry(/^\.\/avatar$/, "./avatar.mjs"),
      externalEntry(/^\.\/alert$/, "./alert.mjs"),
      externalEntry(/^\.\/rating$/, "./rating.mjs"),
      externalEntry(/^\.\/navigation-tabs$/, "./navigation-tabs.mjs"),
    ],
  },
];

// Log build mode
console.log(`Building in ${isProduction ? "PRODUCTION" : "DEVELOPMENT"} mode`);

const buildStyles = async () => {
  console.log("┌─────────────────────────────────────────");
  console.log("│ SCSS Build");
  console.log("│ Mode:", isProduction ? "PRODUCTION" : "DEVELOPMENT");
  console.log("└─────────────────────────────────────────");

  try {
    // Check if source file exists
    if (!existsSync(STYLES_ENTRY)) {
      console.log("⚠️ No SCSS entry found at", STYLES_ENTRY);
      return true; // Not an error, just no styles to build
    }

    // Build sass arguments
    const sassArgs = [
      "sass",
      `${STYLES_ENTRY}:${CSS_OUTPUT}`,
      `${join(ROOT_DIR, "src/styles/elements/_preupgrade.scss")}:${PREUPGRADE_CSS}`,
      isProduction ? "--style=compressed" : "--style=expanded",
      // material's abstracts are used by @use "material/src/styles/…"; it publishes
      // src/styles for exactly this. Without a load path sass would only find
      // them through a sibling checkout on disk, which is how this build came
      // to work on a developer's machine and nowhere else.
      "--load-path=node_modules",
    ];

    // Add source map in development
    if (!isProduction) {
      sassArgs.push("--source-map");
    } else {
      sassArgs.push("--no-source-map");
    }

    const sassProcess = Bun.spawn(["npx", ...sassArgs], {
      cwd: ROOT_DIR,
      stdio: ["inherit", "pipe", "pipe"],
    });

    const stdout = await new Response(sassProcess.stdout).text();
    const stderr = await new Response(sassProcess.stderr).text();
    const exitCode = await sassProcess.exited;

    if (exitCode !== 0) {
      console.error("❌ SCSS build failed");
      if (stdout.trim()) console.error("STDOUT:", stdout);
      if (stderr.trim()) console.error("STDERR:", stderr);
      return false;
    }

    // Get file size
    const cssSize = existsSync(CSS_OUTPUT)
      ? (await Bun.file(CSS_OUTPUT).size) / 1024
      : 0;

    await Bun.write(join(DIST_DIR, "components/playground/playground.css"), Bun.file(
      join(ROOT_DIR, "src/components/playground/playground.css"),
    ));

    console.log("✓ SCSS build successful");
    console.log(`  CSS bundle: ${cssSize.toFixed(2)} KB`);

    return await buildElementStyles();
  } catch (error) {
    console.error("❌ SCSS build error:", error.message);

    // Check if sass is available
    try {
      const checkSass = Bun.spawn(["npx", "sass", "--version"], {
        stdio: ["inherit", "pipe", "pipe"],
      });
      const versionExitCode = await checkSass.exited;

      if (versionExitCode !== 0) {
        console.error("💡 Sass compiler not found. Install it with:");
        console.error("   npm install -D sass");
        console.error("   or");
        console.error("   bun add -D sass");
      }
    } catch {
      console.error("💡 Sass compiler not found. Install it with:");
      console.error("   npm install -D sass");
      console.error("   or");
      console.error("   bun add -D sass");
    }

    return false;
  }
};

/**
 * The stepper's shadow-root CSS, as the module that registers it.
 *
 * A shadow root does not inherit the document's stylesheets, so an element's
 * own sheet ships as JS that hands the text to `material`'s style registry,
 * the way `material/elements/css/<name>` does. The same text is written as a
 * plain stylesheet for a page that links its shadow CSS instead.
 */
const buildElementStyles = async () => {
  const dir = join(DIST_DIR, "elements/css");
  await mkdir(dir, { recursive: true });
  for (const name of ["stepper", "expansion-panel", "avatar", "skeleton", "paginator", "breadcrumb", "alert", "rating", "tree", "navigation-tabs", "bar-chart", "line-chart", "pie-chart", "sparkline", "gauge", "scatter-chart", "radar-chart", "meter", "timeline"]) {
    // Charts compose the shared chart core and the other element-only
    // components carry their own rules; their shadow sheet is the elements
    // entry that imports both.
    const source = name === "bar-chart" || name === "line-chart" || name === "pie-chart" || name === "sparkline" || name === "gauge" || name === "scatter-chart" || name === "radar-chart" || name === "meter" || name === "timeline"
      ? `src/styles/elements/_${name}.scss`
      : `src/styles/components/_${name}.scss`;
    const result = Bun.spawn(
      ["npx", "sass", source, "--style=compressed", "--no-source-map", "--load-path=node_modules"],
      { cwd: ROOT_DIR, stdio: ["inherit", "pipe", "pipe"] },
    );
    const [css, stderr] = await Promise.all([
      new Response(result.stdout).text(), new Response(result.stderr).text(),
    ]);
    if ((await result.exited) !== 0) {
      console.error(`Element stylesheet build failed: ${name}`, stderr);
      return false;
    }
    await Bun.write(join(dir, `${name}.css`), css);
    const peerStyle = name === "avatar" ? 'import "material/elements/css/badge";\n' : "";
    await Bun.write(join(dir, `${name}.js`),
      'import "material/elements/css/ripple";\n' + peerStyle +
      'import { registerStyles } from "material/elements";\n' +
      `registerStyles({ ${JSON.stringify(name)}: ${JSON.stringify(css)} });\n`,
    );
    await Bun.write(join(dir, `${name}.d.ts`), "export {};\n");
    console.log(`  Element stylesheet ${name}: ${(css.length / 1024).toFixed(2)} KB`);
  }
  // The named subpath the docs use re-exports the elements entry; keeping it a
  // file of its own lets a bundler resolve the subpath without the shim being
  // a second copy of the code.
  await Bun.write(
    join(DIST_DIR, "elements/stepper.mjs"),
    'export { stepperElement, stepDeclaration, defineStepper, stepperElementEventNames } from "./index.mjs";\n',
  );
  return true;
};

const buildModule = async (module) => {
  const entryPath = join(ROOT_DIR, module.entry);
  const outDir = join(ROOT_DIR, module.outDir);
  const basename = module.basename ?? "index";

  // Skip if entry doesn't exist
  if (!existsSync(entryPath)) {
    console.log(`  ⚠️ Skipping ${module.name}: entry not found`);
    return true;
  }

  await mkdir(outDir, { recursive: true });

  // Build ESM version
  const esmResult = await Bun.build({
    entrypoints: [entryPath],
    outdir: outDir,
    minify: isProduction,
    sourcemap: isProduction ? "none" : "inline",
    format: "esm",
    target: "node",
    naming: {
      entry: `${basename}.mjs`,
    },
    external: module.adapter ? ["material", "material-addons", "react", "vue", "solid-js", "svelte"] : ["material", "vlist"],
    plugins: module.adapter ? [adapterPlugin] : module.plugins,
    banner: module.name === "react" ? '"use client";' : undefined,
  });

  if (!esmResult.success) {
    console.error(`  ❌ ${module.name} build failed`);
    return false;
  }

  const esmSize = (await Bun.file(join(outDir, `${basename}.mjs`)).size) / 1024;
  console.log(`  ✓ ${module.name}: ESM ${esmSize.toFixed(1)}KB`);

  return true;
};

const buildApp = async () => {
  try {
    console.log("┌─────────────────────────────────────────");
    console.log("│ JavaScript Build");
    console.log("│ Mode:", isProduction ? "PRODUCTION" : "DEVELOPMENT");
    console.log("│ Minify:", isProduction ? "Yes" : "No");
    console.log("│ Sourcemaps:", isProduction ? "No" : "Yes (inline)");
    console.log("└─────────────────────────────────────────");

    // Create dist directory if it doesn't exist
    await mkdir(DIST_DIR, { recursive: true });

    // ESM only, as material 3 (its subpaths have no require condition)
    // Build ESM version
    const esmResult = await Bun.build({
      entrypoints: [join(ROOT_DIR, "src/index.ts")],
      outdir: DIST_DIR,
      minify: isProduction,
      sourcemap: isProduction ? "none" : "inline",
      format: "esm",
      target: "node",
      naming: {
        entry: "index.mjs",
      },
      external: ["material", "vlist"],
    });

    if (!esmResult.success) {
      console.error("❌ JavaScript build failed");
      console.error(esmResult.logs);
      return false;
    }

    console.log("✓ Main bundle built");
    console.log(
      `  ESM bundle: ${((await Bun.file(MJS_OUTPUT).size) / 1024).toFixed(
        2,
      )} KB`,
    );

    // Build granular modules
    console.log("Building granular modules...");
    for (const module of MODULES) {
      const success = await buildModule(module);
      if (!success) {
        console.error(`❌ Module ${module.name} build failed`);
        return false;
      }
    }
    console.log("✓ All granular modules built");

    // Generate type definitions with better error handling
    console.log("Generating TypeScript declarations...");

    try {
      const tscProcess = Bun.spawn(
        ["tsc", "--emitDeclarationOnly", "--outDir", DIST_DIR],
        {
          cwd: ROOT_DIR,
          stdio: ["inherit", "pipe", "pipe"],
        },
      );

      // Capture stdout and stderr
      const stdout = await new Response(tscProcess.stdout).text();
      const stderr = await new Response(tscProcess.stderr).text();

      const tscExitCode = await tscProcess.exited;

      if (tscExitCode !== 0) {
        console.warn(
          "⚠️ TypeScript declaration generation failed",
        );
        if (stdout.trim()) {
          console.warn(
            "STDOUT:",
            stdout.slice(0, 500) + (stdout.length > 500 ? "..." : ""),
          );
        }
        if (stderr.trim()) {
          console.warn(
            "STDERR:",
            stderr.slice(0, 500) + (stderr.length > 500 ? "..." : ""),
          );
        }

        // Check if tsc is available
        const whichResult = Bun.spawn(["which", "tsc"], {
          stdio: ["inherit", "pipe", "pipe"],
        });
        const tscPath = await new Response(whichResult.stdout).text();
        if (!tscPath.trim()) {
          console.error(
            "💡 TypeScript compiler (tsc) not found. Install it with:",
          );
          console.error("   npm install -g typescript");
          console.error("   or");
          console.error("   bun add -g typescript");
        }

        // Published entry points require declarations.
        return false;
      }

      console.log("✓ TypeScript declarations generated");
      if (stdout.trim()) {
        console.log("TSC output:", stdout);
      }

      return true;
    } catch (tscError) {
      console.warn("⚠️ Error running TypeScript compiler:", tscError.message);

      // Check if TypeScript is installed
      try {
        const checkTsc = Bun.spawn(["tsc", "--version"], {
          stdio: ["inherit", "pipe", "pipe"],
        });
        const versionOutput = await new Response(checkTsc.stdout).text();
        const versionExitCode = await checkTsc.exited;

        if (versionExitCode === 0) {
          console.log("TypeScript version:", versionOutput.trim());
        } else {
          console.warn(
            "💡 TypeScript compiler not properly installed. Install with:",
          );
          console.warn("   npm install -g typescript");
          console.warn("   or");
          console.warn("   bun add -g typescript");
        }
      } catch (versionError) {
        console.warn("💡 TypeScript compiler not found. Install it with:");
        console.warn("   npm install -g typescript");
        console.warn("   or");
        console.warn("   bun add -g typescript");
      }

      // Published entry points require declarations.
      return false;
    }
  } catch (error) {
    console.error("❌ JavaScript build error:", error);
    console.error(error.stack);
    return false;
  }
};

const buildAll = async () => {
  await writeSvelteAdapters(join(DIST_DIR, "svelte"));
  const jsSuccess = await buildApp();
  const cssSuccess = await buildStyles();
  return jsSuccess && cssSuccess;
};

const build = async () => {
  try {
    const startTime = Date.now();

    console.log("┌───────────────────────────────────────────────");
    console.log("│ 🚀 MTRL-Addons Build Process");
    console.log("│ Mode:", isProduction ? "🏭 PRODUCTION" : "🔧 DEVELOPMENT");
    console.log("│ Watch:", isWatch ? "✓ Enabled" : "✗ Disabled");
    console.log("└───────────────────────────────────────────────");
    console.log("");

    // Drop stale bundles and source maps before a complete build.
    await rm(DIST_DIR, { recursive: true, force: true });
    // Create output directory
    await mkdir(DIST_DIR, { recursive: true });

    // Build JavaScript and CSS
    const buildSuccess = await buildAll();

    const buildTime = ((Date.now() - startTime) / 1000).toFixed(2);

    if (isWatch && !isProduction) {
      console.log("");
      console.log("┌───────────────────────────────────────────────");
      console.log("│ 👀 Watching for changes...");
      console.log("└───────────────────────────────────────────────");

      // Watch src directory for changes
      const srcDir = join(ROOT_DIR, "src");
      let debounceTimer = null;
      let isBuilding = false;

      const rebuild = async (changedFile) => {
        if (isBuilding) return;
        isBuilding = true;

        const ext = changedFile ? extname(changedFile) : "";
        const isStyleChange = [".scss", ".css"].includes(ext);
        const isJsChange = [".ts", ".tsx"].includes(ext);

        console.log("");
        console.log("┌───────────────────────────────────────────────");
        console.log(
          `│ 🔄 Change detected${changedFile ? ` (${changedFile})` : ""}, rebuilding...`,
        );
        console.log("└───────────────────────────────────────────────");

        const rebuildStart = Date.now();
        let success;

        // Selective rebuild based on file type
        if (isStyleChange) {
          success = await buildStyles();
        } else if (isJsChange) {
          success = await buildApp();
        } else {
          success = await buildAll();
        }

        const rebuildTime = ((Date.now() - rebuildStart) / 1000).toFixed(2);

        console.log("");
        console.log(
          `│ ${success ? "✅" : "⚠️"} Rebuild completed in ${rebuildTime}s`,
        );
        console.log("│ 👀 Watching for changes...");
        console.log("└───────────────────────────────────────────────");

        isBuilding = false;
      };

      const watchHandler = (eventType, filename) => {
        if (!filename) return;

        // Only watch .ts, .tsx, .scss and .css files
        const ext = extname(filename);
        if (![".ts", ".tsx", ".scss", ".css"].includes(ext)) return;

        // Debounce rapid changes
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          rebuild(filename);
        }, 100);
      };

      // Watch recursively using fs.watch
      const watchDir = (dir) => {
        watch(dir, { recursive: true }, watchHandler);
      };

      watchDir(srcDir);
      console.log(`│ Watching: ${srcDir}`);

      // Keep process alive
      process.on("SIGINT", () => {
        console.log("\n│ 👋 Stopping watch mode...");
        process.exit(0);
      });
    } else {
      console.log("");
      console.log("┌───────────────────────────────────────────────");
      console.log(`│ ✅ Build completed in ${buildTime}s`);
      if (!buildSuccess) {
        console.log("│ ⚠️ Build completed with some errors");
      }
      console.log("└───────────────────────────────────────────────");

      // Only exit with error code in non-watch mode if there were failures
      if (!isWatch && !buildSuccess) {
        process.exit(1);
      }
    }
  } catch (error) {
    console.error("❌ Build failed with error:", error);
    process.exit(1);
  }
};

build();
