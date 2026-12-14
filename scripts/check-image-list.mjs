// The image list's browser conformance run.
//
// Renders the production fixture in test/browser/image-list.html and checks the
// component decisions at the platform level: a labelled native list of figures
// with native images and links, the responsive CSS grid at wide and narrow
// widths, long captions wrapping without overflow, keyboard link semantics and
// native activation, silent updates that keep focus, theme changes, forced
// colours, the empty state and the element's shadow rendering.
//
//   bun run build --production && node scripts/check-image-list.mjs
//
// Browser runs hold the server's browser lock; run it as
//   bash ~/repos/team-briefs/conformance-browser-lock.sh builder@material-addons-charts \
//     node scripts/check-image-list.mjs
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { chromium } from "playwright";
import { createServer } from "vite";

const DIST = "dist/components/image-list/index.mjs";
if (!existsSync(DIST)) {
  console.error(`check-image-list: ${DIST} is missing; run \`bun run build --production\` first.`);
  process.exit(2);
}

const server = await createServer({
  configFile: false,
  cacheDir: "node_modules/.vite-image-list",
  optimizeDeps: { entries: ["test/browser/image-list.html"] },
  server: { host: "127.0.0.1", port: 0, hmr: false },
});

const rgb = (value) => {
  const text = String(value ?? "").trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text);
  if (hex) {
    const digits = hex[1].length === 3 ? [...hex[1]].map((d) => d + d).join("") : hex[1];
    return [0, 2, 4].map((at) => parseInt(digits.slice(at, at + 2), 16));
  }
  const match = /^rgba?\(([^)]+)\)$/i.exec(text);
  if (!match) return null;
  const parts = match[1].split(/[\s,/]+/).filter(Boolean).slice(0, 3).map(Number);
  return parts.length === 3 && parts.every(Number.isFinite) ? parts : null;
};
const hex = (value) => {
  const parts = rgb(value);
  return parts ? `#${parts.map((p) => p.toString(16).padStart(2, "0")).join("")}` : value;
};
const tracks = (value) => String(value ?? "").trim().split(/\s+/).filter(Boolean).length;

const THEMES = [
  { name: "light", theme: "baseline", mode: undefined, contrast: undefined },
  { name: "dark", theme: "baseline", mode: "dark", contrast: undefined },
  { name: "high contrast", theme: "highcontrast", mode: undefined, contrast: "high" },
];

const failures = [];
const check = (condition, message) => {
  try {
    assert.ok(condition, message);
  } catch (error) {
    failures.push(error.message);
  }
};

let browser;
try {
  await server.listen();
  const { port } = server.httpServer.address();
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 720, height: 1600 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${port}/test/browser/image-list.html`);
  await page.waitForFunction(() => window.imageListReady === true);
  // Standard image loading: every native image decodes on its own.
  await page.waitForFunction(() =>
    [...document.querySelectorAll("#gallery-default img")].every((img) => img.complete && img.naturalWidth > 0));

  // ── The populated gallery ───────────────────────────────────────
  const populated = await page.evaluate(() => {
    const root = document.getElementById("gallery-default-gallery");
    const list = root.querySelector("ul");
    const items = [...list.querySelectorAll("li")];
    const first = items[0];
    return {
      tag: list.tagName,
      label: list.getAttribute("aria-label"),
      title: root.querySelector(".mtrl-image-list__title")?.textContent ?? "",
      summary: root.querySelector(".mtrl-image-list__summary")?.textContent ?? "",
      items: items.length,
      ids: items.map((item) => item.getAttribute("data-item")),
      figure: first.querySelector("figure") !== null,
      alt: first.querySelector("img")?.getAttribute("alt") ?? "",
      src: first.querySelector("img")?.getAttribute("src") ?? "",
      caption: first.querySelector("figcaption")?.textContent ?? "",
      links: items.flatMap((item) => [...item.querySelectorAll("a")].map((link) => link.getAttribute("href"))),
      linked: items.filter((item) => item.querySelector("a")).length,
      decorativeAlt: items[3].querySelector("img")?.getAttribute("alt"),
      decorativeCaption: items[3].querySelector("figcaption"),
      naturalWidths: items.map((item) => item.querySelector("img")?.naturalWidth ?? 0),
      longCaption: items[1].querySelector("figcaption")?.textContent ?? "",
    };
  });
  check(populated.tag === "UL", `the gallery is <${populated.tag.toLowerCase()}>, not <ul>`);
  check(populated.label === "Walk photos", `the list label reads "${populated.label}"`);
  check(populated.title === "Walk photos" && populated.summary === "Pictures from the harbour walk",
    `the title and summary read "${populated.title}" / "${populated.summary}"`);
  check(populated.items === 5, `the gallery rendered ${populated.items} of 6 supplied items`);
  check(populated.ids.join(",") === "dawn,hills,market,pattern,courtyard",
    `the item ids read ${populated.ids.join(",")}`);
  check(populated.figure && populated.src.startsWith("data:image/svg+xml"),
    `the first figure has ${populated.figure ? "no image" : "no figure"} (${populated.src.slice(0, 24)})`);
  check(populated.alt === "Boats in the harbour at dawn", `the first alt reads "${populated.alt}"`);
  check(populated.caption === "Harbour at dawn", `the first caption reads "${populated.caption}"`);
  check(populated.linked === 2 && populated.links.join(",") === "#harbour,#market",
    `the links read ${populated.links.join(",")} across ${populated.linked} items`);
  check(populated.decorativeAlt === "" && populated.decorativeCaption === null,
    `the decorative item reads alt "${populated.decorativeAlt}" and a caption`);
  check(populated.naturalWidths.every((width) => width === 320),
    `the image widths read ${populated.naturalWidths.join(",")}`);
  check(populated.longCaption.length > 80, `the long caption reads "${populated.longCaption}"`);

  // ── The empty state ─────────────────────────────────────────────
  const empty = await page.evaluate(() => {
    const root = document.getElementById("gallery-empty-gallery");
    const message = root.querySelector(".mtrl-image-list__empty");
    return {
      hidden: root.querySelector("ul").hidden,
      text: message?.textContent ?? "",
      visible: message ? message.getBoundingClientRect().height > 0 : false,
      items: root.querySelectorAll("li").length,
    };
  });
  check(empty.hidden && empty.text === "No images" && empty.visible && empty.items === 0,
    `the empty state reads hidden ${empty.hidden}, "${empty.text}", visible ${empty.visible}, ${empty.items} items`);

  // ── The responsive grid ─────────────────────────────────────────
  const layout = await page.evaluate(() => {
    const wide = document.getElementById("gallery-default-gallery");
    const narrow = document.getElementById("gallery-narrow-gallery");
    const narrowList = narrow.querySelector("ul");
    const narrowItem = narrowList.querySelector("li");
    const caption = narrowItem.querySelector("figcaption");
    return {
      wideTracks: getComputedStyle(wide.querySelector("ul")).gridTemplateColumns,
      wideWidth: wide.querySelector("ul").getBoundingClientRect().width,
      narrowTracks: getComputedStyle(narrowList).gridTemplateColumns,
      narrowWidth: narrow.getBoundingClientRect().width,
      itemWidth: narrowItem.getBoundingClientRect().width,
      captionHeight: caption.getBoundingClientRect().height,
      captionWidth: caption.getBoundingClientRect().width,
      captionOverflow: caption.scrollWidth - caption.clientWidth,
      hostOverflow: narrow.scrollWidth - narrow.clientWidth,
      gridOverflow: narrowList.scrollWidth - narrowList.clientWidth,
    };
  });
  check(tracks(layout.wideTracks) >= 2, `the wide grid has ${tracks(layout.wideTracks)} tracks`);
  check(tracks(layout.narrowTracks) === 1, `the narrow grid has ${tracks(layout.narrowTracks)} tracks`);
  check(layout.itemWidth <= layout.narrowWidth + 1 && layout.hostOverflow <= 1 && layout.gridOverflow <= 1,
    `the narrow layout overflows: item ${layout.itemWidth} of ${layout.narrowWidth}, host +${layout.hostOverflow}, grid +${layout.gridOverflow}`);
  check(layout.captionHeight > 30 && layout.captionOverflow <= 1,
    `the narrow long caption is ${layout.captionHeight}px high with ${layout.captionOverflow}px overflow`);

  // ── Native keyboard link semantics ──────────────────────────────
  await page.evaluate(() => { location.hash = ""; document.body.focus(); });
  await page.keyboard.press("Tab");
  const firstFocus = await page.evaluate(() => ({
    href: document.activeElement?.getAttribute("href") ?? "",
    visible: document.activeElement?.matches(":focus-visible") ?? false,
    outline: getComputedStyle(document.activeElement).outlineStyle,
    width: getComputedStyle(document.activeElement).outlineWidth,
  }));
  check(firstFocus.href === "#harbour" && firstFocus.visible,
    `the first tab stop reads "${firstFocus.href}", visible ${firstFocus.visible}`);
  check(firstFocus.outline === "solid" && firstFocus.width === "2px",
    `the focus marker reads ${firstFocus.outline} ${firstFocus.width}`);
  await page.keyboard.press("Tab");
  const secondFocus = await page.evaluate(() => document.activeElement?.getAttribute("href") ?? "");
  check(secondFocus === "#market", `the second tab stop reads "${secondFocus}"`);
  await page.keyboard.press("Enter");
  const activated = await page.evaluate(() => location.hash);
  check(activated === "#market", `Enter left the hash at "${activated}"`);

  // ── Silent updates that keep focus ──────────────────────────────
  await page.evaluate(() => {
    window.imageListFixture.events.length = 0;
    document.querySelector("#gallery-default-gallery a").focus();
  });
  await page.evaluate(() => window.imageListFixture.update());
  const updated = await page.evaluate(() => {
    const root = document.getElementById("gallery-default-gallery");
    const active = document.activeElement;
    const host = window.imageListFixture.element();
    return {
      events: window.imageListFixture.events.length,
      caption: root.querySelector("[data-item='dawn'] figcaption")?.textContent ?? "",
      items: root.querySelectorAll("li").length,
      focused: active?.closest("[data-item]")?.getAttribute("data-item") ?? "",
      tag: active?.tagName ?? "",
      elementItems: host.shadowRoot?.querySelectorAll("li").length ?? 0,
    };
  });
  check(updated.events === 0, `a programmatic update emitted ${updated.events} events`);
  check(updated.caption === "Harbour at midday" && updated.items === 5,
    `the update left "${updated.caption}" and ${updated.items} items`);
  check(updated.focused === "dawn" && updated.tag === "A", `the update left focus on "${updated.focused}" (${updated.tag})`);
  check(updated.elementItems === 2, `the element update left ${updated.elementItems} items`);

  // ── Theme changes ───────────────────────────────────────────────
  const rows = [];
  const colours = {};
  for (const entry of THEMES) {
    await page.evaluate(
      ([theme, contrast, mode]) => window.imageListFixture.setTheme(theme, contrast, mode),
      [entry.theme, entry.contrast, entry.mode],
    );
    const data = await page.evaluate(() => {
      const root = document.getElementById("gallery-default-gallery");
      const title = root.querySelector(".mtrl-image-list__title");
      const caption = root.querySelector(".mtrl-image-list__caption");
      return {
        title: getComputedStyle(title).color,
        titleSize: getComputedStyle(title).fontSize,
        caption: getComputedStyle(caption).color,
        captionSize: getComputedStyle(caption).fontSize,
        figure: getComputedStyle(root.querySelector("figure")).backgroundColor,
      };
    });
    colours[entry.name] = data;
    rows.push(`| ${entry.name} | ${hex(data.title)} | ${hex(data.caption)} | ${hex(data.figure)} |`);
    check(rgb(data.title) !== null && rgb(data.caption) !== null && rgb(data.figure) !== null,
      `${entry.name}: the theme colours do not resolve`);
    check(data.titleSize === "14px" && data.captionSize === "12px",
      `${entry.name}: the title and caption type read ${data.titleSize} / ${data.captionSize}`);
  }
  check(hex(colours.light.title) !== hex(colours.dark.title),
    `the title colour stays ${hex(colours.light.title)} in light and dark`);
  check(hex(colours.light.figure) !== hex(colours.dark.figure),
    `the figure colour stays ${hex(colours.light.figure)} in light and dark`);

  // ── Forced colours ─────────────────────────────────────────────
  await page.emulateMedia({ forcedColors: "active" });
  await page.evaluate(() => window.imageListFixture.setTheme("baseline"));
  const forced = await page.evaluate(() => {
    const root = document.getElementById("gallery-default-gallery");
    const figure = root.querySelector("figure");
    const caption = root.querySelector(".mtrl-image-list__caption");
    const image = root.querySelector("img");
    return {
      text: getComputedStyle(root).color,
      caption: getComputedStyle(caption).color,
      border: getComputedStyle(figure).borderStyle,
      borderWidth: getComputedStyle(figure).borderWidth,
      background: getComputedStyle(figure).backgroundColor,
      naturalWidth: image.naturalWidth,
      imageBox: image.getBoundingClientRect().width,
    };
  });
  const forcedSystem = /^rgb\((0, 0, 0|255, 255, 255)\)$/;
  check(forcedSystem.test(forced.text) && forcedSystem.test(forced.caption),
    `forced colours: text reads "${forced.text}" and the caption "${forced.caption}"`);
  check(forced.border === "solid" && forced.borderWidth === "1px", `forced colours: the figure border reads ${forced.border} ${forced.borderWidth}`);
  check(forced.naturalWidth === 320 && forced.imageBox > 0, "forced colours: the image lost its pixels or its box");
  await page.emulateMedia({ forcedColors: "none" });
  await page.evaluate(() => window.imageListFixture.setTheme("baseline"));

  // ── The element ────────────────────────────────────────────────
  const element = await page.evaluate(() => {
    const host = window.imageListFixture.element();
    const root = host.shadowRoot?.querySelector(".mtrl-image-list");
    const list = root?.querySelector("ul");
    return {
      list: list?.tagName ?? "",
      label: list?.getAttribute("aria-label") ?? "",
      items: list?.querySelectorAll("li").length ?? 0,
      title: root?.querySelector(".mtrl-image-list__title")?.textContent ?? "",
      alt: root?.querySelector("img")?.getAttribute("alt") ?? "",
      href: root?.querySelector("a")?.getAttribute("href") ?? "",
    };
  });
  check(element.list === "UL" && element.label === "Element photos" && element.items === 2,
    `the element list reads ${element.list}/${element.label} with ${element.items} items`);
  check(element.title === "Element gallery" && element.alt === "First narrow picture" && element.href === "#narrow-one",
    `the element reads "${element.title}" / "${element.alt}" / "${element.href}"`);

  const identity = await page.evaluate(() => {
    const ids = [...document.querySelectorAll("[id]")].map((node) => node.id);
    return ids.filter((id, at) => ids.indexOf(id) !== at);
  });
  check(identity.length === 0, `duplicate ids: ${identity.join(", ")}`);

  check(errors.length === 0, `page errors: ${errors.join("; ")}`);

  console.log("Image list browser conformance");
  console.log("| Theme | Title | Caption | Figure |");
  console.log("|---|---|---|---|");
  console.log(rows.join("\n"));
  console.log(`Populated: <${populated.tag.toLowerCase()}> labelled "${populated.label}", ${populated.items} items, links ${populated.links.join(" ")}.`);
  console.log(`Layout: wide ${tracks(layout.wideTracks)} tracks at ${Math.round(layout.wideWidth)}px, narrow ${tracks(layout.narrowTracks)} track at ${Math.round(layout.narrowWidth)}px.`);
  console.log(`Long caption: ${Math.round(layout.captionHeight)}px high, overflow ${layout.captionOverflow}px.`);
  console.log(`Keyboard: first "${firstFocus.href}" (${firstFocus.outline} ${firstFocus.width}), second "${secondFocus}", Enter "${activated}".`);
  console.log(`Empty: hidden list, "${empty.text}", ${empty.items} items.`);
  console.log(`Updates: ${updated.events} events, "${updated.caption}", focus "${updated.focused}".`);
  console.log(`Forced colours: text ${hex(forced.text)}, border ${forced.border} ${forced.borderWidth}, image ${forced.naturalWidth}px wide.`);
  console.log(`Element: <${element.list.toLowerCase()}> "${element.label}", ${element.items} items, title "${element.title}".`);

  if (failures.length > 0) {
    console.error(`\n${failures.length} image list check ${failures.length === 1 ? "failure" : "failures"}:`);
    for (const failure of failures) console.error(`- ${failure}`);
    process.exitCode = 1;
  } else {
    console.log("All image list checks passed.");
  }
} finally {
  await browser?.close();
  await server.close();
}
