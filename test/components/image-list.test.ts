// test/components/image-list.test.ts - a labelled responsive image gallery
import { beforeEach, describe, expect, test } from "bun:test";
import { createImageList } from "../../src/components/image-list";
import type {
  ImageListConfig,
  ImageListData,
  ImageListItem,
} from "../../src/components/image-list/types";
import { installDom } from "../utils/dom";

installDom();

const items: ImageListItem[] = [
  {
    id: "harbour",
    src: "https://example.test/harbour.png",
    alt: "Boats in the harbour at dawn",
    caption: "Harbour at dawn",
    href: "#harbour",
  },
  {
    id: "hills",
    src: "https://example.test/hills.png",
    alt: "Rolling green hills",
    caption: "A long caption that keeps wrapping across several lines without being truncated or hidden",
  },
  { id: "decorative", src: "https://example.test/pattern.png", alt: "" },
];

const data: ImageListData = { items };

const mount = (config: ImageListConfig = {}) => {
  const gallery = createImageList({
    data,
    options: { title: "Gallery", summary: "Pictures from the walk", ariaLabel: "Walk photos" },
    ...config,
  });
  document.body.appendChild(gallery.element);
  return gallery;
};

const grid = (gallery: ReturnType<typeof mount>) =>
  gallery.element.querySelector<HTMLUListElement>(".mtrl-image-list__grid") as HTMLUListElement;

const rows = (gallery: ReturnType<typeof mount>) =>
  Array.from(grid(gallery).querySelectorAll<HTMLLIElement>(".mtrl-image-list__item"));

beforeEach(() => {
  document.body.replaceChildren();
});

describe("image list rendering", () => {
  test("renders one labelled list of figures with native images", () => {
    const gallery = mount();
    expect(gallery.element.querySelector(".mtrl-image-list__title")?.textContent).toBe("Gallery");
    expect(gallery.element.querySelector(".mtrl-image-list__summary")?.textContent).toBe("Pictures from the walk");
    expect(grid(gallery).getAttribute("aria-label")).toBe("Walk photos");
    expect(rows(gallery)).toHaveLength(3);

    const [harbour] = rows(gallery);
    const image = harbour.querySelector("img") as HTMLImageElement;
    expect(image.getAttribute("src")).toBe("https://example.test/harbour.png");
    expect(image.getAttribute("alt")).toBe("Boats in the harbour at dawn");
    expect(harbour.querySelector("figcaption")?.textContent).toBe("Harbour at dawn");
    const link = harbour.querySelector("a");
    expect(link?.getAttribute("href")).toBe("#harbour");
    expect(link?.querySelector("img")).toBe(image);
    gallery.destroy();
  });

  test("keeps long captions as visible figure captions", () => {
    const gallery = mount();
    const caption = rows(gallery)[1].querySelector("figcaption")?.textContent ?? "";
    expect(caption).toContain("keeps wrapping across several lines");
    gallery.destroy();
  });

  test("renders an unlinked image without an anchor and a decorative alt", () => {
    const gallery = mount();
    const [hills, decorative] = [rows(gallery)[1], rows(gallery)[2]];
    expect(hills.querySelector("a")).toBeNull();
    expect((decorative.querySelector("img") as HTMLImageElement).getAttribute("alt")).toBe("");
    gallery.destroy();
  });

  test("drops items without an id or a source", () => {
    const gallery = mount({
      data: {
        items: [
          { id: "", src: "https://example.test/a.png", alt: "No id" },
          { id: "no-src", src: "", alt: "No source" },
          { id: "kept", src: "https://example.test/kept.png", alt: "Kept" },
        ],
      },
    });
    expect(rows(gallery)).toHaveLength(1);
    expect(rows(gallery)[0].getAttribute("data-item")).toBe("kept");
    gallery.destroy();
  });

  test("a decorative image loses a link it cannot name", () => {
    const gallery = mount({
      data: { items: [{ id: "plain", src: "https://example.test/plain.png", alt: "", href: "#plain" }] },
    });
    expect(rows(gallery)[0].querySelector("a")).toBeNull();
    expect(rows(gallery)[0].querySelector("img")).not.toBeNull();
    gallery.destroy();
  });

  test("shows a visible empty state when there are no items", () => {
    const gallery = mount({ data: { items: [] } });
    const empty = gallery.element.querySelector<HTMLElement>(".mtrl-image-list__empty");
    expect(empty?.hidden).toBe(false);
    expect(empty?.textContent).toBe("No images");
    expect(grid(gallery).hidden).toBe(true);
    expect(rows(gallery)).toHaveLength(0);
    gallery.destroy();
  });

  test("treats a missing or malformed data shape as empty", () => {
    const gallery = mount({ data: { items: undefined } as unknown as ImageListData });
    expect(gallery.getData()).toEqual({ items: [] });
    expect(rows(gallery)).toHaveLength(0);
    gallery.destroy();
  });
});

describe("image list lifecycle", () => {
  test("update replaces items and patches options without events", () => {
    const gallery = mount();
    const events: string[] = [];
    for (const name of ["change", "input", "pointfocus", "pointactivate", "click"]) {
      gallery.element.addEventListener(name, () => events.push(name));
    }
    gallery.update({
      data: { items: [{ id: "later", src: "https://example.test/later.png", alt: "Later" }] },
      options: { title: "Updated", ariaLabel: "Updated photos" },
    });
    expect(rows(gallery)).toHaveLength(1);
    expect(rows(gallery)[0].getAttribute("data-item")).toBe("later");
    expect(gallery.element.querySelector(".mtrl-image-list__title")?.textContent).toBe("Updated");
    expect(grid(gallery).getAttribute("aria-label")).toBe("Updated photos");
    expect(events).toEqual([]);
    gallery.destroy();
  });

  test("keeps focus on a linked item that survives an update", () => {
    const gallery = mount();
    const link = rows(gallery)[0].querySelector<HTMLAnchorElement>("a") as HTMLAnchorElement;
    link.focus();
    expect(document.activeElement).toBe(link);
    gallery.setData({ items: [...items] });
    const next = rows(gallery)[0].querySelector("a");
    expect(document.activeElement).toBe(next);
    gallery.destroy();
  });

  test("fluent methods return the public API and destroy is idempotent", () => {
    const gallery = mount();
    expect(gallery.setOptions({ title: "One" })).toBe(gallery);
    expect(gallery.setData({ items: [] })).toBe(gallery);
    expect(gallery.update({ options: { summary: "Two" } })).toBe(gallery);
    expect(gallery.getOptions().title).toBe("One");
    gallery.destroy();
    expect(gallery.element.children.length).toBe(0);
    expect(() => gallery.destroy()).not.toThrow();
  });
});
