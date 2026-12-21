// Three-engine accessibility-tree and RTL check for createForm:
// verifies accessible names of composed core fields and controls, scroll
// indicator toggling, disable overlay without field:change, and RTL layout
// across Chromium, Firefox, and WebKit.
//
//   bun scripts/check-form.mjs
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { chromium, firefox, webkit } from "playwright";
import * as sass from "sass";

const root = resolve(import.meta.dirname, "..");

const css = sass.compileString(
  '@use "material/src/styles/themes/baseline"; @use "src/styles/components/form";',
  {
    loadPaths: [root, resolve(root, "node_modules")],
    style: "compressed",
    logger: sass.Logger.silent,
  },
).css;

const build = await Bun.build({
  entrypoints: ["form-check-fixture.ts"],
  target: "browser",
  format: "iife",
  plugins: [
    {
      name: "form-check-fixture",
      setup(plugin) {
        plugin.onResolve({ filter: /^form-check-fixture\.ts$/ }, () => ({
          path: resolve(root, "form-check-fixture.ts"),
        }));
        plugin.onLoad({ filter: /form-check-fixture\.ts$/ }, () => ({
          contents: `
import { createForm } from "./src/components/form";
import { createTextField } from "material/components/text-field";
import { createSwitch } from "material/components/switch";
import { createButton } from "material/components/button";
window.formFixture = { createForm, createTextField, createSwitch, createButton };
`,
          loader: "ts",
        }));
      },
    },
  ],
});
assert(build.success, String(build.logs));
const js = await build.outputs[0].text();

const failures = [];

for (const engine of [chromium, firefox, webkit]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 800, height: 600 },
      reducedMotion: "reduce",
    });
    page.on("pageerror", (error) => {
      failures.push(`${engine.name()} pageerror: ${error.message}`);
    });
    await page.setContent(`<!doctype html><html data-theme="baseline"><head><style>${css}</style></head><body></body></html>`);
    await page.addScriptTag({ content: js });

    for (const dir of ["ltr", "rtl"]) {
      const state = await page.evaluate((direction) => {
        document.documentElement.dir = direction;
        document.body.innerHTML = "";
        const host = document.createElement("div");
        host.id = "form-host";
        host.style.width = "360px";
        host.style.height = "180px";
        document.body.appendChild(host);

        const { createForm, createTextField, createSwitch, createButton } = window.formFixture;
        let fieldChanges = 0;
        const form = createForm({
          class: "check-form",
          layout: [
            ["div", { class: "mtrl-head", text: direction === "rtl" ? "الحساب" : "Account" }],
            [
              "div",
              { class: "mtrl-body" },
              [createTextField, "info.username", { label: direction === "rtl" ? "اسم المستخدم" : "Username" }],
              [createSwitch, "info.enabled", { label: direction === "rtl" ? "مفعل" : "Enabled" }],
              ["div", { style: "height: 300px;" }],
            ],
            [
              "div",
              { class: "mtrl-foot" },
              [createButton, "submit", { text: direction === "rtl" ? "حفظ" : "Save" }],
              [createButton, "cancel", { text: direction === "rtl" ? "إلغاء" : "Cancel" }],
            ],
          ],
          on: {
            "field:change": () => { fieldChanges += 1; },
          },
        });
        host.appendChild(form.element);
        window.activeForm = form;

        const body = form.element.querySelector(".mtrl-body");
        body.style.maxHeight = "80px";
        body.scrollTop = 40;
        body.dispatchEvent(new Event("scroll"));
        const scrolled = form.element.classList.contains("mtrl-form--scrolled");

        const beforeDisable = fieldChanges;
        form.disable();
        const hasOverlay = Boolean(form.element.querySelector(".mtrl-form-disabled-overlay"));
        const hasDisabledClass = form.element.classList.contains("mtrl-form--disabled");
        form.enable();
        const disableFiredChange = fieldChanges - beforeDisable;

        return { scrolled, hasOverlay, hasDisabledClass, disableFiredChange };
      }, dir);

      const snap = await page.locator("#form-host .mtrl-form").ariaSnapshot();
      const expectedUser = dir === "rtl" ? "اسم المستخدم" : "Username";
      const expectedSwitch = dir === "rtl" ? "مفعل" : "Enabled";
      const expectedSave = dir === "rtl" ? "حفظ" : "Save";
      const expectedCancel = dir === "rtl" ? "إلغاء" : "Cancel";

      if (
        !snap.includes(expectedUser) ||
        !snap.includes(expectedSwitch) ||
        !snap.includes(expectedSave) ||
        !snap.includes(expectedCancel)
      ) {
        failures.push(`${engine.name()} ${dir} ariaSnapshot missing accessible names:\n${snap}`);
      }
      if (!state.scrolled || !state.hasOverlay || !state.hasDisabledClass || state.disableFiredChange !== 0) {
        failures.push(`${engine.name()} ${dir} state check failed: ${JSON.stringify(state)}`);
      }

      await page.evaluate(() => {
        window.activeForm?.destroy();
        document.getElementById("form-host")?.remove();
      });
    }
  } finally {
    await browser.close();
  }
}

if (failures.length > 0) {
  console.error("FAILURES:\n" + failures.join("\n"));
  process.exit(1);
}
console.log("Form passes 3-engine accessible names, scroll indicator, disable overlay, and RTL checks across Chromium, Firefox, and WebKit.");
