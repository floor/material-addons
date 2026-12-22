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
    page.on("pageerror", (error) => {
      failures.push(`${engine.name()} pageerror: ${error.message}`);
    });
    await page.setContent(`<!doctype html><html><head><style>${css}</style></head><body></body></html>`);
    await page.addScriptTag({ content: js });

    const results = await page.evaluate(async () => {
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

      return cases;
    });

    // 6. Bordered area (280x160 outer, 252x138 gradient) & bordered hue/opacity bars: trusted mouse drags to visible corners/ends
    const targets = await page.evaluate(() => {
      const host = document.createElement("div");
      host.id = "bordered-host";
      document.body.appendChild(host);
      const picker = window.createColorPicker({
        value: "#33cccc",
        opacity: 0.5,
        showOpacity: true,
        showInput: false,
        showSwatches: false,
      });
      host.appendChild(picker.element);
      window.borderedPicker = picker;

      const area = picker.element.querySelector(".mtrl-colorpicker__area");
      const gradient = picker.element.querySelector(".mtrl-colorpicker__area-gradient");
      area.style.boxSizing = "border-box";
      area.style.borderStyle = "solid";
      area.style.borderWidth = "11px 14px"; // 280x160 outer -> 252x138 gradient

      const hue = picker.element.querySelector(".mtrl-colorpicker__hue");
      const hueTrack = picker.element.querySelector(".mtrl-colorpicker__hue-slider");
      hue.style.boxSizing = "border-box";
      hue.style.borderStyle = "solid";
      hue.style.borderWidth = "2px 14px"; // 280x20 outer -> 252x16 track

      const opacity = picker.element.querySelector(".mtrl-colorpicker__opacity");
      const opacityTrack = picker.element.querySelector(".mtrl-colorpicker__opacity-track");
      opacity.style.boxSizing = "border-box";
      opacity.style.borderStyle = "solid";
      opacity.style.borderWidth = "2px 14px"; // 280x12 outer -> 252x8 track

      const gRect = gradient.getBoundingClientRect();
      const hRect = hueTrack.getBoundingClientRect();
      const oRect = opacityTrack.getBoundingClientRect();

      return {
        area: {
          startX: gRect.left + gRect.width / 2,
          startY: gRect.top + gRect.height / 2,
          corners: [
            { name: "area-top-left", x: gRect.left, y: gRect.top, expS: 0, expV: 100 },
            { name: "area-top-right", x: gRect.right, y: gRect.top, expS: 100, expV: 100 },
            { name: "area-bottom-right", x: gRect.right, y: gRect.bottom, expS: 100, expV: 0 },
            { name: "area-bottom-left", x: gRect.left, y: gRect.bottom, expS: 0, expV: 0 },
          ],
        },
        hue: {
          startX: hRect.left + hRect.width / 2,
          startY: hRect.top + hRect.height / 2,
          ends: [
            { name: "hue-start", x: hRect.left, y: hRect.top + hRect.height / 2, expH: 0 },
            { name: "hue-end", x: hRect.right, y: hRect.top + hRect.height / 2, expH: 360 },
          ],
        },
        opacity: {
          startX: oRect.left + oRect.width / 2,
          startY: oRect.top + oRect.height / 2,
          ends: [
            { name: "opacity-start", x: oRect.left, y: oRect.top + oRect.height / 2, expO: 0 },
            { name: "opacity-end", x: oRect.right, y: oRect.top + oRect.height / 2, expO: 1 },
          ],
        },
      };
    });

    const drags = [];
    for (const c of targets.area.corners) {
      await page.mouse.move(targets.area.startX, targets.area.startY);
      await page.mouse.down();
      await page.mouse.move(c.x, c.y);
      await page.mouse.up();
      const d = await page.evaluate((c) => {
        const picker = window.borderedPicker;
        const hsv = picker.getHSV();
        const areaHandle = picker.element.querySelector(".mtrl-colorpicker__area-handle");
        const hRect = areaHandle.getBoundingClientRect();
        const cx = hRect.left + hRect.width / 2;
        const cy = hRect.top + hRect.height / 2;
        const dist = Math.round(Math.hypot(cx - c.x, cy - c.y) * 100) / 100;
        return {
          target: c.name,
          reported: `S${hsv.s}/V${hsv.v}`,
          expected: `S${c.expS}/V${c.expV}`,
          offsetPx: dist,
          pass: hsv.s === c.expS && hsv.v === c.expV && dist <= 0.5,
        };
      }, c);
      drags.push(d);
    }

    for (const hCase of targets.hue.ends) {
      await page.mouse.move(targets.hue.startX, targets.hue.startY);
      await page.mouse.down();
      await page.mouse.move(hCase.x, hCase.y);
      await page.mouse.up();
      const d = await page.evaluate((hCase) => {
        const picker = window.borderedPicker;
        const hsv = picker.getHSV();
        const hueHandle = picker.element.querySelector(".mtrl-colorpicker__hue-handle");
        const knob = hueHandle.getBoundingClientRect();
        const cx = knob.left + knob.width / 2;
        const dist = Math.round(Math.abs(cx - hCase.x) * 100) / 100;
        return {
          target: hCase.name,
          reported: `H${hsv.h}`,
          expected: `H${hCase.expH}`,
          offsetPx: dist,
          pass: hsv.h === hCase.expH && dist <= 0.5,
        };
      }, hCase);
      drags.push(d);
    }

    for (const oCase of targets.opacity.ends) {
      await page.mouse.move(targets.opacity.startX, targets.opacity.startY);
      await page.mouse.down();
      await page.mouse.move(oCase.x, oCase.y);
      await page.mouse.up();
      const d = await page.evaluate((oCase) => {
        const picker = window.borderedPicker;
        const op = picker.getOpacity();
        const opacityHandle = picker.element.querySelector(".mtrl-colorpicker__opacity-handle");
        const knob = opacityHandle.getBoundingClientRect();
        const cx = knob.left + knob.width / 2;
        const dist = Math.round(Math.abs(cx - oCase.x) * 100) / 100;
        return {
          target: oCase.name,
          reported: `A${op}`,
          expected: `A${oCase.expO}`,
          offsetPx: dist,
          pass: op === oCase.expO && dist <= 0.5,
        };
      }, oCase);
      drags.push(d);
    }

    await page.evaluate(() => {
      window.borderedPicker.destroy();
      document.getElementById("bordered-host")?.remove();
    });

    // Accessible names, value text, and pointer drag event timing across all 3 engines
    const timingTargets = await page.evaluate(() => {
      const host = document.createElement("div");
      host.id = "timing-host";
      document.body.appendChild(host);
      window.timingEvents = [];
      const picker = window.createColorPicker({
        value: "#33cccc",
        opacity: 0.5,
        showOpacity: true,
        showInput: false,
        showSwatches: false,
        onInput: (hex) => window.timingEvents.push(["onInput", hex]),
        onChange: (hex) => window.timingEvents.push(["onChange", hex]),
      });
      picker.on("input", (hex) => window.timingEvents.push(["input", hex]));
      picker.on("change", (hex) => window.timingEvents.push(["change", hex]));
      host.appendChild(picker.element);
      window.timingPicker = picker;

      const hueTrack = picker.element.querySelector(".mtrl-colorpicker__hue-slider").getBoundingClientRect();
      const opTrack = picker.element.querySelector(".mtrl-colorpicker__opacity-track").getBoundingClientRect();
      const hueAria = picker.element.querySelector('[role="slider"][aria-label="Hue"]');
      const opAria = picker.element.querySelector('[role="slider"][aria-label="Opacity"]');
      return {
        hue: {
          x1: hueTrack.left + hueTrack.width * 0.25,
          x2: hueTrack.left + hueTrack.width * 0.75,
          y: hueTrack.top + hueTrack.height / 2,
          valueNow: hueAria?.getAttribute("aria-valuenow"),
          valueText: hueAria?.getAttribute("aria-valuetext"),
        },
        opacity: {
          x1: opTrack.left + opTrack.width * 0.25,
          x2: opTrack.left + opTrack.width * 0.75,
          y: opTrack.top + opTrack.height / 2,
          valueNow: opAria?.getAttribute("aria-valuenow"),
          valueText: opAria?.getAttribute("aria-valuetext"),
        },
      };
    });

    const ariaSnap = await page.locator("#timing-host .mtrl-colorpicker").ariaSnapshot();
    if (!/- slider "Hue"/.test(ariaSnap) || !/- slider "Opacity"/.test(ariaSnap)) {
      failures.push(`${engine.name()} ariaSnapshot missing Hue or Opacity slider:\n${ariaSnap}`);
    }
    if (timingTargets.hue.valueNow !== "180" || timingTargets.hue.valueText !== "180°") {
      failures.push(`${engine.name()} Hue aria values mismatch: ${JSON.stringify(timingTargets.hue)}`);
    }
    if (timingTargets.opacity.valueNow !== "50" || timingTargets.opacity.valueText !== "50%") {
      failures.push(`${engine.name()} Opacity aria values mismatch: ${JSON.stringify(timingTargets.opacity)}`);
    }

    for (const [label, t] of [["hue", timingTargets.hue], ["opacity", timingTargets.opacity]]) {
      await page.evaluate(() => { window.timingEvents.length = 0; });
      await page.mouse.move(t.x1, t.y);
      await page.mouse.down();
      await page.mouse.move(t.x2, t.y);
      const duringState = await page.evaluate(() => ({
        events: [...window.timingEvents],
        dragging: window.timingPicker.element.classList.contains("mtrl-colorpicker--dragging"),
      }));
      await page.mouse.up();
      const afterUp = await page.evaluate(() => ({
        events: [...window.timingEvents],
        dragging: window.timingPicker.element.classList.contains("mtrl-colorpicker--dragging"),
        value: window.timingPicker.getValue(),
      }));

      const duringDrag = duringState.events;
      const inputsDuring = duringDrag.filter(([e]) => e === "input");
      const onInputsDuring = duringDrag.filter(([e]) => e === "onInput");
      const changesDuring = duringDrag.filter(([e]) => e === "change" || e === "onChange");
      const changesAfter = afterUp.events.filter(([e]) => e === "change");
      const onChangesAfter = afterUp.events.filter(([e]) => e === "onChange");
      if (
        !duringState.dragging ||
        afterUp.dragging ||
        inputsDuring.length === 0 ||
        onInputsDuring.length !== inputsDuring.length ||
        changesDuring.length !== 0 ||
        changesAfter.length !== 1 ||
        onChangesAfter.length !== 1 ||
        changesAfter[0][1] !== afterUp.value ||
        onChangesAfter[0][1] !== afterUp.value
      ) {
        failures.push(
          `${engine.name()} ${label} pointer event timing mismatch: during=${JSON.stringify(duringState)} after=${JSON.stringify(afterUp)}`,
        );
      }
    }

    await page.evaluate(() => {
      window.timingPicker.destroy();
      document.getElementById("timing-host")?.remove();
    });

    // RTL drag and keyboard parity: gradient and handle stay physical LTR
    const rtlTargets = await page.evaluate(() => {
      const host = document.createElement("div");
      host.id = "rtl-drag-host";
      host.dir = "rtl";
      document.body.appendChild(host);
      const picker = window.createColorPicker({
        value: "#33cccc",
        opacity: 0.5,
        showOpacity: true,
        showInput: false,
        showSwatches: false,
      });
      host.appendChild(picker.element);
      window.rtlPicker = picker;
      const hRect = picker.element.querySelector(".mtrl-colorpicker__hue-slider").getBoundingClientRect();
      const oRect = picker.element.querySelector(".mtrl-colorpicker__opacity-track").getBoundingClientRect();
      return {
        hue: { x1: hRect.left + hRect.width * 0.25, x2: hRect.left + hRect.width * 0.75, y: hRect.top + hRect.height / 2 },
        opacity: { x1: oRect.left + oRect.width * 0.25, x2: oRect.left + oRect.width * 0.75, y: oRect.top + oRect.height / 2 },
      };
    });

    await page.mouse.move(rtlTargets.hue.x1, rtlTargets.hue.y);
    await page.mouse.down();
    await page.mouse.move(rtlTargets.hue.x2, rtlTargets.hue.y);
    await page.mouse.up();
    const rtlHue = await page.evaluate((targetX) => {
      const picker = window.rtlPicker;
      const knob = picker.element.querySelector(".mtrl-colorpicker__hue-handle").getBoundingClientRect();
      const dragH = picker.getHSV().h;
      const dist = Math.round(Math.abs(knob.left + knob.width / 2 - targetX) * 100) / 100;
      const slider = picker.element.querySelector('[role="slider"][aria-label="Hue"]');
      slider.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
      return { dragH, dist, afterRight: picker.getHSV().h };
    }, rtlTargets.hue.x2);
    if (Math.abs(rtlHue.dragH - 270) > 1 || rtlHue.dist > 1 || rtlHue.afterRight !== rtlHue.dragH + 1) {
      failures.push(`${engine.name()} RTL hue drag/key mismatch: ${JSON.stringify(rtlHue)}`);
    }

    await page.mouse.move(rtlTargets.opacity.x1, rtlTargets.opacity.y);
    await page.mouse.down();
    await page.mouse.move(rtlTargets.opacity.x2, rtlTargets.opacity.y);
    await page.mouse.up();
    const rtlOp = await page.evaluate((targetX) => {
      const picker = window.rtlPicker;
      const knob = picker.element.querySelector(".mtrl-colorpicker__opacity-handle").getBoundingClientRect();
      const dragO = picker.getOpacity();
      const dist = Math.round(Math.abs(knob.left + knob.width / 2 - targetX) * 100) / 100;
      const slider = picker.element.querySelector('[role="slider"][aria-label="Opacity"]');
      slider.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
      return { dragO, dist, afterRight: picker.getOpacity() };
    }, rtlTargets.opacity.x2);
    if (Math.abs(rtlOp.dragO - 0.75) > 0.01 || rtlOp.dist > 1 || rtlOp.afterRight !== Math.round((rtlOp.dragO + 0.01) * 100) / 100) {
      failures.push(`${engine.name()} RTL opacity drag/key mismatch: ${JSON.stringify(rtlOp)}`);
    }

    await page.evaluate(() => {
      window.rtlPicker.destroy();
      document.getElementById("rtl-drag-host")?.remove();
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
