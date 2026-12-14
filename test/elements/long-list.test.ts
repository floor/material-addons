// test/elements/long-list.test.ts - the <m-long-list> element around the factory

import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { registerStyles } from "material/elements";
import { defineLongList } from "../../src/elements/long-list";
import type {
  LongListComponent,
  LongListData,
  LongListItem,
  LongListOptions,
} from "../../src/components/long-list/types";

class TestResizeObserver {
  constructor(private callback: (entries: unknown[]) => void) {}
  observe(target: Element): void {
    const rect = () => ({ width: 800, height: 400, top: 0, left: 0, right: 800, bottom: 400, x: 0, y: 0, toJSON: () => rect() });
    setTimeout(
      () =>
        this.callback([
          {
            target,
            contentRect: rect(),
            borderBoxSize: [{ blockSize: 400, inlineSize: 800 }],
            contentBoxSize: [{ blockSize: 400, inlineSize: 800 }],
          },
        ]),
      0,
    );
  }
  unobserve(): void {}
  disconnect(): void {}
}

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
  Object.defineProperty(globalThis, "ResizeObserver", {
    value: TestResizeObserver, writable: true, configurable: true,
  });
  const prototype = dom.window.Element.prototype as unknown as { getBoundingClientRect: () => unknown };
  prototype.getBoundingClientRect = () => ({
    x: 0, y: 0, top: 0, left: 0, width: 800, height: 400, right: 800, bottom: 400, toJSON() { return this; },
  });
  for (const [key, value] of [
    ["clientWidth", 800], ["clientHeight", 400], ["offsetWidth", 800], ["offsetHeight", 400],
    ["scrollWidth", 800], ["scrollHeight", 100000],
  ] as const) {
    Object.defineProperty(dom.window.HTMLElement.prototype, key, { configurable: true, get: () => value });
  }
  registerStyles({ ripple: "", "long-list": "" });
  defineLongList();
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

const tick = (ms = 25) => new Promise((resolve) => setTimeout(resolve, ms));

const items: LongListItem[] = [
  { id: "alpha", headline: "Alpha" },
  { id: "bravo", headline: "Bravo", supportingText: "Second line", section: "Fruit" },
  { id: "cherry", headline: "Cherry", section: "Fruit" },
];

type LongListHost = HTMLElement & {
  data: LongListData;
  options: LongListOptions;
  component: LongListComponent | null;
};

const mount = async (): Promise<LongListHost> => {
  document.body.innerHTML = "<m-long-list></m-long-list>";
  const host = document.querySelector("m-long-list") as LongListHost;
  await tick();
  return host;
};

const shadow = (host: LongListHost): ShadowRoot => host.shadowRoot as ShadowRoot;

describe("<m-long-list>", () => {
  test("forwards data and options to the keyed list in its shadow root", async () => {
    const host = await mount();
    host.data = { items };
    host.options = { title: "Pantry", summary: "Cupboard", ariaLabel: "Pantry items", headingLevel: 2, height: 280 };
    await tick();
    const root = shadow(host);
    expect(root.querySelector(".mtrl-long-list__title")?.textContent).toBe("Pantry");
    expect(root.querySelector(".mtrl-long-list__summary")?.textContent).toBe("Cupboard");
    const content = root.querySelector(".mtrl-long-list__list-content");
    expect(content?.getAttribute("role")).toBe("list");
    expect(content?.getAttribute("aria-label")).toBe("Pantry items");
    expect((root.querySelector(".mtrl-long-list__list") as HTMLElement).style.height).toBe("280px");
    expect(root.querySelector("h2.mtrl-long-list__heading")?.textContent).toBe("Fruit");
    const rows = Array.from(root.querySelectorAll<HTMLElement>('[role="listitem"]'));
    expect(rows.map((row) => row.getAttribute("data-id"))).toEqual(["alpha", "bravo", "cherry"]);
    expect(rows.map((row) => row.getAttribute("aria-posinset"))).toEqual(["1", "2", "3"]);
    expect(rows.every((row) => row.getAttribute("aria-setsize") === "3")).toBe(true);
  });

  test("passes title, summary, aria-label, height and heading-level through as attributes", async () => {
    const host = await mount();
    host.data = { items };
    host.setAttribute("title", "From attributes");
    host.setAttribute("summary", "Summary");
    host.setAttribute("aria-label", "Attribute list");
    host.setAttribute("height", "240");
    host.setAttribute("heading-level", "4");
    await tick();
    const root = shadow(host);
    expect(root.querySelector(".mtrl-long-list__title")?.textContent).toBe("From attributes");
    expect(root.querySelector(".mtrl-long-list__summary")?.textContent).toBe("Summary");
    expect(root.querySelector(".mtrl-long-list__list-content")?.getAttribute("aria-label")).toBe("Attribute list");
    expect((root.querySelector(".mtrl-long-list__list") as HTMLElement).style.height).toBe("240px");
    expect(root.querySelector("h4.mtrl-long-list__heading")?.textContent).toBe("Fruit");
  });

  test("keeps focus on the keyed row across an update in the shadow root", async () => {
    const host = await mount();
    host.data = { items };
    await tick();
    const content = shadow(host).querySelector<HTMLElement>(".mtrl-long-list__list-content") as HTMLElement;
    content.focus();
    content.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }));
    content.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }));
    expect(shadow(host).activeElement?.getAttribute("data-id")).toBe("bravo");
    host.data = { items: [items[2]!, items[0]!, items[1]!] };
    await tick(40);
    expect(shadow(host).activeElement?.getAttribute("data-id")).toBe("bravo");
  });

  test("emits no events on programmatic updates", async () => {
    const host = await mount();
    host.data = { items };
    await tick();
    const events: string[] = [];
    for (const name of ["activate", "select", "change", "input", "click"]) {
      host.addEventListener(name, () => events.push(name));
    }
    host.setAttribute("title", "Renamed");
    host.data = { items: [...items] };
    host.options = { ariaLabel: "Renamed list" };
    await tick();
    expect(events).toEqual([]);
  });

  test("exposes the factory methods", async () => {
    const host = await mount();
    host.data = { items };
    await tick();
    expect(typeof host.component?.update).toBe("function");
    expect(typeof host.component?.setData).toBe("function");
    expect(typeof host.component?.setOptions).toBe("function");
    expect(host.component?.setOptions({ title: "Changed" }).getOptions().title).toBe("Changed");
    host.component?.destroy();
    expect(host.shadowRoot?.querySelector(".mtrl-long-list")?.children.length ?? 0).toBe(0);
  });
});
