import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { createForm as createNew } from "../src/components/form";
import {
  DATA_STATE as NEW_DATA_STATE,
  FORM_EVENTS as NEW_FORM_EVENTS,
  FORM_CLASSES as NEW_FORM_CLASSES,
  FORM_DEFAULTS as NEW_FORM_DEFAULTS,
  FIELD_PREFIXES as NEW_FIELD_PREFIXES,
} from "../src/components/form/constants";
import { createForm as createOld } from "material-addons-330/components";
import {
  DATA_STATE as OLD_DATA_STATE,
  FORM_EVENTS as OLD_FORM_EVENTS,
  FORM_CLASSES as OLD_FORM_CLASSES,
  FORM_DEFAULTS as OLD_FORM_DEFAULTS,
  FIELD_PREFIXES as OLD_FIELD_PREFIXES,
} from "material-addons-330/components/form/constants";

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
    HTMLFormElement: dom.window.HTMLFormElement,
    HTMLInputElement: dom.window.HTMLInputElement,
    HTMLTextAreaElement: dom.window.HTMLTextAreaElement,
    HTMLButtonElement: dom.window.HTMLButtonElement,
    KeyboardEvent: dom.window.KeyboardEvent,
    MouseEvent: dom.window.MouseEvent,
    Event: dom.window.Event,
    MutationObserver: dom.window.MutationObserver,
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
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

function collectFormClasses(root: HTMLElement): string[] {
  const classes = new Set<string>();
  const visit = (el: Element) => {
    for (const cls of Array.from(el.classList)) {
      if (cls.startsWith("mtrl-form") || cls === "mtrl-body" || cls === "mtrl-head" || cls === "mtrl-foot") {
        classes.add(cls);
      }
    }
    for (const child of Array.from(el.children)) visit(child);
  };
  visit(root);
  return [...classes].sort();
}

function makeTextField(opts: { label?: string; value?: string } = {}) {
  const el = document.createElement("div");
  const input = document.createElement("input");
  input.type = "text";
  input.value = opts.value ?? "";
  if (opts.label) input.setAttribute("aria-label", opts.label);
  el.appendChild(input);
  let errorMsg = "";
  const listeners = new Map<string, Set<(...args: unknown[]) => void>>();
  const emit = (ev: string, ...args: unknown[]) => {
    listeners.get(ev)?.forEach((fn) => fn(...args));
  };
  input.addEventListener("input", () => emit("input", input.value));
  input.addEventListener("change", () => emit("change", input.value));
  return {
    element: el,
    input,
    getValue: () => input.value,
    setValue: (v: string) => {
      input.value = v ?? "";
    },
    setError: (hasError: boolean, msg?: string) => {
      errorMsg = hasError ? (msg ?? "Invalid") : "";
      el.dataset.error = errorMsg;
    },
    clearError: () => {
      errorMsg = "";
      delete el.dataset.error;
    },
    enable: () => {
      input.disabled = false;
    },
    disable: () => {
      input.disabled = true;
    },
    on: (ev: string, fn: (...args: unknown[]) => void) => {
      if (!listeners.has(ev)) listeners.set(ev, new Set());
      listeners.get(ev)!.add(fn);
    },
    off: (ev: string, fn: (...args: unknown[]) => void) => {
      listeners.get(ev)?.delete(fn);
    },
    destroy: () => el.remove(),
  };
}

function makeCheckbox(opts: { label?: string; checked?: boolean } = {}) {
  const el = document.createElement("div");
  el.className = "mtrl-checkbox";
  const input = document.createElement("input");
  input.type = "checkbox";
  input.checked = Boolean(opts.checked);
  if (opts.label) input.setAttribute("aria-label", opts.label);
  el.appendChild(input);
  const listeners = new Map<string, Set<(...args: unknown[]) => void>>();
  const emit = (ev: string, ...args: unknown[]) => {
    listeners.get(ev)?.forEach((fn) => fn(...args));
  };
  input.addEventListener("change", () => emit("change", input.checked));
  return {
    element: el,
    input,
    getValue: () => input.checked,
    setValue: (v: boolean) => {
      input.checked = Boolean(v);
    },
    enable: () => {
      input.disabled = false;
    },
    disable: () => {
      input.disabled = true;
    },
    on: (ev: string, fn: (...args: unknown[]) => void) => {
      if (!listeners.has(ev)) listeners.set(ev, new Set());
      listeners.get(ev)!.add(fn);
    },
    off: (ev: string, fn: (...args: unknown[]) => void) => {
      listeners.get(ev)?.delete(fn);
    },
    destroy: () => el.remove(),
  };
}

function makeButton(opts: { text?: string } = {}) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.textContent = opts.text ?? "";
  return {
    element: btn,
    enable: () => {
      btn.disabled = false;
    },
    disable: () => {
      btn.disabled = true;
    },
    destroy: () => btn.remove(),
  };
}

describe("Form frozen public surface parity against 3.3.0", () => {
  test("exports identical constants (DATA_STATE, FORM_EVENTS, FORM_CLASSES, FORM_DEFAULTS, FIELD_PREFIXES)", () => {
    expect(NEW_DATA_STATE).toEqual(OLD_DATA_STATE);
    expect(NEW_FORM_EVENTS).toEqual(OLD_FORM_EVENTS);
    expect(NEW_FORM_CLASSES).toEqual(OLD_FORM_CLASSES);
    expect(NEW_FORM_DEFAULTS).toEqual(OLD_FORM_DEFAULTS);
    expect(NEW_FIELD_PREFIXES).toEqual(OLD_FIELD_PREFIXES);
  });

  test("empty config {} renders identical class set, form attributes, defaults, and public API keys as 3.3.0", () => {
    const oldForm = createOld({});
    const newForm = createNew({});
    try {
      expect(Object.keys(newForm).sort()).toEqual(Object.keys(oldForm).sort());
      expect(collectFormClasses(newForm.element)).toEqual(collectFormClasses(oldForm.element));
      expect(newForm.form.getAttribute("method")).toBe(oldForm.form.getAttribute("method"));
      expect(newForm.form.getAttribute("autocomplete")).toBe(oldForm.form.getAttribute("autocomplete"));
      expect(newForm.form.getAttribute("action")).toBe(oldForm.form.getAttribute("action"));
      expect(newForm.getData()).toEqual(oldForm.getData());
      expect(newForm.getDataState()).toBe(oldForm.getDataState());
      expect(newForm.isModified()).toBe(oldForm.isModified());
      expect(newForm.getModifiedFields()).toEqual(oldForm.getModifiedFields());
    } finally {
      oldForm.destroy();
      newForm.destroy();
    }
  });

  test("preserves event order, timing, payloads, validation, controls, disable, and data:conflict against 3.3.0", async () => {
    const run = async (factory: typeof createNew) => {
      const log: Array<[string, unknown]> = [];
      const form = factory({
        class: "account-form",
        useChanges: true,
        protectChanges: { onDataOverwrite: true },
        validation: [
          {
            field: "username",
            validate: (v) => (typeof v === "string" && v.length >= 3) || "Too short",
          },
        ],
        layout: [
          [
            "div",
            { class: "mtrl-body" },
            [makeTextField, "info.username", { label: "Username" }],
            [makeCheckbox, "info.enabled", { label: "Enabled" }],
          ],
          [
            "div",
            { class: "mtrl-foot" },
            [makeButton, "submit", { text: "Save" }],
            [makeButton, "cancel", { text: "Cancel" }],
          ],
        ],
        on: {
          "data:set": (d) => log.push(["data:set", d && typeof d === "object" ? { ...(d as Record<string, unknown>) } : d]),
          "data:get": (d) => log.push(["data:get", d && typeof d === "object" ? { ...(d as Record<string, unknown>) } : d]),
          "field:change": (d) => {
            const ev = d as { name?: string; value?: unknown } | undefined;
            log.push(["field:change", { name: ev?.name, value: ev?.value }]);
          },
          change: (d) => log.push(["change", d && typeof d === "object" ? { ...(d as Record<string, unknown>) } : d]),
          "state:change": (d) => {
            const ev = d as { state?: string; modified?: boolean } | undefined;
            log.push(["state:change", { state: ev?.state, modified: ev?.modified }]);
          },
          "validation:error": (d) => log.push(["validation:error", d]),
          reset: () => log.push(["reset", null]),
          "data:conflict": (ev) => {
            log.push(["data:conflict", { current: ev.currentData, next: ev.newData }]);
            ev.cancel();
          },
        },
      });
      document.body.appendChild(form.element);

      try {
        form.setData({ username: "alice", enabled: false });
        const afterSet = {
          state: form.getDataState(),
          modified: form.isModified(),
          submitDisabled: (form.ui.submit as { element: HTMLButtonElement }).element.disabled,
          classes: collectFormClasses(form.element),
        };

        // Edit username to invalid value (< 3 chars)
        const nameInput = (form.fields.get("username") as unknown as { input: HTMLInputElement }).input;
        nameInput.value = "ab";
        nameInput.dispatchEvent(new Event("input", { bubbles: true }));
        const afterInvalidEdit = {
          state: form.getDataState(),
          modified: form.isModified(),
          submitDisabled: (form.ui.submit as { element: HTMLButtonElement }).element.disabled,
          modifiedClass: form.element.classList.contains("mtrl-form--modified"),
        };

        // Non-action keys on text input must emit zero form events
        const beforeKeys = log.length;
        for (const key of ["ArrowLeft", "ArrowRight", "Escape", "PageUp", "PageDown", "Home", "End"]) {
          nameInput.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
        }
        const eventsOnNavKeys = log.length - beforeKeys;

        // Native form submit event is preventDefault'd
        const submitEvent = new Event("submit", { bubbles: true, cancelable: true });
        form.form.dispatchEvent(submitEvent);
        const submitPrevented = submitEvent.defaultPrevented;

        // Validation fails cleanly
        const validation = form.validate();

        // Data conflict when protectChanges is active and form is dirty
        const setBlocked = form.setData({ username: "bob", enabled: true });

        // Disable/enable must not fire field:change or alter modified state
        const beforeDisable = log.length;
        form.disable();
        const disabledClasses = collectFormClasses(form.element);
        form.enable();
        const enabledClasses = collectFormClasses(form.element);
        const eventsOnDisableToggle = log.length - beforeDisable;

        // Checkbox change
        const checkInput = (form.fields.get("enabled") as unknown as { input: HTMLInputElement }).input;
        checkInput.checked = true;
        checkInput.dispatchEvent(new Event("change", { bubbles: true }));

        // Cancel button resets to initial data and disables controls
        (form.ui.cancel as { element: HTMLButtonElement }).element.click();
        const afterCancel = {
          data: form.getData(),
          state: form.getDataState(),
          modified: form.isModified(),
          submitDisabled: (form.ui.submit as { element: HTMLButtonElement }).element.disabled,
        };

        return {
          afterSet,
          afterInvalidEdit,
          eventsOnNavKeys,
          submitPrevented,
          validation,
          setBlocked,
          disabledClasses,
          enabledClasses,
          eventsOnDisableToggle,
          afterCancel,
          log,
        };
      } finally {
        form.destroy();
      }
    };

    const oldResult = await run(createOld);
    const newResult = await run(createNew);
    expect(newResult).toEqual(oldResult);
  });
});
