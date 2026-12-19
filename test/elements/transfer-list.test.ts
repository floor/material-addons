// test/elements/transfer-list.test.ts - the <m-transfer-list> element around the factory

import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { registerStyles } from "material/elements";
import { defineTransferList } from "../../src/elements/transfer-list";
import type {
  TransferChangeEvent,
  TransferListComponent,
  TransferListData,
  TransferListOptions,
} from "../../src/components/transfer-list/types";

let dom: JSDOM;
const originalGlobals = new Map<string, PropertyDescriptor | undefined>();

beforeAll(() => {
  dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/", pretendToBeVisual: true });
  const globals = {
    window: dom.window,
    document: dom.window.document,
    Element: dom.window.Element,
    HTMLElement: dom.window.HTMLElement,
    Node: dom.window.Node,
    Event: dom.window.Event,
    CustomEvent: dom.window.CustomEvent,
    KeyboardEvent: dom.window.KeyboardEvent,
    MouseEvent: dom.window.MouseEvent,
    FocusEvent: dom.window.FocusEvent,
    MutationObserver: dom.window.MutationObserver,
    ShadowRoot: dom.window.ShadowRoot,
    customElements: (dom.window as unknown as { customElements: CustomElementRegistry }).customElements,
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
    requestAnimationFrame: dom.window.requestAnimationFrame.bind(dom.window),
    cancelAnimationFrame: dom.window.cancelAnimationFrame.bind(dom.window),
  };
  for (const [name, value] of Object.entries(globals)) {
    originalGlobals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { value, writable: true, configurable: true });
  }
  registerStyles({ ripple: "", "transfer-list": "" });
  defineTransferList();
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

const data: TransferListData = {
  source: [
    { id: "a", label: "Alpha", supportingText: "First" },
    { id: "b", label: "Bravo" },
  ],
  target: [{ id: "c", label: "Charlie" }],
};

type TransferHost = HTMLElement & {
  data: TransferListData;
  options: TransferListOptions;
  component: TransferListComponent | null;
  getSelection: (pane: "source" | "target") => string[];
  setSelection: (pane: "source" | "target", ids: readonly string[]) => TransferListComponent;
};

const mount = (): TransferHost => {
  document.body.innerHTML = "<m-transfer-list></m-transfer-list>";
  return document.querySelector("m-transfer-list") as TransferHost;
};

const shadow = (host: TransferHost): ShadowRoot => host.shadowRoot as ShadowRoot;

describe("<m-transfer-list>", () => {
  test("forwards data, options and attributes to the two labeled panes", async () => {
    const host = mount();
    host.setAttribute("source-label", "Left");
    host.setAttribute("target-label", "Right");
    host.setAttribute("move-to-target-label", "Send right");
    host.setAttribute("move-to-source-label", "Send left");
    host.setAttribute("aria-label", "Fields");
    host.setAttribute("height", "300");
    host.data = { source: data.source, target: data.target };
    await Promise.resolve();
    const root = shadow(host);
    const transfer = root.querySelector<HTMLElement>(".mtrl-transfer-list");
    expect(transfer?.getAttribute("role")).toBe("group");
    expect(transfer?.getAttribute("aria-label")).toBe("Fields");
    expect(transfer?.style.getPropertyValue("--mtrl-transfer-list-height")).toBe("300px");
    const source = root.querySelector<HTMLElement>('[data-pane="source"]');
    const target = root.querySelector<HTMLElement>('[data-pane="target"]');
    expect(source?.querySelector(".mtrl-transfer-list__label")?.textContent).toBe("Left");
    expect(target?.querySelector(".mtrl-transfer-list__label")?.textContent).toBe("Right");
    const sourceList = source?.querySelector('[role="list"]');
    const targetList = target?.querySelector('[role="list"]');
    expect(sourceList?.getAttribute("aria-label")).toBe("Left");
    expect(targetList?.getAttribute("aria-label")).toBe("Right");
    expect(Array.from(sourceList?.querySelectorAll('[role="listitem"]') ?? [], (row) => row.getAttribute("data-id")))
      .toEqual(["a", "b"]);
    expect(Array.from(targetList?.querySelectorAll('[role="listitem"]') ?? [], (row) => row.getAttribute("data-id")))
      .toEqual(["c"]);
    expect(root.querySelector('.mtrl-transfer-list__control[data-direction="to-target"]')?.getAttribute("aria-label"))
      .toBe("Send right");
    expect(root.querySelector('.mtrl-transfer-list__control[data-direction="to-source"]')?.getAttribute("aria-label"))
      .toBe("Send left");
  });

  test("dispatches one change event with the proposal and preserves focus on immediate acceptance", async () => {
    const host = mount();
    host.data = { source: data.source, target: data.target };
    await Promise.resolve();
    const seen: TransferChangeEvent[] = [];
    host.addEventListener("change", (event) => {
      const detail = (event as CustomEvent<TransferChangeEvent>).detail;
      seen.push(detail);
      host.data = { source: detail.source, target: detail.target };
    });
    const root = shadow(host);
    const sourceAction = root.querySelector<HTMLButtonElement>(
      '[data-pane="source"] .mtrl-list__item[data-id="a"] .mtrl-list__action',
    ) as HTMLButtonElement;
    sourceAction.click();
    expect(host.getSelection("source")).toEqual(["a"]);
    const control = root.querySelector<HTMLButtonElement>('.mtrl-transfer-list__control[data-direction="to-target"]') as HTMLButtonElement;
    control.focus();
    control.click();
    expect(seen).toHaveLength(1);
    expect(seen[0]!.direction).toBe("to-target");
    expect(seen[0]!.movedIds).toEqual(["a"]);
    expect(seen[0]!.source.map((item) => item.id)).toEqual(["b"]);
    expect(seen[0]!.target.map((item) => item.id)).toEqual(["c", "a"]);
    expect(host.data.target.map((item) => item.id)).toEqual(["c", "a"]);
    expect(shadow(host).activeElement).toBe(control);
    expect(host.getSelection("source")).toEqual([]);
  });

  test("exposes the factory methods and selection writes without events", async () => {
    const host = mount();
    host.data = { source: data.source, target: data.target };
    await Promise.resolve();
    const events: string[] = [];
    host.addEventListener("change", () => events.push("change"));
    host.setSelection("source", ["b", "missing"]);
    expect(host.getSelection("source")).toEqual(["b"]);
    host.options = { targetLabel: "Chosen" };
    expect(shadow(host).querySelector('[data-pane="target"] .mtrl-transfer-list__label')?.textContent).toBe("Chosen");
    host.setAttribute("disabled", "");
    expect(shadow(host).querySelector(".mtrl-transfer-list")?.getAttribute("aria-disabled")).toBe("true");
    host.removeAttribute("disabled");
    expect(host.getData()).toEqual({ source: data.source, target: data.target });
    expect(events).toEqual([]);
    host.component?.setSelection("source", []);
    expect(host.getSelection("source")).toEqual([]);
  });

  test("destroy clears the component root inside the shadow root", async () => {
    const host = mount();
    host.data = data;
    await Promise.resolve();
    host.component?.destroy();
    expect(shadow(host).querySelector(".mtrl-transfer-list")?.children.length ?? 0).toBe(0);
  });
});
