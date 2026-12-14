// The long list's browser conformance run.
//
// Renders the production fixture in test/browser/long-list.html and checks
// the component at the platform level on a deterministic 1000-row fixture:
// a bounded rendered window, keyed rows and native section headings with
// list/heading semantics, one tab stop, arrow/Home/End keyboard navigation
// across window changes, keyed focus stable across reorder/edit/removal and
// scrolling the rendered window, theme colours and type, forced colours, the
// empty state and the element's shadow rendering.
//
//   bun run build --production && node scripts/check-long-list.mjs
//
// Browser runs hold the server's browser lock; run it as
//   bash ~/repos/team-briefs/conformance-browser-lock.sh builder@material-addons-charts \
//     node scripts/check-long-list.mjs
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { chromium } from "playwright";
import { createServer } from "vite";

const DIST = "dist/components/long-list/index.mjs";
if (!existsSync(DIST)) {
  console.error(`check-long-list: ${DIST} is missing; run \`bun run build --production\` first.`);
  process.exit(2);
}

const server = await createServer({
  configFile: false,
  cacheDir: "node_modules/.vite-long-list",
  optimizeDeps: { entries: ["test/browser/long-list.html"] },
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

const STAGE = "#default-list";
const ROW = `${STAGE} .mtrl-long-list__list-item`;

let browser;
try {
  await server.listen();
  const { port } = server.httpServer.address();
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 760, height: 1400 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${port}/test/browser/long-list.html`);
  await page.waitForFunction(() => window.longListReady === true);
  await page.waitForFunction((selector) => document.querySelectorAll(selector).length > 0, ROW);

  const activeRow = () => page.evaluate(() => {
    const active = document.activeElement;
    return {
      row: active?.getAttribute?.("data-id") ?? null,
      role: active?.getAttribute?.("role") ?? "",
      cls: active?.className ?? "",
      tag: active?.tagName ?? "",
    };
  });
  const waitRow = async (id) => {
    await page.waitForFunction(
      (expected) => document.activeElement?.getAttribute("data-id") === expected,
      id,
      { timeout: 4000 },
    );
  };

  // ── Bounded rendered window on the deterministic 1000-row fixture ──
  const initial = await page.evaluate(() => {
    const root = document.getElementById("default-list");
    const list = root.querySelector(".mtrl-long-list__list");
    const content = root.querySelector(".mtrl-long-list__list-content");
    const wrappers = [...root.querySelectorAll(".mtrl-long-list__list-item")];
    const sorted = wrappers.sort((a, b) => Number(a.getAttribute("data-index")) - Number(b.getAttribute("data-index")));
    return {
      rendered: wrappers.length,
      entries: sorted.length,
      head: sorted.slice(0, 4).map((wrapper) => ({
        role: wrapper.getAttribute("role"),
        id: wrapper.getAttribute("data-id"),
        height: wrapper.style.height,
        heading: wrapper.querySelector("h3")?.textContent ?? null,
        posinset: wrapper.getAttribute("aria-posinset"),
        setsize: wrapper.getAttribute("aria-setsize"),
      })),
      contentRole: content?.getAttribute("role"),
      label: content?.getAttribute("aria-label"),
      tabindex: content?.getAttribute("tabindex"),
      height: list?.style.height,
      title: root.querySelector(".mtrl-long-list__title")?.textContent ?? "",
      summary: root.querySelector(".mtrl-long-list__summary")?.textContent ?? "",
      headingTag: root.querySelector(".mtrl-long-list__heading")?.tagName ?? "",
      firstRow: root.querySelector('[data-id="row-0"]')?.outerHTML.slice(0, 260),
      supports: root.querySelector('[data-id="row-0"] .mtrl-long-list__supporting')?.textContent ?? "",
    };
  });
  check(initial.rendered > 4 && initial.rendered < 50,
    `the initial rendered window has ${initial.rendered} rows for 1000 items`);
  check(initial.contentRole === "list" && initial.label === "Activity rows",
    `the list semantics read role "${initial.contentRole}", label "${initial.label}"`);
  check(initial.tabindex === "0", `the list content tabindex reads "${initial.tabindex}"`);
  check(initial.height === "300px", `the list height reads "${initial.height}"`);
  check(initial.title === "Activity" && initial.summary === "A thousand deterministic rows",
    `the title and summary read "${initial.title}" / "${initial.summary}"`);
  check(initial.head[0]?.role === "presentation" && initial.head[0]?.heading === "Section 1" && initial.headingTag === "H3",
    `the first entry reads ${JSON.stringify(initial.head[0])} (${initial.headingTag})`);
  check(initial.head[0]?.height === "44px", `the heading height reads ${initial.head[0]?.height}`);
  check(initial.head[1]?.role === "listitem" && initial.head[1]?.id === "row-0"
    && initial.head[1]?.posinset === "1" && initial.head[1]?.setsize === "1000"
    && initial.head[1]?.height === "72px",
    `the first row reads ${JSON.stringify(initial.head[1])}`);
  check(initial.supports === "Detail for row 0", `the supporting text reads "${initial.supports}"`);

  // Chromium's accessibility snapshot keeps list and heading roles meaningful.
  let aria = "";
  try {
    aria = await page.locator(STAGE).ariaSnapshot();
  } catch (error) {
    failures.push(`ariaSnapshot failed: ${error.message}`);
  }
  check(/list "Activity rows"/.test(aria) && /heading "Section 1"/.test(aria) && /\[level=3\]/.test(aria),
    `the accessibility snapshot lacks list/heading semantics:\n${aria.slice(0, 300)}`);

  // A section heading mid-scroll keeps heading and presentation semantics.
  await page.evaluate(() => window.longListFixture.scrollTo(6050));
  await page.waitForFunction(() =>
    [...document.querySelectorAll("#default-list .mtrl-long-list__heading")]
      .some((heading) => heading.textContent === "Section 2"), undefined, { timeout: 4000 });
  const midHeading = await page.evaluate(() => {
    const root = document.getElementById("default-list");
    const heading = [...root.querySelectorAll(".mtrl-long-list__heading")]
      .find((node) => node.textContent === "Section 2");
    const wrapper = heading?.closest(".mtrl-long-list__list-item");
    return {
      tag: heading?.tagName ?? "",
      role: wrapper?.getAttribute("role") ?? "",
      tabindex: wrapper?.hasAttribute("tabindex") ?? true,
      text: heading?.textContent ?? "",
    };
  });
  check(midHeading.tag === "H3" && midHeading.role === "presentation" && !midHeading.tabindex
    && midHeading.text === "Section 2",
    `the mid-scroll section heading reads ${JSON.stringify(midHeading)}`);
  await page.evaluate(() => window.longListFixture.backToTop());
  await page.waitForFunction(() =>
    [...document.querySelectorAll("#default-list .mtrl-long-list__heading")]
      .some((heading) => heading.textContent === "Section 1"), undefined, { timeout: 4000 });

  // ── One tab stop and keyboard navigation across the window ──────
  await page.keyboard.press("Tab");
  const entryFocus = await page.evaluate(() => ({
    cls: document.activeElement?.className ?? "",
    stops: [...document.querySelectorAll("#default-list [tabindex]")]
      .filter((node) => node.getAttribute("tabindex") === "0").length,
  }));
  check(entryFocus.cls.includes("mtrl-long-list__list-content"),
    `the first tab stop is "${entryFocus.cls}"`);
  check(entryFocus.stops === 1, `the list has ${entryFocus.stops} tabindex=0 stops`);
  await page.keyboard.press("ArrowDown");
  await waitRow("row-0");
  const firstFocus = await page.evaluate(() => {
    const active = document.activeElement;
    const style = getComputedStyle(active);
    const content = document.querySelector("#default-list .mtrl-long-list__list-content");
    return {
      id: active?.getAttribute("data-id") ?? "",
      role: active?.getAttribute("role") ?? "",
      outline: style.outlineStyle,
      width: style.outlineWidth,
      visible: active?.matches(":focus-visible") ?? false,
      contentTabindex: content?.getAttribute("tabindex") ?? "",
    };
  });
  check(firstFocus.id === "row-0" && firstFocus.role === "listitem",
    `the first focused row reads ${firstFocus.id} / ${firstFocus.role}`);
  check(firstFocus.visible && firstFocus.outline === "solid" && firstFocus.width === "2px",
    `the focused row marker reads ${firstFocus.outline} ${firstFocus.width}, visible ${firstFocus.visible}`);
  check(firstFocus.contentTabindex === "-1",
    `the content tabindex reads "${firstFocus.contentTabindex}" while a row is focused`);

  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await waitRow("row-2");
  await page.keyboard.press("End");
  await waitRow("row-999");
  const atEnd = await page.evaluate(() => {
    const root = document.getElementById("default-list");
    const viewport = root.querySelector(".mtrl-long-list__list-viewport");
    const active = document.activeElement;
    return {
      posinset: active?.getAttribute("aria-posinset") ?? "",
      setsize: active?.getAttribute("aria-setsize") ?? "",
      rendered: root.querySelectorAll(".mtrl-long-list__list-item").length,
      scrollTop: viewport?.scrollTop ?? 0,
    };
  });
  check(atEnd.posinset === "1000" && atEnd.setsize === "1000",
    `the last row reads ${atEnd.posinset}/${atEnd.setsize}`);
  check(atEnd.rendered > 4 && atEnd.rendered < 50 && atEnd.scrollTop > 1000,
    `End left ${atEnd.rendered} rendered rows at scrollTop ${atEnd.scrollTop}`);
  await page.keyboard.press("Home");
  await waitRow("row-0");
  // The overscan band mounts rows just outside the visible viewport; arrow
  // (and page) navigation must scroll them into view, not only focus them.
  const boundaryBefore = await page.evaluate(() => {
    const root = document.getElementById("default-list");
    const viewport = root.querySelector(".mtrl-long-list__list-viewport");
    const port = viewport.getBoundingClientRect();
    const wrapper = root.querySelector('.mtrl-long-list__list-item[data-id="row-5"]');
    const box = wrapper?.getBoundingClientRect();
    return {
      mounted: Boolean(wrapper),
      top: box?.top ?? 0,
      bottom: box?.bottom ?? 0,
      portTop: port.top,
      portBottom: port.bottom,
      scrollTop: viewport.scrollTop,
    };
  });
  check(boundaryBefore.mounted && boundaryBefore.top >= boundaryBefore.portBottom - 0.5,
    `row-5 should be mounted in the overscan outside the viewport: ${JSON.stringify(boundaryBefore)}`);
  await page.keyboard.press("PageDown");
  await waitRow("row-5");
  const boundaryAfter = await page.evaluate(() => {
    const root = document.getElementById("default-list");
    const viewport = root.querySelector(".mtrl-long-list__list-viewport");
    const port = viewport.getBoundingClientRect();
    const active = document.activeElement;
    const box = active.getBoundingClientRect();
    return {
      scrollTop: viewport.scrollTop,
      top: box.top,
      bottom: box.bottom,
      portTop: port.top,
      portBottom: port.bottom,
      visible: box.top >= port.top - 0.5 && box.bottom <= port.bottom + 0.5,
    };
  });
  check(boundaryAfter.scrollTop > boundaryBefore.scrollTop && boundaryAfter.visible,
    `PageDown to the mounted overscan row left scrollTop ${boundaryAfter.scrollTop} and visible ${boundaryAfter.visible}`);
  await page.keyboard.press("Home");
  await waitRow("row-0");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  await waitRow("row-0");
  check((await activeRow()).row === "row-0", "Home/Arrow keys left the first row unfocused");

  // Arrow past the initial window; focus follows into the new window.
  for (let step = 1; step <= 14; step += 1) {
    await page.keyboard.press("ArrowDown");
    await page.waitForFunction(
      (index) => document.activeElement?.getAttribute("data-id") === `row-${index}`,
      step,
      { timeout: 3000 },
    );
  }
  const afterArrows = await page.evaluate(() => {
    const root = document.getElementById("default-list");
    const viewport = root.querySelector(".mtrl-long-list__list-viewport");
    return {
      rendered: root.querySelectorAll(".mtrl-long-list__list-item").length,
      scrollTop: viewport?.scrollTop ?? 0,
      ids: [...root.querySelectorAll(".mtrl-long-list__list-item")]
        .map((node) => node.getAttribute("data-id")).slice(0, 30),
    };
  });
  check(afterArrows.rendered > 4 && afterArrows.rendered < 50,
    `arrow navigation left ${afterArrows.rendered} rendered rows`);
  check(afterArrows.scrollTop > 200 && afterArrows.ids.includes("row-14"),
    `arrow navigation scrolled to ${afterArrows.scrollTop} without row-14 in the window`);

  // ── Keyed focus across update, reorder and removal ──────────────
  await page.evaluate(() => window.longListFixture.reorder("row-14"));
  await waitRow("row-14");
  const reordered = await page.evaluate(() => {
    const root = document.getElementById("default-list");
    const active = document.activeElement;
    const viewport = root.querySelector(".mtrl-long-list__list-viewport");
    return {
      id: active?.getAttribute("data-id") ?? "",
      posinset: active?.getAttribute("aria-posinset") ?? "",
      setsize: active?.getAttribute("aria-setsize") ?? "",
      rendered: root.querySelectorAll(".mtrl-long-list__list-item").length,
      scrollTop: viewport?.scrollTop ?? 0,
      connected: active?.isConnected ?? false,
    };
  });
  check(reordered.id === "row-14" && reordered.connected,
    `the reorder lost focus to ${reordered.id} (connected ${reordered.connected})`);
  check(reordered.posinset === "1000" && reordered.setsize === "1000",
    `the reordered row reads ${reordered.posinset}/${reordered.setsize}`);
  check(reordered.rendered > 4 && reordered.rendered < 50 && reordered.scrollTop > 1000,
    `the reorder left ${reordered.rendered} rows at scrollTop ${reordered.scrollTop}`);

  await page.evaluate(() => window.longListFixture.edit("row-14", "Row 14 edited"));
  await page.waitForFunction(() =>
    document.activeElement?.querySelector(".mtrl-long-list__headline")?.textContent === "Row 14 edited");
  const edited = await activeRow();
  check(edited.row === "row-14", `the edit lost focus to ${edited.row}`);

  await page.evaluate(() => window.longListFixture.remove("row-14"));
  await page.waitForFunction(() => document.activeElement?.getAttribute("data-id") === "row-999");
  const removed = await page.evaluate(() => ({
    id: document.activeElement?.getAttribute("data-id") ?? "",
    posinset: document.activeElement?.getAttribute("aria-posinset") ?? "",
    setsize: document.activeElement?.getAttribute("aria-setsize") ?? "",
  }));
  check(removed.id === "row-999" && removed.posinset === "999" && removed.setsize === "999",
    `removing the focused row left ${JSON.stringify(removed)}`);

  await page.evaluate(() => window.longListFixture.reset());
  await page.evaluate(() => {
    const content = document.querySelector("#default-list .mtrl-long-list__list-content");
    content.focus();
  });
  await page.keyboard.press("Home");
  await waitRow("row-0");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await waitRow("row-2");

  // ── Focus across scrolling window changes ───────────────────────
  await page.evaluate(() => window.longListFixture.scrollTo(50000));
  await page.waitForFunction(() => {
    const root = document.getElementById("default-list");
    const rendered = [...root.querySelectorAll(".mtrl-long-list__list-item")]
      .some((node) => node.getAttribute("data-id") === "row-2");
    return !rendered && document.activeElement?.classList.contains("mtrl-long-list__list-content");
  }, undefined, { timeout: 4000 });
  const parked = await page.evaluate(() => ({
    cls: document.activeElement?.className ?? "",
    rendered: document.querySelectorAll("#default-list .mtrl-long-list__list-item").length,
  }));
  check(parked.cls.includes("mtrl-long-list__list-content") && parked.rendered < 50,
    `scrolling away left focus on "${parked.cls}" with ${parked.rendered} rows`);
  await page.evaluate(() => window.longListFixture.backToTop());
  await waitRow("row-2");
  const restoredRow = (await activeRow()).row;
  check(restoredRow === "row-2", "scrolling back did not restore focus to row-2");

  // ── Theme changes ───────────────────────────────────────────────
  const rowsTable = [];
  const colours = {};
  for (const entry of THEMES) {
    await page.evaluate(
      ([theme, contrast, mode]) => window.longListFixture.setTheme(theme, contrast, mode),
      [entry.theme, entry.contrast, entry.mode],
    );
    await page.waitForTimeout(40);
    const data = await page.evaluate(() => {
      const root = document.getElementById("default-list");
      const title = root.querySelector(".mtrl-long-list__title");
      const headline = root.querySelector('[data-id="row-0"] .mtrl-long-list__headline');
      const supporting = root.querySelector('[data-id="row-0"] .mtrl-long-list__supporting');
      const heading = root.querySelector(".mtrl-long-list__heading");
      return {
        title: getComputedStyle(title).color,
        headline: getComputedStyle(headline).color,
        supporting: getComputedStyle(supporting).color,
        heading: getComputedStyle(heading).color,
        headlineSize: getComputedStyle(headline).fontSize,
        headingSize: getComputedStyle(heading).fontSize,
        background: getComputedStyle(root.querySelector(".mtrl-long-list__list")).backgroundColor,
      };
    });
    colours[entry.name] = data;
    rowsTable.push(`| ${entry.name} | ${hex(data.title)} | ${hex(data.headline)} | ${hex(data.background)} |`);
    check(rgb(data.title) !== null && rgb(data.headline) !== null && rgb(data.supporting) !== null
      && rgb(data.heading) !== null && rgb(data.background) !== null,
      `${entry.name}: the theme colours do not resolve`);
    check(data.headlineSize === "16px" && data.headingSize === "14px",
      `${entry.name}: the row type reads ${data.headlineSize} / ${data.headingSize}`);
  }
  check(hex(colours.light.headline) !== hex(colours.dark.headline),
    `the row colour stays ${hex(colours.light.headline)} in light and dark`);
  check(hex(colours.light.background) !== hex(colours.dark.background),
    `the list background stays ${hex(colours.light.background)} in light and dark`);

  // ── Forced colours ─────────────────────────────────────────────
  await page.emulateMedia({ forcedColors: "active" });
  await page.evaluate(() => window.longListFixture.setTheme("baseline"));
  await page.waitForTimeout(40);
  const forced = await page.evaluate(() => {
    const root = document.getElementById("default-list");
    const list = root.querySelector(".mtrl-long-list__list");
    const active = document.activeElement;
    const style = getComputedStyle(active);
    return {
      text: getComputedStyle(root.querySelector('[data-id="row-0"] .mtrl-long-list__headline')).color,
      heading: getComputedStyle(root.querySelector(".mtrl-long-list__heading")).color,
      border: getComputedStyle(list).borderStyle,
      borderWidth: getComputedStyle(list).borderWidth,
      outline: style.outlineStyle,
      outlineWidth: style.outlineWidth,
      rowId: active?.getAttribute("data-id") ?? "",
      rendered: root.querySelectorAll(".mtrl-long-list__list-item").length,
    };
  });
  const forcedSystem = /^rgb\((0, 0, 0|255, 255, 255)\)$/;
  check(forcedSystem.test(forced.text) && forcedSystem.test(forced.heading),
    `forced colours: headline "${forced.text}", heading "${forced.heading}"`);
  check(forced.border === "solid" && forced.borderWidth === "1px",
    `forced colours: the list border reads ${forced.border} ${forced.borderWidth}`);
  check(forced.outline === "solid" && forced.outlineWidth === "2px" && forced.rowId === "row-2",
    `forced colours: the focused row reads ${forced.rowId}, outline ${forced.outline} ${forced.outlineWidth}`);
  await page.emulateMedia({ forcedColors: "none" });
  await page.evaluate(() => window.longListFixture.setTheme("baseline"));
  await page.waitForTimeout(40);

  // ── Pointer focus and silent updates ───────────────────────────
  await page.locator('#default-list .mtrl-long-list__list-item[data-id="row-5"] .mtrl-long-list__row').click();
  await waitRow("row-5");
  const clicked = await activeRow();
  check(clicked.row === "row-5" && clicked.role === "listitem",
    `clicking row-5 focused ${clicked.row}`);
  const events = await page.evaluate(() => window.longListFixture.events.length);
  check(events === 0, `programmatic updates emitted ${events} custom events`);

  // ── Empty state ─────────────────────────────────────────────────
  const empty = await page.evaluate(() => {
    const root = document.getElementById("empty-list");
    const message = root.querySelector(".mtrl-long-list__empty");
    return {
      text: message?.textContent ?? "",
      visible: message ? message.getBoundingClientRect().height > 0 : false,
      hiddenList: root.querySelector(".mtrl-long-list__list")?.hidden ?? false,
      rendered: root.querySelectorAll(".mtrl-long-list__list-item").length,
    };
  });
  check(empty.text === "No items" && empty.visible && empty.hiddenList && empty.rendered === 0,
    `the empty state reads ${JSON.stringify(empty)}`);

  // ── The element ────────────────────────────────────────────────
  const element = await page.evaluate(() => {
    const host = window.longListFixture.element();
    const root = host.shadowRoot?.querySelector(".mtrl-long-list");
    const content = root?.querySelector(".mtrl-long-list__list-content");
    return {
      role: content?.getAttribute("role") ?? "",
      label: content?.getAttribute("aria-label") ?? "",
      title: root?.querySelector(".mtrl-long-list__title")?.textContent ?? "",
      height: root?.querySelector(".mtrl-long-list__list")?.style.height ?? "",
      heading: root?.querySelector("h3.mtrl-long-list__heading")?.textContent ?? "",
      rows: root?.querySelectorAll('[role="listitem"]').length ?? 0,
      rendered: root?.querySelectorAll(".mtrl-long-list__list-item").length ?? 0,
    };
  });
  check(element.role === "list" && element.label === "Element rows" && element.title === "Element list",
    `the element list reads ${JSON.stringify(element)}`);
  check(element.height === "280px" && element.heading === "Section 1" && element.rendered > 3 && element.rendered < 30,
    `the element height/heading/window read ${element.height} / ${element.heading} / ${element.rendered}`);
  await page.evaluate(() => {
    const host = window.longListFixture.element();
    host.shadowRoot.querySelector(".mtrl-long-list__list-content").focus();
  });
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.waitForFunction(() =>
    window.longListFixture.element().shadowRoot.activeElement?.getAttribute("data-id") === "row-2");
  await page.evaluate(() => window.longListFixture.updateElement("Row 2 edited"));
  await page.waitForFunction(() => {
    const host = window.longListFixture.element();
    return host.shadowRoot.activeElement?.getAttribute("data-id") === "row-2"
      && host.shadowRoot.querySelector('[data-id="row-2"] .mtrl-long-list__headline')?.textContent === "Row 2 edited";
  });
  const elementFocus = await page.evaluate(() => window.longListFixture.element().shadowRoot.activeElement?.getAttribute("data-id") ?? "");
  check(elementFocus === "row-2", `the element update left focus on "${elementFocus}"`);

  const identity = await page.evaluate(() => {
    const ids = [...document.querySelectorAll("[id]")].map((node) => node.id);
    return ids.filter((id, at) => ids.indexOf(id) !== at);
  });
  check(identity.length === 0, `duplicate ids: ${identity.join(", ")}`);
  check(errors.length === 0, `page errors: ${errors.join("; ")}`);

  console.log("Long list browser conformance");
  console.log("| Theme | Title | Headline | List |");
  console.log("|---|---|---|---|");
  console.log(rowsTable.join("\n"));
  console.log(`Window: ${initial.rendered} rendered rows of 1000 initially, ${afterArrows.rendered} after arrow navigation to row-14.`);
  console.log(`Semantics: role=list "${initial.label}", first heading ${initial.headingTag} "Section 1", rows listitem 1/1000; mid-scroll ${midHeading.tag} "Section 2" in a presentation row.`);
  console.log(`Keyboard: Tab -> content; arrows -> row-0..row-14; End -> row-999; Home -> row-0; focus marker ${firstFocus.outline} ${firstFocus.width}.`);
  console.log(`Overscan boundary: row-5 mounted at ${Math.round(boundaryBefore.top)} below viewport ${Math.round(boundaryBefore.portBottom)}; PageDown scrolled to ${boundaryAfter.scrollTop} with row visible.`);
  console.log(`Reorder: row-14 stayed focused at ${reordered.posinset}/${reordered.setsize} with ${reordered.rendered} rendered; edit focused "${edited.row}"; removal fell to "${removed.id}".`);
  console.log(`Window change: scrolled away parked focus on "${parked.cls}"; scroll back focused "${restoredRow}".`);
  console.log(`Forced colours: headline ${hex(forced.text)}, border ${forced.border} ${forced.borderWidth}, focused "${forced.rowId}" outline ${forced.outline} ${forced.outlineWidth}.`);
  console.log(`Element: <ul> "${element.label}", ${element.rows} rows mounted, ${element.rendered} rendered, focus "${elementFocus}".`);
  console.log(`Empty: "${empty.text}"; custom events: ${events}.`);

  if (failures.length > 0) {
    console.error(`\n${failures.length} long list check ${failures.length === 1 ? "failure" : "failures"}:`);
    for (const failure of failures) console.error(`- ${failure}`);
    process.exitCode = 1;
  } else {
    console.log("All long list checks passed.");
  }
} finally {
  await browser?.close();
  await server.close();
}
