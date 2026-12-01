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
const dragRows = [];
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

    const { results, drags } = await page.evaluate(async () => {
      const create = window.createColorPicker;
      const VALUE = "#33cccc"; // HSV(180, 75, 80) -> area (75%, 20%), hue (50%)
      const OPACITY = 0.5;     // opacity (50%)

      const measure = (rootEl) => {
        const area = rootEl.querySelector(".mtrl-colorpicker__area-gradient");
        const areaHandle = rootEl.querySelector(".mtrl-colorpicker__area-handle");
        const hue = rootEl.querySelector(".mtrl-colorpicker__hue-slider");
        const hueHandle = rootEl.querySelector(".mtrl-colorpicker__hue-handle");
        const opacity = rootEl.querySelector(".mtrl-colorpicker__opacity-track");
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

      // 6. Bordered area (280x160 outer, 252x138 gradient) & bordered hue/opacity bars: drag to visible corners/ends
      const dragCases = [];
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

        const area = picker.element.querySelector(".mtrl-colorpicker__area");
        const gradient = picker.element.querySelector(".mtrl-colorpicker__area-gradient");
        const areaHandle = picker.element.querySelector(".mtrl-colorpicker__area-handle");
        area.style.boxSizing = "border-box";
        area.style.borderStyle = "solid";
        area.style.borderWidth = "11px 14px"; // 280x160 outer -> 252x138 gradient

        const hue = picker.element.querySelector(".mtrl-colorpicker__hue");
        const hueTrack = picker.element.querySelector(".mtrl-colorpicker__hue-slider");
        const hueHandle = picker.element.querySelector(".mtrl-colorpicker__hue-handle");
        hue.style.boxSizing = "border-box";
        hue.style.borderStyle = "solid";
        hue.style.borderWidth = "2px 14px"; // 280x20 outer -> 252x16 track

        const opacity = picker.element.querySelector(".mtrl-colorpicker__opacity");
        const opacityTrack = picker.element.querySelector(".mtrl-colorpicker__opacity-track");
        const opacityHandle = picker.element.querySelector(".mtrl-colorpicker__opacity-handle");
        opacity.style.boxSizing = "border-box";
        opacity.style.borderStyle = "solid";
        opacity.style.borderWidth = "2px 14px"; // 280x12 outer -> 252x8 track

        const gRect = gradient.getBoundingClientRect();
        const corners = [
          { name: "area-top-left", x: gRect.left, y: gRect.top, expS: 0, expV: 100 },
          { name: "area-top-right", x: gRect.right, y: gRect.top, expS: 100, expV: 100 },
          { name: "area-bottom-right", x: gRect.right, y: gRect.bottom, expS: 100, expV: 0 },
          { name: "area-bottom-left", x: gRect.left, y: gRect.bottom, expS: 0, expV: 0 },
        ];

        for (const c of corners) {
          area.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, clientX: gRect.left + gRect.width / 2, clientY: gRect.top + gRect.height / 2 }));
          document.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: c.x, clientY: c.y }));
          document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, clientX: c.x, clientY: c.y }));
          const hsv = picker.getHSV();
          const hRect = areaHandle.getBoundingClientRect();
          const cx = hRect.left + hRect.width / 2;
          const cy = hRect.top + hRect.height / 2;
          const dist = Math.round(Math.hypot(cx - c.x, cy - c.y) * 100) / 100;
          dragCases.push({
            target: c.name,
            reported: `S${hsv.s}/V${hsv.v}`,
            expected: `S${c.expS}/V${c.expV}`,
            offsetPx: dist,
            pass: hsv.s === c.expS && hsv.v === c.expV && dist <= 0.5,
          });
        }

        const hRect = hueTrack.getBoundingClientRect();
        for (const hCase of [
          { name: "hue-start", x: hRect.left, expH: 0 },
          { name: "hue-end", x: hRect.right, expH: 360 },
        ]) {
          hue.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 1, clientX: hRect.left + hRect.width / 2 }));
          hue.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerId: 1, clientX: hCase.x }));
          hue.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 1, clientX: hCase.x }));
          const hsv = picker.getHSV();
          const knob = hueHandle.getBoundingClientRect();
          const cx = knob.left + knob.width / 2;
          const dist = Math.round(Math.abs(cx - hCase.x) * 100) / 100;
          dragCases.push({
            target: hCase.name,
            reported: `H${hsv.h}`,
            expected: `H${hCase.expH}`,
            offsetPx: dist,
            pass: hsv.h === hCase.expH && dist <= 0.5,
          });
        }

        const oRect = opacityTrack.getBoundingClientRect();
        for (const oCase of [
          { name: "opacity-start", x: oRect.left, expO: 0 },
          { name: "opacity-end", x: oRect.right, expO: 1 },
        ]) {
          opacity.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 1, clientX: oRect.left + oRect.width / 2 }));
          opacity.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerId: 1, clientX: oCase.x }));
          opacity.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 1, clientX: oCase.x }));
          const op = picker.getOpacity();
          const knob = opacityHandle.getBoundingClientRect();
          const cx = knob.left + knob.width / 2;
          const dist = Math.round(Math.abs(cx - oCase.x) * 100) / 100;
          dragCases.push({
            target: oCase.name,
            reported: `A${op}`,
            expected: `A${oCase.expO}`,
            offsetPx: dist,
            pass: op === oCase.expO && dist <= 0.5,
          });
        }

        picker.destroy();
        host.remove();
      }

      return { results: cases, drags: dragCases };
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

    for (const d of drags) {
      dragRows.push({
        engine: engine.name(),
        ...d,
      });
      if (!d.pass) {
        failures.push(
          `${engine.name()} ${d.target}: reported=${d.reported} expected=${d.expected} offsetPx=${d.offsetPx}`,
        );
      }
    }
  } finally {
    await browser.close();
  }
}

console.table(rows);
console.table(dragRows);
if (failures.length > 0) {
  console.error("FAILURES:\n" + failures.join("\n"));
  process.exit(1);
}
console.log(`All ${rows.length + dragRows.length} colorpicker handle and bordered-drag checks passed across Chromium, Firefox, and WebKit.`);
