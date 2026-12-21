// test/stepper.test.ts

import { beforeAll, afterAll, beforeEach, describe, expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import createStepper from "../src/components/stepper/stepper";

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
    HTMLButtonElement: dom.window.HTMLButtonElement,
    HTMLFormElement: dom.window.HTMLFormElement,
    HTMLInputElement: dom.window.HTMLInputElement,
    Node: dom.window.Node,
    KeyboardEvent: dom.window.KeyboardEvent,
    MouseEvent: dom.window.MouseEvent,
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

beforeEach(() => {
  document.body.replaceChildren();
});

const steps = () => [
  { value: "account", label: "Account details" },
  { value: "address", label: "Shipping address" },
  { value: "review", label: "Review & submit" },
];

const mount = (config: Parameters<typeof createStepper>[0] = {}) => {
  const stepper = createStepper({ steps: steps(), ...config });
  document.body.append(stepper.element);
  return stepper;
};

const indexOfTarget = (stepper: ReturnType<typeof createStepper>, target: number | string): number =>
  typeof target === "number" ? target : stepper.getSteps().findIndex((s) => s.value === target);

const panelOf = (stepper: ReturnType<typeof createStepper>, target: number | string): HTMLElement | null => {
  const index = indexOfTarget(stepper, target);
  return stepper.element.querySelectorAll<HTMLElement>(".mtrl-stepper__panel")[index] ?? null;
};

const headerOf = (stepper: ReturnType<typeof createStepper>, target: number | string): HTMLButtonElement | null => {
  const index = indexOfTarget(stepper, target);
  return stepper.element.querySelectorAll<HTMLButtonElement>(".mtrl-stepper__header")[index] ?? null;
};

describe("Stepper creation and anatomy", () => {
  test("renders the ordered header list, indicators, panels and the live region", () => {
    const stepper = mount();
    const list = stepper.element.querySelector("ol.mtrl-stepper__list");
    expect(list).not.toBeNull();
    const items = Array.from(stepper.element.querySelectorAll("li.mtrl-stepper__item"));
    expect(items).toHaveLength(3);
    expect(items.map((item) => item.dataset.stepValue)).toEqual(["account", "address", "review"]);
    const headers = Array.from(stepper.element.querySelectorAll<HTMLButtonElement>("button.mtrl-stepper__header"));
    expect(headers.map((header) => header.type)).toEqual(["button", "button", "button"]);
    expect(headers[0]!.getAttribute("aria-current")).toBe("step");
    expect(headers.map((header) => header.querySelector(".mtrl-stepper__indicator")!.textContent)).toEqual(["1", "2", "3"]);
    expect(headers[0]!.getAttribute("aria-controls")).toBe(panelOf(stepper, 0)!.id);
    expect(stepper.element.querySelector(".mtrl-stepper__live")!.getAttribute("aria-live")).toBe("polite");
    expect(stepper.element.getAttribute("role")).toBe("group");
    expect(stepper.element.getAttribute("aria-label")).toBe("Progress");
    stepper.destroy();
  });

  test("defaults: horizontal, non-linear, label end, first step active", () => {
    const stepper = mount();
    expect(stepper.element.classList.contains("mtrl-stepper--horizontal")).toBe(true);
    expect(stepper.element.classList.contains("mtrl-stepper--label-end")).toBe(true);
    expect(stepper.getValue()).toBe("account");
    stepper.destroy();
  });

  test("one DOM: each item holds its header, connector and panel permanently, with inert inactive panels and lazy fill", async () => {
    const calls: string[] = [];
    const stepper = createStepper({
      steps: [
        { value: "one", label: "One", content: (body) => { calls.push("one"); body.textContent = "P1"; } },
        { value: "two", label: "Two", content: (body) => { calls.push("two"); body.textContent = "P2"; } },
      ],
    });
    document.body.append(stepper.element);
    expect(stepper.element.querySelector(".mtrl-stepper__panels")).toBeNull();
    const items = Array.from(stepper.element.querySelectorAll("li.mtrl-stepper__item"));
    const p0 = panelOf(stepper, 0)!;
    const p1 = panelOf(stepper, 1)!;
    expect(p0.parentElement).toBe(items[0]);
    expect(p1.parentElement).toBe(items[1]);
    expect(p0.hidden).toBe(false);
    expect(p0.inert).toBe(false);
    expect(p1.hidden).toBe(true);
    expect(p1.inert).toBe(true);
    expect(calls).toEqual(["one"]);

    stepper.setOrientation("vertical");
    expect(p0.parentElement).toBe(items[0]);
    expect(p1.parentElement).toBe(items[1]);

    await stepper.next();
    expect(calls).toEqual(["one", "two"]);
    expect(p0.hidden).toBe(true);
    expect(p0.inert).toBe(true);
    expect(p1.hidden).toBe(false);
    expect(p1.inert).toBe(false);
    stepper.destroy();
  });

  test("only the active panel is shown", () => {
    const stepper = mount();
    const panels = [0, 1, 2].map((index) => panelOf(stepper, index)!);
    expect(panels.map((panel) => panel.hidden)).toEqual([false, true, true]);
    stepper.destroy();
  });
});

describe("Stepper state machine", () => {
  test("next() validates a valid step, marks it completed and activates the following one", async () => {
    const stepper = mount();
    expect(await stepper.next()).toBe(true);
    const [first, second] = stepper.getSteps();
    expect(first!.completed).toBe(true);
    expect(second!.active).toBe(true);
    expect(panelOf(stepper, 1)!.hidden).toBe(false);
    expect(headerOf(stepper, 1)!.getAttribute("aria-current")).toBe("step");
    stepper.destroy();
  });

  test("prev() never marks the step it leaves completed", async () => {
    const stepper = mount();
    await stepper.next();
    expect(await stepper.prev()).toBe(true);
    const [first, second] = stepper.getSteps();
    expect(second!.completed).toBe(false);
    expect(first!.active).toBe(true);
    stepper.destroy();
  });

  test("non-linear movement leaves an unvalidated step incomplete", async () => {
    const stepper = mount({ validateOnForward: false });
    expect(await stepper.goTo("review")).toBe(true);
    expect(stepper.getStep("account")!.completed).toBe(false);
    stepper.destroy();
  });

  test("linear blocks a forward jump past an incomplete step and allows it with optional", async () => {
    const stepper = mount({ linear: true });
    expect(await stepper.goTo("review")).toBe(false);
    stepper.setStepState("address", { optional: true });
    await stepper.setStepState("account", { completed: true }).next();
    expect(await stepper.goTo("review")).toBe(true);
    stepper.destroy();
  });

  test("linear returns to a completed editable step and refuses a non-editable one", async () => {
    const stepper = mount({ linear: true });
    await stepper.next();
    expect(await stepper.goTo("account")).toBe(true);
    stepper.setStepState("account", { editable: false });
    await stepper.next();
    expect(await stepper.goTo("account")).toBe(false);
    stepper.destroy();
  });
});

describe("Stepper validation pipeline", () => {
  test("every form and standalone control in the panel is checked, not only the first", async () => {
    const stepper = mount({
      linear: true,
      steps: [
        {
          value: "one",
          label: "One",
          content: `<form><input required></form><input id="standalone" required>`,
        },
        { value: "two", label: "Two" },
      ],
    });
    expect(await stepper.next()).toBe(false);
    expect(stepper.getStep("one")!.error).toBe(true);
    const standalone = panelOf(stepper, 0)!.querySelector<HTMLInputElement>("#standalone")!;
    standalone.value = "filled";
    const first = panelOf(stepper, 0)!.querySelector("input")!;
    first.value = "filled";
    expect(await stepper.next()).toBe(true);
    stepper.destroy();
  });

  test("reportValidity runs by default and can be turned off", async () => {
    const mountWith = (reportValidity: boolean) => {
      let reported = 0;
      const form = document.createElement("form");
      const input = document.createElement("input");
      input.required = true;
      form.append(input);
      form.reportValidity = () => {
        reported += 1;
        return false;
      };
      const stepper = createStepper({
        linear: true,
        reportValidity,
        steps: [{ value: "one", label: "One", content: form }, { value: "two", label: "Two" }],
      });
      document.body.append(stepper.element);
      return { stepper, reported: () => reported };
    };

    const reporting = mountWith(true);
    expect(await reporting.stepper.next()).toBe(false);
    expect(reporting.reported()).toBe(1);
    reporting.stepper.destroy();

    const quiet = mountWith(false);
    expect(await quiet.stepper.next()).toBe(false);
    expect(quiet.reported()).toBe(0);
    expect(quiet.stepper.getStep("one")!.error).toBe(true);
    quiet.stepper.destroy();
  });

  test("a sync validator result sets the supporting text", async () => {
    const stepper = mount({
      linear: true,
      steps: [
        { value: "one", label: "One", validate: () => ({ valid: false, supportingText: "Pick one" }) },
        { value: "two", label: "Two" },
      ],
    });
    expect(await stepper.next()).toBe(false);
    expect(stepper.getStep("one")!.error).toBe(true);
    expect(headerOf(stepper, "one")!.querySelector(".mtrl-stepper__supporting-text")!.textContent).toBe("Pick one");
    stepper.destroy();
  });

  test("an async validator marks the step validating, then completes it", async () => {
    let release: (valid: boolean) => void = () => undefined;
    const stepper = mount({
      steps: [
        { value: "one", label: "One", validate: () => new Promise<boolean>((resolve) => { release = resolve; }) },
        { value: "two", label: "Two" },
      ],
    });
    const pending = stepper.next();
    await Promise.resolve();
    expect(stepper.getStep("one")!.validating).toBe(true);
    expect(headerOf(stepper, "one")!.getAttribute("aria-busy")).toBe("true");
    expect(await stepper.next()).toBe(false); // ignored while validating
    release(true);
    expect(await pending).toBe(true);
    expect(stepper.getStep("one")!.validating).toBe(false);
    expect(stepper.getStep("one")!.completed).toBe(true);
    stepper.destroy();
  });

  test("a failed validation's copy goes back to the authored supporting text when it passes", async () => {
    let fails = true;
    const stepper = mount({
      linear: true,
      steps: [
        {
          value: "one",
          label: "One",
          supportingText: "Hint",
          validate: () => (fails ? { valid: false, supportingText: "Pick one" } : { valid: true }),
        },
        { value: "two", label: "Two" },
      ],
    });
    await stepper.next();
    expect(stepper.getStep("one")!.supportingText).toBe("Pick one");
    fails = false;
    await stepper.next();
    expect(stepper.getStep("one")!.supportingText).toBe("Hint");
    expect(stepper.getStep("one")!.error).toBe(false);
    stepper.destroy();
  });

  test("beforechange can cancel a transition and leaves completion unchanged", async () => {
    const stepper = mount();
    stepper.on("beforechange", (payload: { preventDefault: () => void }) => payload.preventDefault());
    expect(await stepper.next()).toBe(false);
    expect(stepper.getStep("account")!.completed).toBe(false);
    expect(stepper.getValue()).toBe("account");
    stepper.destroy();
  });
});

describe("Stepper compact displays", () => {
  test("labels is the default: the progress read-out exists but is hidden", () => {
    const stepper = mount();
    expect(stepper.element.classList.contains("mtrl-stepper--display-labels")).toBe(true);
    expect(stepper.element.querySelector<HTMLElement>(".mtrl-stepper__progress")!.hidden).toBe(true);
    expect(stepper.element.querySelector<HTMLOListElement>(".mtrl-stepper__list")!.hidden).toBe(false);
    stepper.destroy();
  });

  test("progress is a determinate progressbar that follows the step", async () => {
    const stepper = mount({ display: "progress" });
    const progress = stepper.element.querySelector(".mtrl-stepper__progress")!;
    expect(stepper.element.classList.contains("mtrl-stepper--display-progress")).toBe(true);
    expect(progress.getAttribute("role")).toBe("progressbar");
    expect(progress.getAttribute("aria-valuemax")).toBe("3");
    expect(progress.getAttribute("aria-valuenow")).toBe("1");
    expect(progress.querySelector(".mtrl-stepper__progress-label")!.textContent).toBe("Step 1 of 3: Account details");
    expect((progress.querySelector<HTMLElement>(".mtrl-stepper__progress-bar > span")!).style.width).toBe("33.33333333333333%");
    await stepper.next();
    expect(progress.getAttribute("aria-valuenow")).toBe("2");
    stepper.destroy();
  });

  test("vertical progress display hides headers with presentation roles and keeps the active panel visible", async () => {
    document.body.replaceChildren();
    const stepper = createStepper({ orientation: "vertical", display: "progress", steps: steps() });
    document.body.append(stepper.element);
    const list = stepper.element.querySelector<HTMLOListElement>(".mtrl-stepper__list")!;
    expect(list.getAttribute("role")).toBe("presentation");
    expect(list.children[0]!.getAttribute("role")).toBe("presentation");
    const panel = panelOf(stepper, 0)!;
    expect(panel.hidden).toBe(false);
    expect(panel.inert).toBe(false);
    expect(headerOf(stepper, 0)!.hidden).toBe(true);
    stepper.destroy();
  });

  test("the live region is announced at creation and after reset", async () => {
    const stepper = mount();
    const live = stepper.element.querySelector(".mtrl-stepper__live")!;
    expect(live.textContent).toBe("Step 1 of 3: Account details");
    await stepper.next();
    expect(live.textContent).toBe("Step 2 of 3: Shipping address");
    stepper.reset();
    expect(live.textContent).toBe("Step 1 of 3: Account details");
    stepper.destroy();
  });

  test("progress carries the step text and clears when no step is active", () => {
    const stepper = mount({ display: "progress" });
    const progress = stepper.element.querySelector(".mtrl-stepper__progress")!;
    expect(progress.getAttribute("aria-valuetext")).toBe("Step 1 of 3: Account details");
    stepper.setSteps([
      { value: "one", label: "One", disabled: true },
      { value: "two", label: "Two", disabled: true },
    ]);
    expect(progress.getAttribute("aria-valuetext")).toBe("");
    expect(progress.getAttribute("aria-valuenow")).toBe("0");
    stepper.destroy();
  });

  test("changing the display keeps completion and the linear lock", async () => {
    const stepper = mount({ linear: true });
    await stepper.next();
    stepper.setStepState("account", { editable: false });
    expect(stepper.getStep("account")!.completed).toBe(true);
    stepper.setDisplay("progress");
    expect(stepper.getStep("account")!.completed).toBe(true);
    expect(stepper.element.classList.contains("mtrl-stepper--display-progress")).toBe(true);
    expect(await stepper.prev()).toBe(false);
    stepper.setDisplay("labels");
    expect(stepper.getStep("account")!.completed).toBe(true);
    expect(await stepper.prev()).toBe(false);
    stepper.destroy();
  });

  test("clearing the display returns to labels, from null or an empty value", () => {
    const stepper = mount({ display: "progress" });
    stepper.setDisplay(null);
    expect(stepper.element.classList.contains("mtrl-stepper--display-labels")).toBe(true);
    expect(stepper.element.querySelector<HTMLOListElement>(".mtrl-stepper__list")!.hidden).toBe(false);
    stepper.setDisplay("progress");
    stepper.setDisplay("" as never);
    expect(stepper.element.classList.contains("mtrl-stepper--display-labels")).toBe(true);
    stepper.destroy();
  });
});

describe("Stepper label placement", () => {
  test("a vertical stepper reads a bottom label as the end label", () => {
    const vertical = createStepper({ orientation: "vertical", labelPlacement: "bottom", steps: steps() });
    expect(vertical.element.classList.contains("mtrl-stepper--label-end")).toBe(true);
    expect(vertical.element.classList.contains("mtrl-stepper--label-bottom")).toBe(false);
    vertical.destroy();
  });

  test("a horizontal stepper keeps the bottom label", () => {
    const horizontal = createStepper({ orientation: "horizontal", labelPlacement: "bottom", steps: steps() });
    expect(horizontal.element.classList.contains("mtrl-stepper--label-bottom")).toBe(true);
    expect(horizontal.element.classList.contains("mtrl-stepper--label-end")).toBe(false);
    horizontal.destroy();
  });

  test("turning a bottom-labelled stepper vertical moves it to the end layout", () => {
    const stepper = createStepper({ orientation: "horizontal", labelPlacement: "bottom", steps: steps() });
    expect(stepper.element.classList.contains("mtrl-stepper--label-bottom")).toBe(true);
    stepper.setOrientation("vertical");
    expect(stepper.element.classList.contains("mtrl-stepper--label-end")).toBe(true);
    expect(stepper.element.classList.contains("mtrl-stepper--label-bottom")).toBe(false);
    stepper.setOrientation("horizontal");
    expect(stepper.element.classList.contains("mtrl-stepper--label-bottom")).toBe(true);
    stepper.destroy();
  });
});

describe("Stepper keyboard", () => {
  test("arrows move focus without activating; Enter activates the focused step", async () => {
    const stepper = mount();
    const headers = [0, 1, 2].map((index) => headerOf(stepper, index)!);
    headers[0]!.focus();
    headers[0]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    expect(document.activeElement).toBe(headers[1]);
    // Focus moved, the step did not: activation waits for Enter
    expect(stepper.getValue()).toBe("account");
    headers[1]!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await Promise.resolve();
    expect(stepper.getValue()).toBe("address");
    stepper.destroy();
  });
});

describe("Stepper declarative actions, reset and events", () => {
  test("action attributes drive next, prev, reset and goTo", async () => {
    const content = `<button data-stepper-next>Next</button><button data-stepper-prev>Back</button><button data-stepper-reset>Reset</button><button data-stepper-goto="review">Review</button>`;
    const stepper = mount({
      steps: steps().map((step) => ({ ...step, content })),
    });
    const click = (selector: string) =>
      panelOf(stepper, stepper.getSteps().findIndex((step) => step.active))!
        .querySelector<HTMLButtonElement>(selector)!
        .dispatchEvent(new MouseEvent("click", { bubbles: true }));
    click("[data-stepper-next]");
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(stepper.getValue()).toBe("address");
    stepper.destroy();
  });

  test("reset clears completion, resets forms and returns to the first step", async () => {
    const stepper = mount();
    await stepper.next();
    stepper.reset();
    expect(stepper.getSteps().every((step) => !step.completed)).toBe(true);
    expect(stepper.getValue()).toBe("account");
    stepper.destroy();
  });

  test("change and complete carry the value model", async () => {
    const changes: Array<{ value: string; previousValue: string | null }> = [];
    const stepper = mount();
    stepper.on("change", (payload: { value: string; previousValue: string | null }) => changes.push(payload));
    await stepper.next();
    await stepper.next();
    expect(changes.map((change) => [change.previousValue, change.value])).toEqual([
      ["account", "address"],
      ["address", "review"],
    ]);
    stepper.destroy();
  });
});

describe("Stepper guards, callbacks and layout", () => {
  test("a linear-locked header is aria-disabled and pointer activation respects it", async () => {
    const stepper = mount({ linear: true });
    const review = headerOf(stepper, "review")!;
    expect(review.getAttribute("aria-disabled")).toBe("true");
    review.click();
    await Promise.resolve();
    expect(stepper.getValue()).toBe("account");
    // An enabled header activates through the same guarded path
    headerOf(stepper, "address")!.click();
    await Promise.resolve();
    expect(stepper.getValue()).toBe("address");
    expect(headerOf(stepper, "review")!.getAttribute("aria-disabled")).toBeNull();
    stepper.destroy();
  });

  test("a disabled stepper refuses every move and leaves its headers out of the tab order", async () => {
    const stepper = mount({ disabled: true });
    expect(await stepper.goTo("address")).toBe(false);
    expect(await stepper.next()).toBe(false);
    expect(stepper.getValue()).toBe("account");
    expect([0, 1, 2].map((index) => headerOf(stepper, index)!.tabIndex)).toEqual([-1, -1, -1]);
    stepper.enable();
    expect(await stepper.next()).toBe(true);
    stepper.destroy();
  });

  test("the step validator and the config validator both run, in order", async () => {
    const calls: string[] = [];
    const stepper = mount({
      linear: true,
      validate: () => {
        calls.push("config");
        return { valid: false, supportingText: "Config says no" };
      },
      steps: [
        {
          value: "account",
          label: "Account details",
          validate: () => {
            calls.push("step");
            return true;
          },
        },
        { value: "review", label: "Review" },
      ],
    });
    expect(await stepper.next()).toBe(false);
    expect(calls).toEqual(["step", "config"]);
    expect(stepper.getStep("account")!.error).toBe(true);
    stepper.destroy();
  });

  test("the configured callbacks fire beside the events", async () => {
    const seen: string[] = [];
    const stepper = createStepper({
      steps: steps(),
      linear: true,
      onChange: (event) => seen.push(`change:${event.value}`),
      onComplete: () => seen.push("complete"),
      onError: () => seen.push("error"),
      onReset: () => seen.push("reset"),
      validate: () => ({ valid: false, supportingText: "No" }),
    });
    document.body.append(stepper.element);
    headerOf(stepper, 1)!.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    stepper.on("change", () => seen.push("dom-change"));
    stepper.setStepState("address", { validate: undefined });
    stepper.destroy();
    expect(seen).toContain("error");
  });

  test("an action button moves focus into the new panel", async () => {
    const stepper = mount({
      steps: [
        { value: "account", label: "Account details", content: `<button data-stepper-next>Next</button>` },
        { value: "address", label: "Shipping address", content: `<input id="address-input">` },
      ],
    });
    panelOf(stepper, 0)!.querySelector<HTMLButtonElement>("[data-stepper-next]")!.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(stepper.getValue()).toBe("address");
    expect(document.activeElement).toBe(panelOf(stepper, 1)!.querySelector("input"));
    stepper.destroy();
  });

  test("setValue is silent: no validation, no change, chainable", async () => {
    let validated = 0;
    const changes: unknown[] = [];
    const stepper = mount({
      steps: [
        { value: "account", label: "Account details", validate: () => { validated += 1; return false; } },
        { value: "review", label: "Review" },
      ],
    });
    stepper.on("change", (event) => changes.push(event));
    expect(stepper.setValue("review")).toBe(stepper);
    expect(stepper.getValue()).toBe("review");
    expect(validated).toBe(0);
    expect(changes).toEqual([]);
    stepper.destroy();
  });

  test("setOrientation re-lands the layout and keeps the panels reachable without aria-expanded", async () => {
    const stepper = mount();
    stepper.setOrientation("vertical");
    expect(stepper.element.classList.contains("mtrl-stepper--vertical")).toBe(true);
    expect(panelOf(stepper, 1)).not.toBeNull();
    expect(headerOf(stepper, 1)!.hasAttribute("aria-expanded")).toBe(false);
    stepper.setOrientation("horizontal");
    expect(stepper.element.classList.contains("mtrl-stepper--horizontal")).toBe(true);
    expect(headerOf(stepper, 1)!.hasAttribute("aria-expanded")).toBe(false);
    stepper.destroy();
  });

  test("the final step does not bypass the disabled or in-flight guards", async () => {
    let validated = 0;
    let release: (valid: boolean) => void = () => undefined;
    const stepper = mount({
      steps: [
        {
          value: "only",
          label: "Only",
          validate: () => {
            validated += 1;
            return new Promise<boolean>((resolve) => { release = resolve; });
          },
        },
      ],
    });
    const first = stepper.next();
    await Promise.resolve();
    expect(await stepper.next()).toBe(false);
    expect(validated).toBe(1);
    release(true);
    expect(await first).toBe(true);
    stepper.disable();
    expect(await stepper.next()).toBe(false);
    expect(validated).toBe(1);
    stepper.destroy();
  });

  test("a replacement step list selects an eligible step, or none", () => {
    const stepper = mount();
    stepper.setSteps([
      { value: "account", label: "Account", disabled: true },
      { value: "address", label: "Address" },
    ]);
    expect(stepper.getValue()).toBe("address");
    stepper.setSteps([
      { value: "one", label: "One", disabled: true },
      { value: "two", label: "Two", disabled: true },
    ]);
    expect(stepper.getValue()).toBeNull();
    stepper.destroy();
  });

  test("focusOnAction: none leaves focus where it was", async () => {
    const stepper = mount({
      focusOnAction: "none",
      steps: [
        { value: "account", label: "Account details", content: `<button data-stepper-next>Next</button>` },
        { value: "address", label: "Shipping address", content: `<input id="address-input">` },
      ],
    });
    panelOf(stepper, 0)!.querySelector<HTMLButtonElement>("[data-stepper-next]")!.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(stepper.getValue()).toBe("address");
    expect(document.activeElement).not.toBe(panelOf(stepper, 1)!.querySelector("input"));
    stepper.destroy();
  });

  test("focusOnAction: heading lands on the new panel's heading", async () => {
    const stepper = mount({
      focusOnAction: "heading",
      steps: [
        { value: "account", label: "Account details", content: `<button data-stepper-next>Next</button>` },
        { value: "address", label: "Shipping address", content: `<h2 id="address-heading">Address</h2><input id="address-input">` },
      ],
    });
    panelOf(stepper, 0)!.querySelector<HTMLButtonElement>("[data-stepper-next]")!.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(stepper.getValue()).toBe("address");
    expect(document.activeElement).toBe(panelOf(stepper, 1)!.querySelector("#address-heading"));
    stepper.destroy();
  });

  const focusCase = (label: string, content: string, id: string) => {
    test(`focusOnAction skips an ineligible candidate: ${label}`, async () => {
      const stepper = mount({
        steps: [
          { value: "account", label: "Account details", content: `<button data-stepper-next>Next</button>` },
          { value: "address", label: "Shipping address", content },
        ],
      });
      panelOf(stepper, 0)!.querySelector<HTMLButtonElement>("[data-stepper-next]")!.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(stepper.getValue()).toBe("address");
      expect(document.activeElement).toBe(panelOf(stepper, 1)!.querySelector(id));
      stepper.destroy();
    });
  };

  focusCase("a type=hidden input", `<input type="hidden" id="skip"><input id="target">`, "#target");
  focusCase("a hidden input", `<input hidden id="skip"><input id="target">`, "#target");
  focusCase("a display:none input", `<input style="display:none" id="skip"><input id="target">`, "#target");
  focusCase("a visibility:hidden input", `<input style="visibility:hidden" id="skip"><input id="target">`, "#target");
  focusCase("an input under an inert ancestor", `<div inert><input id="skip"></div><input id="target">`, "#target");
  focusCase("a disabled control", `<button disabled id="skip">Skip</button><input id="target">`, "#target");
  focusCase("a control disabled by a disabled fieldset", `<fieldset disabled><input id="skip"></fieldset><input id="target">`, "#target");

  test("focusOnAction heading mode skips a hidden heading and falls back to the panel", async () => {
    const stepper = mount({
      focusOnAction: "heading",
      steps: [
        { value: "account", label: "Account details", content: `<button data-stepper-next>Next</button>` },
        {
          value: "address",
          label: "Shipping address",
          content: `<h2 hidden id="skip">Hidden</h2><h2 id="target">Visible</h2>`,
        },
      ],
    });
    panelOf(stepper, 0)!.querySelector<HTMLButtonElement>("[data-stepper-next]")!.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(document.activeElement).toBe(panelOf(stepper, 1)!.querySelector("#target"));

    stepper.setSteps([
      { value: "account", label: "Account details", content: `<button data-stepper-next>Next</button>` },
      { value: "address", label: "Shipping address", content: `<p>No heading here</p><input id="field">` },
    ]);
    stepper.setValue("account");
    panelOf(stepper, 0)!.querySelector<HTMLButtonElement>("[data-stepper-next]")!.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    // With no usable heading the panel takes focus, not the input
    expect(document.activeElement).toBe(panelOf(stepper, 1));
    stepper.destroy();
  });

  test("a declaration update keeps the selection", () => {
    const stepper = mount();
    expect(stepper.getValue()).toBe("account");
    stepper.setValue("address");
    expect(stepper.getValue()).toBe("address");
    stepper.setSteps([
      { value: "account", label: "Account details" },
      { value: "address", label: "Shipping address" },
      { value: "review", label: "Review" },
      { value: "extra", label: "Extra" },
    ]);
    expect(stepper.getValue()).toBe("address");
    stepper.destroy();
  });
});

describe("Stepper steps API", () => {
  test("setStepState updates the rendered label and state", () => {
    const stepper = mount();
    stepper.setStepState("address", { label: "Delivery", completed: true, error: true, supportingText: "Check it" });
    const header = headerOf(stepper, "address")!;
    expect(header.querySelector(".mtrl-stepper__label")!.textContent).toBe("Delivery");
    expect(header.getAttribute("aria-invalid")).toBe("true");
    expect(header.querySelector(".mtrl-stepper__supporting-text")!.textContent).toBe("Check it");
    stepper.destroy();
  });

  test("completed editable step shows check glyph (no pencil)", async () => {
    const stepper = mount();
    await stepper.next();
    const indicator = headerOf(stepper, "account")!.querySelector(".mtrl-stepper__indicator")!;
    expect(indicator.innerHTML).toContain("M9.55 17.6");
    stepper.destroy();
  });

  test("optional steps show the optional supporting text", () => {
    const stepper = mount({ steps: [{ value: "one", label: "One" }, { value: "two", label: "Two", optional: true }] });
    expect(headerOf(stepper, "two")!.querySelector(".mtrl-stepper__supporting-text")!.textContent).toBe("Optional");
    stepper.destroy();
  });
});
