// test/elements/image-list.test.ts - the <m-image-list> element around the factory

import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { registerStyles } from "material/elements";
import { defineImageList } from "../../src/elements/image-list";
import type {
  ImageListComponent,
  ImageListData,
  ImageListItem,
  ImageListOptions,
} from "../../src/components/image-list/types";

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
  registerStyles({ ripple: "", "image-list": "" });
  defineImageList();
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

type ImageListHost = HTMLElement & {
  data: ImageListData;
  options: ImageListOptions;
  component: ImageListComponent | null;
};

const items: ImageListItem[] = [
  { id: "harbour", src: "https://example.test/harbour.png", alt: "Harbour", caption: "Harbour", href: "#harbour" },
  { id: "hills", src: "https://example.test/hills.png", alt: "Hills" },
];

const mount = (): ImageListHost => {
  document.body.innerHTML = "<m-image-list></m-image-list>";
  return document.querySelector("m-image-list") as ImageListHost;
};

const root = (host: ImageListHost): HTMLElement =>
  host.shadowRoot!.querySelector(".mtrl-image-list") as HTMLElement;

describe("<m-image-list>", () => {
  test("forwards data and display attributes to one labelled list", async () => {
    const host = mount();
    host.data = { items };
    host.options = { title: "Walk", summary: "Pictures", ariaLabel: "Walk photos" };
    await Promise.resolve();
    const list = root(host).querySelector(".mtrl-image-list__grid");
    expect(list?.tagName).toBe("UL");
    expect(list?.getAttribute("aria-label")).toBe("Walk photos");
    expect(list?.querySelectorAll(".mtrl-image-list__item")).toHaveLength(2);
    expect(root(host).querySelector(".mtrl-image-list__title")?.textContent).toBe("Walk");
    expect(root(host).querySelector("a")?.getAttribute("href")).toBe("#harbour");
    expect(root(host).querySelector("img")?.getAttribute("alt")).toBe("Harbour");
  });

  test("passes title, summary and aria-label through as attributes", async () => {
    const host = mount();
    host.setAttribute("title", "From attributes");
    host.setAttribute("summary", "Summary");
    host.setAttribute("aria-label", "Attribute gallery");
    await Promise.resolve();
    const title = root(host).querySelector(".mtrl-image-list__title");
    expect(title?.textContent).toBe("From attributes");
    expect(root(host).querySelector(".mtrl-image-list__summary")?.textContent).toBe("Summary");
    expect(root(host).querySelector(".mtrl-image-list__grid")?.getAttribute("aria-label")).toBe("Attribute gallery");
  });

  test("emits no events on programmatic updates", async () => {
    const host = mount();
    host.data = { items };
    await Promise.resolve();
    const events: string[] = [];
    for (const name of ["change", "input", "pointfocus", "pointactivate", "click"]) {
      host.addEventListener(name, () => events.push(name));
    }
    host.setAttribute("title", "Renamed");
    host.data = { items: [...items] };
    await Promise.resolve();
    expect(events).toEqual([]);
  });

  test("keeps focus on a linked item that survives an update", async () => {
    const host = mount();
    host.data = { items };
    await Promise.resolve();
    const link = root(host).querySelector("a") as HTMLAnchorElement;
    link.focus();
    expect(host.shadowRoot!.activeElement).toBe(link);
    host.data = { items: [...items] };
    await Promise.resolve();
    expect(host.shadowRoot!.activeElement).toBe(root(host).querySelector("a"));
  });

  test("exposes the factory methods", async () => {
    const host = mount();
    await Promise.resolve();
    expect(typeof host.component?.update).toBe("function");
    expect(typeof host.component?.setData).toBe("function");
    expect(typeof host.component?.setOptions).toBe("function");
    expect(host.component?.setOptions({ title: "Changed" }).getOptions().title).toBe("Changed");
  });
});
