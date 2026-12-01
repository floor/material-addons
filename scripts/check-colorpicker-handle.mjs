import assert from "node:assert/strict";
import { resolve } from "node:path";
import { chromium, firefox, webkit } from "playwright";
import * as sass from "sass";

const root = resolve(import.meta.dirname, "..");

const css = sass.compileString('@use "src/styles/components/colorpicker";', {
  loadPaths: [root, resolve(root, "node_modules")],
  style: "compressed",
  logger: sass.Logger.silent,
}).css;

const build = await Bun.build({
  entrypoints: ["colorpicker-handle-fixture.ts"],
  target: "browser",
  format: "iife",
  plugins: [{
    name: "colorpicker-handle-fixture",
    setup(plugin) {
      plugin.onResolve({ filter: /^colorpicker-handle-fixture\.ts$/ }, () => ({
        path: resolve(root, "colorpicker-handle-fixture.ts"),
      }));
      plugin.onLoad({ filter: /colorpicker-handle-fixture\.ts$/ }, () => ({
        contents: `
import createColorPicker from "./src/components/colorpicker/colorpicker";
window.createColorPicker = createColorPicker;
`,
        loader: "ts",
      }));
    },
  }],
});
assert(build.success, String(build.logs));
const js = await build.outputs[0].text();

const rows = [];
const failures = [];

for (const engine of [chromium, firefox, webkit]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 1000, height: 800 },
      reducedMotion: "reduce",
    });
    await page.setContent(`<!doctype html><html><head><style>${css}</style></head><body></body></html>`);
    await page.addScriptTag({ content: js });

    const results = await page.evaluate(async () => {
      const create = window.createColorPicker;
      const VALUE = "#33cccc"; // HSV(180, 75, 80) -> area (75%, 20%), hue (50%)
      const OPACITY = 0.5;     // opacity (50%)

      const measure = (rootEl) => {
        const area = rootEl.querySelector(".mtrl-colorpicker__area");
        const areaHandle = rootEl.querySelector(".mtrl-colorpicker__area-handle");
        const hue = rootEl.querySelector(".mtrl-colorpicker__hue");
        const hueHandle = rootEl.querySelector(".mtrl-colorpicker__hue-handle");
        const opacity = rootEl.querySelector(".mtrl-colorpicker__opacity");
        const opacityHandle = rootEl.querySelector(".mtrl-colorpicker__opacity-handle");

        const relCenter = (track, handle) => {
          const tRect = track.getBoundingClientRect();
          const hRect = handle.getBoundingClientRect();
          const cx = hRect.left + hRect.width / 2 - tRect.left;
          const cy = hRect.top + hRect.height / 2 - tRect.top;
          return {
            x: Math.round(cx * 100) / 100,
            y: Math.round(cy * 100) / 100,
            w: Math.round(tRect.width * 100) / 100,
            h: Math.round(tRect.height * 100) / 100,
            pctX: tRect.width ? Math.round((cx / tRect.width) * 1000) / 10 : 0,
            pctY: tRect.height ? Math.round((cy / tRect.height) * 1000) / 10 : 0,
            styleLeft: handle.style.left,
            styleTop: handle.style.top,
          };
        };

        return {
          area: relCenter(area, areaHandle),
          hue: relCenter(hue, hueHandle),
          opacity: relCenter(opacity, opacityHandle),
        };
      };

      const cases = [];

      // 1. Plain append (inline)
      {
        const host = document.createElement("div");
        document.body.appendChild(host);
        const picker = create({
          value: VALUE,
          opacity: OPACITY,
          showOpacity: true,
          showInput: false,
          showSwatches: false,
        });
        host.appendChild(picker.element);
        cases.push({ scenario: "inline-append", ...measure(picker.element) });
        picker.destroy();
        host.remove();
      }

      // 2. display:none dialog shown later
      {
        const dialog = document.createElement("div");
        dialog.setAttribute("role", "dialog");
        dialog.style.display = "none";
        document.body.appendChild(dialog);
        const picker = create({
          value: VALUE,
          opacity: OPACITY,
          showOpacity: true,
          showInput: false,
          showSwatches: false,
        });
        dialog.appendChild(picker.element);
        picker.setValue(VALUE);
        dialog.style.display = "block";
        cases.push({ scenario: "hidden-dialog-shown", ...measure(picker.element) });
        picker.destroy();
        dialog.remove();
      }

      // 3. Resize after mount and setValue
      {
        const host = document.createElement("div");
        document.body.appendChild(host);
        const picker = create({
          value: VALUE,
          opacity: OPACITY,
          showOpacity: true,
          showInput: false,
          showSwatches: false,
        });
        host.appendChild(picker.element);
        picker.setValue(VALUE);
        picker.element.style.width = "360px";
        const area = picker.element.querySelector(".mtrl-colorpicker__area");
        area.style.height = "200px";
        cases.push({ scenario: "resize", ...measure(picker.element) });
        picker.destroy();
        host.remove();
      }

      // 4. RTL plain append
      {
        const host = document.createElement("div");
        host.dir = "rtl";
        document.body.appendChild(host);
        const picker = create({
          value: VALUE,
          opacity: OPACITY,
          showOpacity: true,
          showInput: false,
          showSwatches: false,
        });
        host.appendChild(picker.element);
        cases.push({ scenario: "rtl-append", ...measure(picker.element) });
        picker.destroy();
        host.remove();
      }

      // 5. Popover: inline picker inside a closed [popover] shown later + dropdown variant opened on a 360px trigger
      {
        const pop = document.createElement("div");
        pop.setAttribute("popover", "manual");
        document.body.appendChild(pop);
        const picker = create({
          value: VALUE,
          opacity: OPACITY,
          showOpacity: true,
          showInput: false,
          showSwatches: false,
        });
        pop.appendChild(picker.element);
        pop.showPopover();
        cases.push({ scenario: "popover-inline", ...measure(picker.element) });
        pop.hidePopover();
        picker.destroy();
        pop.remove();
      }

      {
        const trigger = document.createElement("button");
        trigger.style.width = "360px";
        trigger.style.height = "36px";
        document.body.appendChild(trigger);
        const picker = create({
          variant: "dropdown",
          trigger,
          value: VALUE,
          opacity: OPACITY,
          showOpacity: true,
          showInput: false,
          showSwatches: false,
        });
        picker.open();
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        cases.push({ scenario: "popover-dropdown", ...measure(picker.element) });
        picker.close();
        picker.destroy();
        trigger.remove();
      }

      return cases;
    });

    for (const c of results) {
      const okArea = Math.abs(c.area.pctX - 75) <= 0.5 && Math.abs(c.area.pctY - 20) <= 0.5;
      const okHue = Math.abs(c.hue.pctX - 50) <= 0.5;
      const okOpacity = Math.abs(c.opacity.pctX - 50) <= 0.5;
      const pass = okArea && okHue && okOpacity;
      rows.push({
        engine: engine.name(),
        scenario: c.scenario,
        area: `${c.area.x},${c.area.y} (${c.area.pctX}%,${c.area.pctY}%) [${c.area.styleLeft},${c.area.styleTop}]`,
        expectedArea: `${c.area.w * 0.75},${c.area.h * 0.2} (75%,20%)`,
        hue: `${c.hue.x} (${c.hue.pctX}%)`,
        opacity: `${c.opacity.x} (${c.opacity.pctX}%)`,
        pass,
      });
      if (!pass) {
        failures.push(
          `${engine.name()} ${c.scenario}: area=${c.area.x},${c.area.y} (${c.area.pctX}%,${c.area.pctY}%) expected 75%,20%; hue=${c.hue.pctX}% opacity=${c.opacity.pctX}%`,
        );
      }
    }
  } finally {
    await browser.close();
  }
}

console.table(rows);
if (failures.length > 0) {
  console.error("FAILURES:\n" + failures.join("\n"));
  process.exit(1);
}
console.log(`All ${rows.length} colorpicker handle checks passed across Chromium, Firefox, and WebKit.`);
