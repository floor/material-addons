import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { createColorPicker as createNew } from "../src/components/colorpicker";
import { createColorPicker as createOld } from "material-addons-330/components";

let dom: JSDOM;
const originalGlobals = new Map<string, PropertyDescriptor | undefined>();

beforeAll(() => {
  dom = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "http://localhost/",
    pretendToBeVisual: true,
  });
  const globals = {
    window: dom.window,
    document: dom.window.document,
    Element: dom.window.Element,
    HTMLElement: dom.window.HTMLElement,
    HTMLInputElement: dom.window.HTMLInputElement,
    KeyboardEvent: dom.window.KeyboardEvent,
    MouseEvent: dom.window.MouseEvent,
    Event: dom.window.Event,
    MutationObserver: dom.window.MutationObserver,
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
    requestAnimationFrame: dom.window.requestAnimationFrame.bind(dom.window),
    cancelAnimationFrame: dom.window.cancelAnimationFrame.bind(dom.window),
  };
  for (const [name, value] of Object.entries(globals)) {
    originalGlobals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { value, writable: true, configurable: true });
  }
});

afterAll(() => {
  dom.window.close();
  for (const [name, descriptor] of originalGlobals) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
});

/** Collect every mtrl-colorpicker* class name present on root and descendants. */
function collectColorPickerClasses(root: HTMLElement): string[] {
  const classes = new Set<string>();
  const visit = (el: Element) => {
    for (const cls of Array.from(el.classList)) {
      if (cls.startsWith("mtrl-colorpicker")) classes.add(cls);
    }
    for (const child of Array.from(el.children)) visit(child);
  };
  visit(root);
  return [...classes].sort();
}

/** Collect sorted public method/property names on a returned picker instance. */
function collectPublicKeys(picker: Record<string, unknown>): string[] {
  return Object.keys(picker)
    .filter((k) => k !== "setColor" && k !== "updateUI")
    .sort();
}

describe("ColorPicker frozen public surface parity against 3.3.0", () => {
  test("returns the exact same public API keys as 3.3.0", () => {
    const oldPicker = createOld({ showOpacity: true });
    const newPicker = createNew({ showOpacity: true });
    try {
      expect(collectPublicKeys(newPicker as unknown as Record<string, unknown>)).toEqual(
        collectPublicKeys(oldPicker as unknown as Record<string, unknown>),
      );
    } finally {
      oldPicker.destroy();
      newPicker.destroy();
    }
  });

  test("preserves every rendered mtrl-colorpicker* class name across inline, dropdown, compact and opacity", () => {
    const configs = [
      { value: "#ff5722", showOpacity: true, swatches: ["#ff0000", "#00ff00"] },
      { variant: "dropdown" as const, size: "s" as const, density: "compact" as const, showSwatches: true, closeOnSelect: true, value: "#4286a9" },
      { variant: "dialog" as const, size: "l" as const, showOpacity: true, value: "#123456" },
    ];
    for (const cfg of configs) {
      const t1 = document.createElement("button");
      const t2 = document.createElement("button");
      document.body.append(t1, t2);
      const oldPicker = createOld({ ...cfg, trigger: cfg.variant ? t1 : undefined });
      const newPicker = createNew({ ...cfg, trigger: cfg.variant ? t2 : undefined });
      try {
        expect(collectColorPickerClasses(newPicker.element)).toEqual(
          collectColorPickerClasses(oldPicker.element),
        );
      } finally {
        oldPicker.destroy();
        newPicker.destroy();
        t1.remove();
        t2.remove();
      }
    }
  });

  test("preserves frozen Radiooooo dropdown options, swatch selection, and open/close events", () => {
    const run = (factory: typeof createNew) => {
      const trigger = document.createElement("button");
      document.body.appendChild(trigger);
      const log: Array<[string, unknown]> = [];
      const picker = factory({
        variant: "dropdown",
        trigger,
        value: "#ff5722",
        size: "m",
        density: "default",
        showSwatches: true,
        closeOnSelect: true,
        swatches: ["#ff0000", "#00ff00", "#0000ff"],
        onChange: (c) => log.push(["onChange", c]),
        onInput: (c) => log.push(["onInput", c]),
        onOpen: () => log.push(["onOpen", null]),
        onClose: () => log.push(["onClose", null]),
      });
      picker.on("open", () => log.push(["open", null]));
      picker.on("close", () => log.push(["close", null]));
      picker.on("change", (c) => log.push(["change", c]));
      picker.on("input", (c) => log.push(["input", c]));
      picker.on("swatchSelect", (c) => log.push(["swatchSelect", c]));
      try {
        const initial = {
          value: picker.getValue(),
          open: picker.isOpen(),
          swatches: picker.getSwatches().map((s) => s.color),
        };
        picker.open();
        const afterOpen = picker.isOpen();
        const swatch = picker.element.querySelector<HTMLElement>(".mtrl-colorpicker__swatch")!;
        swatch.click();
        const afterSwatch = { value: picker.getValue(), open: picker.isOpen() };
        return { initial, afterOpen, afterSwatch, log };
      } finally {
        picker.destroy();
        trigger.remove();
      }
    };

    expect(run(createNew)).toEqual(run(createOld));
  });

  test("preserves keyboard event timing and payloads on hue and opacity sliders (change only, no input)", () => {
    const run = (factory: typeof createNew) => {
      const log: Array<[string, unknown]> = [];
      const picker = factory({
        value: "#33cccc", // H=180, S=75, V=80
        opacity: 0.5,
        showOpacity: true,
        showInput: false,
        showSwatches: false,
        onChange: (c) => log.push(["onChange", c]),
        onInput: (c) => log.push(["onInput", c]),
      });
      picker.on("change", (c) => log.push(["change", c]));
      picker.on("input", (c) => log.push(["input", c]));
      document.body.appendChild(picker.element);
      try {
        const hueSlider = picker.element.querySelector<HTMLElement>('[role="slider"][aria-label="Hue"]')!;
        const opacitySlider = picker.element.querySelector<HTMLElement>('[role="slider"][aria-label="Opacity"]')!;
        expect(hueSlider).toBeTruthy();
        expect(opacitySlider).toBeTruthy();

        hueSlider.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
        const afterHueRight = { h: picker.getHSV().h, hex: picker.getValue() };

        hueSlider.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true, cancelable: true }));
        const afterHueHome = { h: picker.getHSV().h, hex: picker.getValue() };

        opacitySlider.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
        const afterOpacityRight = { opacity: picker.getOpacity(), hex: picker.getValue() };

        opacitySlider.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true, cancelable: true }));
        const afterOpacityEnd = { opacity: picker.getOpacity(), hex: picker.getValue() };

        return { afterHueRight, afterHueHome, afterOpacityRight, afterOpacityEnd, log };
      } finally {
        picker.destroy();
      }
    };

    const oldResult = run(createOld);
    const newResult = run(createNew);
    // Neither hue nor opacity keyboard navigation emits `input` or `onInput`
    expect(oldResult.log.filter(([e]) => e === "input" || e === "onInput")).toEqual([]);
    expect(newResult).toEqual(oldResult);
  });
});
