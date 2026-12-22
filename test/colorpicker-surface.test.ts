import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { createColorPicker as createNew } from "../src/components/colorpicker";
import {
  COLORPICKER_CLASSES as NEW_CLASSES,
  COLORPICKER_DEFAULTS as NEW_DEFAULTS,
  COLORPICKER_EVENTS as NEW_EVENTS,
  SIZE_DIMENSIONS as NEW_SIZE_DIMENSIONS,
} from "../src/components/colorpicker/constants";
import { createColorPicker as createOld } from "material-addons-330/components";
import {
  COLORPICKER_CLASSES as OLD_CLASSES,
  COLORPICKER_DEFAULTS as OLD_DEFAULTS,
  COLORPICKER_EVENTS as OLD_EVENTS,
  SIZE_DIMENSIONS as OLD_SIZE_DIMENSIONS,
} from "material-addons-330/components/colorpicker/constants";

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
  test("exports identical constants (COLORPICKER_CLASSES, COLORPICKER_DEFAULTS, COLORPICKER_EVENTS, SIZE_DIMENSIONS)", () => {
    expect(NEW_CLASSES).toEqual(OLD_CLASSES);
    expect(NEW_DEFAULTS).toEqual(OLD_DEFAULTS);
    expect(NEW_EVENTS).toEqual(OLD_EVENTS);
    expect(NEW_SIZE_DIMENSIONS).toEqual(OLD_SIZE_DIMENSIONS);
  });

  test("empty config {} renders identical class set, width, value, and default swatches as 3.3.0", () => {
    const oldPicker = createOld({});
    const newPicker = createNew({});
    try {
      expect(collectColorPickerClasses(newPicker.element)).toEqual(
        collectColorPickerClasses(oldPicker.element),
      );
      expect(newPicker.element.style.width).toBe(oldPicker.element.style.width);
      expect(newPicker.getValue()).toBe(oldPicker.getValue());
      expect(newPicker.getSwatches()).toEqual(oldPicker.getSwatches());
    } finally {
      oldPicker.destroy();
      newPicker.destroy();
    }
  });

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

  test("preserves frozen Radiooooo dropdown options, swatch/open/close/swatchesChange events, and state classes", () => {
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
      picker.on("swatchesChange", (s) => log.push(["swatchesChange", (s as { color: string }[]).map((x) => x.color)]));
      try {
        const initial = {
          value: picker.getValue(),
          open: picker.isOpen(),
          openClass: picker.element.classList.contains("mtrl-colorpicker--open"),
          swatches: picker.getSwatches().map((s) => s.color),
        };
        picker.open();
        const afterOpen = {
          open: picker.isOpen(),
          openClass: picker.element.classList.contains("mtrl-colorpicker--open"),
        };
        const swatch = picker.element.querySelector<HTMLElement>(".mtrl-colorpicker__swatch")!;
        swatch.click();
        const afterSwatch = {
          value: picker.getValue(),
          open: picker.isOpen(),
          openClass: picker.element.classList.contains("mtrl-colorpicker--open"),
          selectedCount: picker.element.querySelectorAll(".mtrl-colorpicker__swatch--selected").length,
        };
        picker.addSwatch("#abcdef");
        picker.removeSwatch("#00ff00");
        picker.setSwatches(["#111111", "#222222"]);
        picker.clearSwatches();
        picker.disable();
        const disabledClass = picker.element.classList.contains("mtrl-colorpicker--disabled");
        picker.enable();
        const enabledClass = picker.element.classList.contains("mtrl-colorpicker--disabled");
        return { initial, afterOpen, afterSwatch, disabledClass, enabledClass, log };
      } finally {
        picker.destroy();
        trigger.remove();
      }
    };

    expect(run(createNew)).toEqual(run(createOld));
  });

  test("preserves every keyboard key (Arrows at bounds, Shift+Arrow, Home, End, PageUp, PageDown) for hue and opacity", () => {
    const keySeq: Array<{ key: string; shiftKey?: boolean }> = [
      { key: "ArrowRight" },
      { key: "ArrowLeft" },
      { key: "ArrowUp" },
      { key: "ArrowDown" },
      { key: "ArrowRight", shiftKey: true },
      { key: "ArrowLeft", shiftKey: true },
      { key: "Home" },
      { key: "ArrowLeft" }, // hue wraps 0 -> 359; opacity clamps at 0
      { key: "ArrowRight" }, // hue wraps 359 -> 0; opacity 0 -> 0.01
      { key: "Home" },
      { key: "ArrowLeft", shiftKey: true }, // hue wraps 0 -> 350; opacity clamps at 0
      { key: "End" }, // hue -> 359; opacity -> 1
      { key: "ArrowRight" }, // hue wraps 359 -> 0; opacity clamps at 1
      { key: "End" },
      { key: "ArrowRight", shiftKey: true }, // hue wraps 359 -> 9; opacity clamps at 1
      { key: "PageUp" }, // no-op, no event
      { key: "PageDown" }, // no-op, no event
    ];

    const run = (factory: typeof createNew, dir: "ltr" | "rtl") => {
      const host = document.createElement("div");
      host.dir = dir;
      document.body.appendChild(host);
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
      host.appendChild(picker.element);
      try {
        const hueSlider = picker.element.querySelector<HTMLElement>('[role="slider"][aria-label="Hue"]')!;
        const opacitySlider = picker.element.querySelector<HTMLElement>('[role="slider"][aria-label="Opacity"]')!;

        const hueSteps: Array<{ key: string; h: number; hex: string; events: number }> = [];
        for (const k of keySeq) {
          const before = log.length;
          hueSlider.dispatchEvent(new KeyboardEvent("keydown", { key: k.key, shiftKey: !!k.shiftKey, bubbles: true, cancelable: true }));
          hueSteps.push({
            key: (k.shiftKey ? "Shift+" : "") + k.key,
            h: picker.getHSV().h,
            hex: picker.getValue(),
            events: log.length - before,
          });
        }

        const opacitySteps: Array<{ key: string; opacity: number; hex: string; events: number }> = [];
        for (const k of keySeq) {
          const before = log.length;
          opacitySlider.dispatchEvent(new KeyboardEvent("keydown", { key: k.key, shiftKey: !!k.shiftKey, bubbles: true, cancelable: true }));
          opacitySteps.push({
            key: (k.shiftKey ? "Shift+" : "") + k.key,
            opacity: picker.getOpacity(),
            hex: picker.getValue(),
            events: log.length - before,
          });
        }

        return { hueSteps, opacitySteps, log };
      } finally {
        picker.destroy();
        host.remove();
      }
    };

    for (const dir of ["ltr", "rtl"] as const) {
      const oldResult = run(createOld, dir);
      const newResult = run(createNew, dir);
      expect(oldResult.log.filter(([e]) => e === "input" || e === "onInput")).toEqual([]);
      expect(newResult).toEqual(oldResult);
    }
  });
});
