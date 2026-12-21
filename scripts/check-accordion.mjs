// The accordion's browser conformance run.
//
// Verifies the table look and Drawer reveal motion in Chromium and WebKit:
// geometry against the static table reference and md3.io conformance summary,
// row surfaces and dividers, hover/focus/press states with the real core
// ripple, the 0fr -> 1fr reveal with scaleY and chevron sync, inert panels and
// focus return, single/multiple expansion, keyboard navigation, options,
// RTL, reduced motion, forced colours, the table layout (roles, geometry,
// sorting, sub-rows, total and rich-panel reflow), the md3.io conformance
// summary demo, zero axe violations and a clean demo.
//
//   bun run build --production && node scripts/check-accordion.mjs
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { chromium, webkit } from "playwright";
import * as sass from "sass";
import { createServer } from "vite";
import { MATERIAL_DEPS } from "./vite-deps.mjs";

const fixture = "test/browser/accordion.html";
const gallery = "test/browser/accordion-variants.html";
const reference = "test/browser/accordion-table-reference.html";
const demo = "test/browser/accordion-demo.html";
const table = "test/browser/accordion-table.html";
const conformance = "test/browser/accordion-conformance.html";
const engines = { chromium, webkit };
const args = process.argv.slice(2);
const names = args.filter((arg) => !arg.startsWith("--"));
const screenshots = args.find((arg) => arg.startsWith("--screenshots="))?.slice("--screenshots=".length);
for (const name of names) assert.ok(Object.hasOwn(engines, name), `Unknown browser: ${name}`);

const js = readFileSync("dist/components/accordion/index.mjs");
const css = Buffer.from(sass.compile("src/styles/components/_accordion.scss", {
  loadPaths: ["node_modules"], style: "compressed", logger: sass.Logger.silent,
}).css);
for (const [label, bytes, ceiling] of [["JS", js, 4608], ["CSS", css, 1536]]) {
  const size = gzipSync(bytes, { level: 9 }).length;
  console.log(`Accordion ${label}: ${bytes.length} B raw, ${size} B gzip (budget ${ceiling} B)`);
  assert.ok(size < ceiling, `${label} exceeds the ${ceiling} B gzip budget`);
}

const axeSource = readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
const server = await createServer({
  configFile: false,
  optimizeDeps: { include: MATERIAL_DEPS, entries: [fixture, gallery, reference, demo, table, conformance] },
  server: { host: "127.0.0.1", port: 0, hmr: false },
});

try {
  await server.listen();
  const base = `http://127.0.0.1:${server.httpServer.address().port}`;
  if (screenshots) mkdirSync(screenshots, { recursive: true });
  const failed = [];
  for (const name of names.length ? names : Object.keys(engines)) {
    const browser = await engines[name].launch();
    try {
      await runEngine(name, browser, base);
      console.log(`${name}: table look, Drawer motion, states, keyboard, options, table layout, rich panels, conformance summary, RTL, reduced motion, forced colours and axe passed`);
    } catch (error) {
      failed.push(error instanceof Error ? error.message : String(error));
    } finally {
      await browser.close();
    }
  }
  if (failed.length) throw new Error(failed.join("\n"));
} finally {
  await server.close();
}

async function runEngine(name, browser, base) {
  const page = await browser.newPage({ viewport: { width: 960, height: 780 } });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") errors.push(`${message.type()}: ${message.text()}`);
  });
  const failures = [];
  const ok = (condition, message) => { if (!condition) failures.push(message); };
  const gotoFixture = async (search = "") => {
    await page.goto(`${base}/${fixture}${search}`);
    await page.waitForFunction(() => window.accordionReady === true);
  };

  // Reference geometry from the static table reference and md3.io summary styling.
  await page.goto(`${base}/${reference}`);
  await page.waitForFunction(() => window.accordionReferenceReady === true);
  const ref = await page.evaluate(() => {
    const style = (node) => {
      const css = getComputedStyle(node);
      return {
        fontSize: css.fontSize, lineHeight: css.lineHeight, fontWeight: css.fontWeight,
        letterSpacing: css.letterSpacing, color: css.color, backgroundColor: css.backgroundColor,
        paddingTop: css.paddingTop, paddingRight: css.paddingRight, paddingBottom: css.paddingBottom,
        paddingLeft: css.paddingLeft, borderBottomColor: css.borderBottomColor,
        minHeight: css.minHeight, height: `${node.getBoundingClientRect().height}px`,
      };
    };
    const table = document.querySelector("#addons table");
    return {
      table: style(table),
      caption: style(table.querySelector("caption")),
      thead: style(table.querySelector("thead")),
      th: style(table.querySelector("thead th")),
      td: style(table.querySelector("tbody td")),
      summaryRow: style(document.querySelector(".summary-row__main")),
      summaryContainer: style(document.querySelector(".summary-rows")),
      summaryDetail: style(document.querySelector(".summary-detail")),
      summaryHead: [...document.querySelectorAll(".summary-colhead > *")].map((node) => node.textContent.trim()),
      summaryRows: [...document.querySelectorAll(".summary-row__main")].map((row) => [...row.children].map((node) => node.textContent.trim())),
      summaryDetailText: document.querySelector(".summary-detail")?.textContent.trim(),
    };
  });
  ok(ref.summaryRow.height === "64px" && ref.summaryRow.minHeight === "64px", `${name}: reference summary row is ${ref.summaryRow.height}/${ref.summaryRow.minHeight}`);
  ok(ref.td.paddingTop === "12px" && ref.td.paddingRight === "16px", `${name}: reference table padding reads ${ref.td.paddingTop}/${ref.td.paddingRight}`);
  ok(ref.td.fontSize === "14px" && ref.td.lineHeight === "20px" && ref.td.fontWeight === "400", `${name}: reference table row type reads ${ref.td.fontSize}/${ref.td.lineHeight}/${ref.td.fontWeight}`);

  // Initial table look and semantics.
  await gotoFixture("?support&badge&icon");
  const initial = await page.evaluate(() => {
    const root = document.querySelector("#mount .mtrl-accordion");
    const billing = document.querySelector("#mount .mtrl-accordion__header");
    const title = billing.querySelector(".mtrl-accordion__title");
    const description = billing.querySelector(".mtrl-accordion__description");
    const badge = billing.querySelector(".mtrl-accordion__badge");
    const icon = billing.querySelector(".mtrl-accordion__icon");
    const chevron = billing.querySelector(".mtrl-accordion__chevron");
    const svg = chevron.querySelector("svg");
    const panel = document.querySelector("#mount .mtrl-accordion__panel");
    const heading = billing.closest(".mtrl-accordion__heading");
    const css = getComputedStyle(billing);
    const line = getComputedStyle(heading, "::after");
    const descCss = getComputedStyle(description);
    const indicator = billing.querySelector(".mtrl-accordion__indicator");
    return {
      h1: document.querySelector("h1")?.textContent,
      h2: document.querySelector("h2")?.textContent,
      headings: document.querySelectorAll("h3.mtrl-accordion__heading").length,
      rootClass: root.className,
      rootBg: getComputedStyle(root).backgroundColor,
      rootColor: getComputedStyle(root).color,
      header: {
        tag: billing.tagName, type: billing.type, height: billing.getBoundingClientRect().height,
        paddingTop: css.paddingTop, paddingRight: css.paddingRight, paddingBottom: css.paddingBottom,
        paddingLeft: css.paddingLeft, gap: css.columnGap, fontSize: css.fontSize, lineHeight: css.lineHeight,
        fontWeight: css.fontWeight, letterSpacing: css.letterSpacing, color: css.color,
        background: css.backgroundColor, title: title.textContent, titleId: title.id,
        ariaExpanded: billing.getAttribute("aria-expanded"), controls: billing.getAttribute("aria-controls"),
        labelledby: billing.getAttribute("aria-labelledby"), describedby: billing.getAttribute("aria-describedby"),
        description: { text: description.textContent, id: description.id, fontSize: descCss.fontSize, lineHeight: descCss.lineHeight },
        badge: { text: badge.textContent, id: badge.id },
        icon: { width: icon.getBoundingClientRect().width, height: icon.getBoundingClientRect().height },
        chevron: { width: chevron.getBoundingClientRect().width, marginInlineEnd: getComputedStyle(chevron).marginInlineEnd, transform: getComputedStyle(chevron).transform },
        svg: { width: svg.getBoundingClientRect().width, height: svg.getBoundingClientRect().height },
        indicator: { before: getComputedStyle(indicator, "::before").content, afterOpacity: getComputedStyle(indicator, "::after").opacity },
      },
      divider: { content: line.content, height: line.height, color: line.backgroundColor, start: line.insetInlineStart || line.left },
      panel: { id: panel.id, role: panel.getAttribute("role"), labelledby: panel.getAttribute("aria-labelledby"), inert: panel.inert, visibility: getComputedStyle(panel).visibility },
      disabled: (() => {
        const button = document.querySelectorAll("#mount .mtrl-accordion__header")[1];
        const css = getComputedStyle(button);
        return { disabled: button.disabled, opacity: css.opacity, pointerEvents: css.pointerEvents };
      })(),
      split: (() => {
        const action = [...document.querySelectorAll("#mount .mtrl-accordion__header")].find((node) => node.textContent.includes("Reports"));
        const toggle = document.querySelector("#mount .mtrl-accordion__toggle");
        return {
          sameParent: action.parentElement === toggle.parentElement,
          actionExpanded: action.getAttribute("aria-expanded"),
          toggleLabel: toggle.getAttribute("aria-label"),
          toggleExpanded: toggle.getAttribute("aria-expanded"),
        };
      })(),
      renders: window.fixture.renders(),
    };
  });
  ok(initial.h1 === "Accordion" && initial.h2 === "Workshop settings", `${name}: headings read ${initial.h1}/${initial.h2}`);
  ok(initial.headings === 4, `${name}: expected 4 h3 headings, found ${initial.headings}`);
  ok(initial.rootClass.includes("mtrl-accordion-list") && initial.rootClass.includes("mtrl-accordion--surface") && initial.rootClass.includes("mtrl-accordion--sections"), `${name}: root class reads ${initial.rootClass}`);
  ok(initial.rootBg === ref.table.backgroundColor, `${name}: root background ${initial.rootBg} != table ${ref.table.backgroundColor}`);
  ok(initial.rootColor === ref.td.color, `${name}: root colour ${initial.rootColor} != table text ${ref.td.color}`);
  ok(initial.header.tag === "BUTTON" && initial.header.type === "button", `${name}: header is ${initial.header.tag}/${initial.header.type}`);
  ok(Math.abs(initial.header.height - parseFloat(ref.summaryRow.height)) <= 0.5, `${name}: header height ${initial.header.height} != summary row ${ref.summaryRow.height}`);
  ok(initial.header.paddingTop === ref.td.paddingTop && initial.header.paddingBottom === ref.td.paddingBottom
    && initial.header.paddingLeft === ref.td.paddingLeft && initial.header.paddingRight === ref.td.paddingRight,
  `${name}: header padding ${initial.header.paddingTop} ${initial.header.paddingRight} != table ${ref.td.paddingTop} ${ref.td.paddingRight}`);
  ok(initial.header.fontSize === ref.td.fontSize && initial.header.lineHeight === ref.td.lineHeight
    && initial.header.fontWeight === ref.td.fontWeight && initial.header.letterSpacing === ref.td.letterSpacing,
  `${name}: header type reads ${initial.header.fontSize}/${initial.header.lineHeight}/${initial.header.fontWeight}/${initial.header.letterSpacing} vs table ${ref.td.fontSize}/${ref.td.lineHeight}/${ref.td.fontWeight}/${ref.td.letterSpacing}`);
  ok(initial.header.background === "rgba(0, 0, 0, 0)", `${name}: header background reads ${initial.header.background}`);
  ok(initial.header.title === "Billing" && initial.header.ariaExpanded === "false" && initial.header.controls === initial.panel.id,
    `${name}: header ARIA reads ${JSON.stringify(initial.header)}`);
  ok(initial.header.labelledby === null && initial.header.describedby === null,
    `${name}: header carries explicit label attributes ${initial.header.labelledby}/${initial.header.describedby}`);
  ok(initial.header.description.text === "Invoices and payment methods" && initial.header.description.fontSize === "12px" && initial.header.description.lineHeight === "16px",
    `${name}: description reads ${JSON.stringify(initial.header.description)}`);
  ok(initial.header.badge.text === "2" && initial.header.icon.width === 24 && initial.header.icon.height === 24,
    `${name}: badge/icon read ${JSON.stringify({ badge: initial.header.badge, icon: initial.header.icon })}`);
  ok(initial.header.chevron.width === 24 && initial.header.chevron.marginInlineEnd === "0px"
    && /^(none|matrix\(1, 0, 0, 1, 0, 0\))$/.test(initial.header.chevron.transform)
    && initial.header.svg.width === 24 && initial.header.svg.height === 24,
  `${name}: chevron reads ${JSON.stringify(initial.header.chevron)}/${JSON.stringify(initial.header.svg)}`);
  ok(initial.header.indicator.before === "none" && initial.header.indicator.afterOpacity === "0", `${name}: indicator reads ${JSON.stringify(initial.header.indicator)}`);
  ok(initial.divider.content === "\"\"" && initial.divider.height === "1px" && initial.divider.color === ref.td.borderBottomColor && initial.divider.start === "0px",
    `${name}: divider reads ${JSON.stringify(initial.divider)} vs table ${ref.td.borderBottomColor}`);
  ok(initial.panel.role === "region" && initial.panel.labelledby === initial.header.titleId && initial.panel.inert === true
    && initial.panel.visibility === "hidden" && initial.renders === 0,
  `${name}: closed panel reads ${JSON.stringify(initial.panel)} renders ${initial.renders}`);
  ok(initial.disabled.disabled === true && initial.disabled.opacity === "0.38" && initial.disabled.pointerEvents === "none",
    `${name}: disabled reads ${JSON.stringify(initial.disabled)}`);
  ok(initial.split.sameParent && initial.split.actionExpanded === null && initial.split.toggleLabel === "Toggle Reports" && initial.split.toggleExpanded === "false",
    `${name}: split reads ${JSON.stringify(initial.split)}`);

  // States, ripple, reveal, inert and focus return.
  const billing = page.getByRole("button", { name: /^Billing/ });
  const settings = page.getByRole("button", { name: /^Account settings/ });
  await page.evaluate(() => window.fixture.accordion.element.style.setProperty("--mtrl-accordion-motion-duration", "600ms"));
  await billing.hover();
  await page.waitForFunction(() => getComputedStyle(document.querySelector(".mtrl-accordion__indicator"), "::after").opacity === "0.08");
  const box = await billing.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForFunction(() => document.querySelectorAll(".mtrl-ripple-wave.active:not(.fade-out)").length > 0);
  const pressed = await page.evaluate(() => {
    const button = document.querySelector("#mount .mtrl-accordion__header");
    return {
      waves: button.querySelectorAll(".mtrl-ripple > .mtrl-ripple-wave.active:not(.fade-out)").length,
      layer: getComputedStyle(button.querySelector(".mtrl-accordion__indicator"), "::after").opacity,
    };
  });
  ok(pressed.waves === 1 && pressed.layer === "0", `${name}: ripple press reads ${JSON.stringify(pressed)}`);
  await page.mouse.up();
  await page.waitForFunction(() => document.querySelector("#mount .mtrl-accordion__header").getAttribute("aria-expanded") === "true");
  const opening = await page.evaluate(() => {
    const root = document.querySelector("#mount .mtrl-accordion");
    const panel = document.querySelector("#mount .mtrl-accordion__panel");
    const inner = panel.querySelector(".mtrl-accordion__panel-inner");
    const chevron = document.querySelector("#mount .mtrl-accordion__chevron");
    const button = document.querySelector("#mount .mtrl-accordion__header");
    return {
      panel: { inert: panel.inert, visibility: getComputedStyle(panel).visibility, overflow: getComputedStyle(panel).overflowY, transition: getComputedStyle(panel).transitionDuration.split(",")[0].trim() },
      inner: { overflow: getComputedStyle(inner).overflowY, transition: getComputedStyle(inner).transitionDuration.split(",")[0].trim() },
      chevron: { transition: getComputedStyle(chevron).transitionDuration.split(",")[0].trim() },
      button: { transition: getComputedStyle(button).transitionDuration.split(",")[0].trim() },
      render: window.fixture.renders(),
      download: Boolean(document.querySelector("#mount .mtrl-accordion__content button")?.textContent === "Download invoice"),
      motionVariable: root.style.getPropertyValue("--mtrl-accordion-motion-duration"),
    };
  });
  ok(opening.panel.inert === false && opening.panel.visibility === "visible" && opening.render === 1 && opening.download,
    `${name}: opening reads ${JSON.stringify(opening)}`);
  ok(opening.panel.overflow === "hidden" && opening.inner.overflow === "visible", `${name}: reveal clipping reads ${opening.panel.overflow}/${opening.inner.overflow}`);
  ok(opening.panel.transition === "0.6s" && opening.inner.transition === "0.6s" && opening.chevron.transition === "0.6s",
    `${name}: reveal timing reads ${JSON.stringify(opening)}`);
  await page.waitForFunction(() => {
    const panel = document.querySelector("#mount .mtrl-accordion__panel");
    const inner = panel.querySelector(".mtrl-accordion__panel-inner");
    const opacity = Number(getComputedStyle(inner).opacity);
    const scale = new DOMMatrixReadOnly(getComputedStyle(inner).transform).d;
    return panel.getBoundingClientRect().height > 0 && opacity > 0 && opacity < 1 && scale > 0 && scale < 1;
  });
  await page.waitForFunction(() => getComputedStyle(document.querySelector("#mount .mtrl-accordion__panel-inner")).opacity === "1");
  ok(await page.evaluate(() => Math.abs(1 + new DOMMatrixReadOnly(getComputedStyle(document.querySelector("#mount .mtrl-accordion__chevron")).transform).a) < 0.001),
    `${name}: chevron did not rotate 180 degrees`);
  await page.evaluate(() => document.querySelector("#mount .mtrl-accordion__content button").focus());
  await page.evaluate(() => window.fixture.accordion.close("billing"));
  const closed = await page.evaluate(() => {
    const button = document.querySelector("#mount .mtrl-accordion__header");
    const panel = document.querySelector("#mount .mtrl-accordion__panel");
    return {
      active: document.activeElement === button,
      expanded: button.getAttribute("aria-expanded"),
      inert: panel.inert,
      render: window.fixture.renders(),
      changes: window.fixture.changes,
    };
  });
  ok(closed.active && closed.expanded === "false" && closed.inert === true && closed.render === 1 && closed.changes.some((entry) => entry[0] === "close"),
    `${name}: closing reads ${JSON.stringify(closed)}`);
  await page.waitForFunction(() => getComputedStyle(document.querySelector("#mount .mtrl-accordion__panel")).visibility === "hidden");
  await billing.click();
  ok(await page.evaluate(() => window.fixture.renders()) === 1, `${name}: lazy content rendered again`);
  await settings.click();
  await page.waitForFunction(() => document.querySelectorAll("#mount .mtrl-accordion__header")[2].getAttribute("aria-expanded") === "true");
  const single = await page.evaluate(() => {
    const headers = [...document.querySelectorAll("#mount .mtrl-accordion__header")];
    return { expanded: headers.map((button) => button.getAttribute("aria-expanded")), changes: window.fixture.changes };
  });
  ok(single.expanded[0] === "false" && single.expanded[2] === "true"
    && single.changes.some((entry) => entry[0] === "close" && entry[1] === "billing"),
  `${name}: single expansion reads ${JSON.stringify(single)}`);
  const shadow = await page.evaluate(() => window.fixture.mountShadow());
  ok(shadow.focusReturned === true && shadow.open.join(",") === "two", `${name}: shadow focus return reads ${JSON.stringify(shadow)}`);

  // Split controls and keyboard traversal.
  await gotoFixture("?support");
  const split = page.getByRole("button", { name: "Reports", exact: true });
  const splitToggle = page.getByRole("button", { name: "Toggle Reports", exact: true });
  await split.click();
  ok(await page.evaluate(() => window.fixture.actions()) === 1 && !(await page.evaluate(() => window.fixture.accordion.isOpen("reports"))),
    `${name}: split action toggled the section`);
  await splitToggle.click();
  ok(await page.evaluate(() => window.fixture.actions()) === 1 && await page.evaluate(() => window.fixture.accordion.isOpen("reports")),
    `${name}: split toggle changed the action count or did not open`);
  await splitToggle.hover();
  const tbox = await splitToggle.boundingBox();
  await page.mouse.move(tbox.x + tbox.width / 2, tbox.y + tbox.height / 2);
  await page.mouse.down();
  const splitPress = await page.evaluate(() => ({
    toggleWaves: document.querySelectorAll("#mount .mtrl-accordion__toggle .mtrl-ripple-wave.active:not(.fade-out)").length,
    actionWaves: document.querySelectorAll("#mount .mtrl-accordion__header .mtrl-ripple-wave.active:not(.fade-out)").length,
  }));
  await page.mouse.up();
  ok(splitPress.toggleWaves === 1 && splitPress.actionWaves === 0, `${name}: split ripple reads ${JSON.stringify(splitPress)}`);
  await gotoFixture();
  await page.keyboard.press("Tab");
  ok(await page.evaluate(() => document.activeElement?.textContent?.includes("Billing")), `${name}: first tab stop is not Billing`);
  await page.keyboard.press("ArrowDown");
  ok(await page.evaluate(() => document.activeElement?.textContent?.includes("Account settings")), `${name}: ArrowDown did not skip the disabled row`);
  await page.keyboard.press("ArrowDown");
  ok(await page.evaluate(() => document.activeElement?.getAttribute("aria-label") === "Toggle Reports"), `${name}: ArrowDown did not reach the split toggle`);
  await page.keyboard.press("Home");
  ok(await page.evaluate(() => document.activeElement?.textContent?.includes("Billing")), `${name}: Home did not return to Billing`);
  await page.keyboard.press("End");
  ok(await page.evaluate(() => document.activeElement?.getAttribute("aria-label") === "Toggle Reports"), `${name}: End did not reach the last toggle`);
  await page.keyboard.press("ArrowUp");
  ok(await page.evaluate(() => document.activeElement?.textContent?.includes("Account settings")), `${name}: ArrowUp did not move to Account settings`);
  await page.keyboard.press("Home");
  await page.keyboard.press("Space");
  ok(await page.evaluate(() => window.fixture.accordion.isOpen("billing")), `${name}: Space did not open Billing`);
  await page.keyboard.press("Enter");
  ok(!(await page.evaluate(() => window.fixture.accordion.isOpen("billing"))), `${name}: Enter did not close Billing`);

  // Options: density, surfaces, dividers, chevron, motion, multiple.
  await gotoFixture("?dense");
  const denseHeight = await page.evaluate(() => document.querySelector("#mount .mtrl-accordion__header").getBoundingClientRect().height);
  ok(denseHeight === 52, `${name}: density -3 header height reads ${denseHeight}`);

  await gotoFixture("?variant=plain");
  ok(await page.evaluate(() => getComputedStyle(document.querySelector("#mount .mtrl-accordion")).backgroundColor) === "rgba(0, 0, 0, 0)",
    `${name}: plain surface is not transparent`);
  await gotoFixture("?variant=surface-container");
  const container = await page.evaluate(() => {
    const root = document.querySelector("#mount .mtrl-accordion");
    document.querySelector("#mount .mtrl-accordion__header").click();
    const inner = document.querySelector("#mount .mtrl-accordion__panel-inner");
    return { root: getComputedStyle(root).backgroundColor, inner: getComputedStyle(inner).backgroundColor };
  });
  ok(container.root === ref.summaryContainer.backgroundColor && container.inner === ref.summaryDetail.backgroundColor,
    `${name}: surface-container reads ${JSON.stringify(container)} vs ${ref.summaryContainer.backgroundColor}/${ref.summaryDetail.backgroundColor}`);

  await gotoFixture("?dividers=inset");
  const inset = await page.evaluate(() => {
    const heading = document.querySelector("#mount .mtrl-accordion__heading");
    document.querySelector("#mount .mtrl-accordion__header").click();
    const content = document.querySelector("#mount .mtrl-accordion__content");
    const line = getComputedStyle(heading, "::after");
    const panelLine = getComputedStyle(content, "::after");
    return { start: line.insetInlineStart || line.left, panelStart: panelLine.insetInlineStart || panelLine.left, color: line.backgroundColor };
  });
  ok(inset.start === "16px" && inset.panelStart === "16px" && inset.color === ref.td.borderBottomColor,
    `${name}: inset divider reads ${JSON.stringify(inset)}`);
  await gotoFixture("?dividers=none");
  ok(await page.evaluate(() => getComputedStyle(document.querySelector("#mount .mtrl-accordion__heading"), "::after").backgroundColor) === "rgba(0, 0, 0, 0)",
    `${name}: none divider is visible`);

  await gotoFixture("?chevron=start&dir=rtl");
  const chevronStart = await page.evaluate(() => {
    const root = document.querySelector("#mount .mtrl-accordion");
    const header = root.querySelector(".mtrl-accordion__header");
    const chevron = header.querySelector(".mtrl-accordion__chevron");
    const text = header.querySelector(".mtrl-accordion__text");
    const row = root.querySelector(".mtrl-accordion__row");
    const toggle = row.querySelector(".mtrl-accordion__toggle");
    const action = row.querySelector(".mtrl-accordion__header");
    return {
      dir: getComputedStyle(root).direction,
      chevronRight: chevron.getBoundingClientRect().right >= text.getBoundingClientRect().right,
      toggleRight: toggle.getBoundingClientRect().right >= action.getBoundingClientRect().right,
    };
  });
  ok(chevronStart.dir === "rtl" && chevronStart.chevronRight && chevronStart.toggleRight,
    `${name}: RTL chevron-start reads ${JSON.stringify(chevronStart)}`);
  await gotoFixture("?custom-chevron");
  ok(await page.evaluate(() => document.querySelector("#mount .mtrl-accordion__chevron")?.textContent.trim()) === "↕",
    `${name}: custom chevron icon was not rendered`);

  await gotoFixture("?motion-off");
  const motionOff = await page.evaluate(() => {
    const panel = document.querySelector("#mount .mtrl-accordion__panel");
    const inner = panel.querySelector(".mtrl-accordion__panel-inner");
    const chevron = document.querySelector("#mount .mtrl-accordion__chevron");
    const header = document.querySelector("#mount .mtrl-accordion__header");
    return [panel, inner, chevron, header].map((node) => getComputedStyle(node).transitionDuration.split(",").every((value) => parseFloat(value) === 0));
  });
  ok(motionOff.every(Boolean), `${name}: motion-off transitions read ${motionOff}`);

  await gotoFixture("?multiple");
  await page.getByRole("button", { name: /^Billing/ }).click();
  await page.getByRole("button", { name: /^Account settings/ }).click();
  ok(await page.evaluate(() => window.fixture.accordion.getExpanded().join(",")) === "billing,settings",
    `${name}: multiple mode reads ${await page.evaluate(() => window.fixture.accordion.getExpanded().join(","))}`);

  // Reduced motion and forced colours.
  await gotoFixture("?support");
  await page.emulateMedia({ reducedMotion: "reduce" });
  const reduced = await page.evaluate(() => {
    const root = document.querySelector("#mount .mtrl-accordion");
    const header = root.querySelector(".mtrl-accordion__header");
    const toggle = root.querySelector(".mtrl-accordion__toggle");
    const chevron = root.querySelector(".mtrl-accordion__chevron");
    const panel = root.querySelector(".mtrl-accordion__panel");
    const inner = panel.querySelector(".mtrl-accordion__panel-inner");
    const indicator = header.querySelector(".mtrl-accordion__indicator");
    return [
      getComputedStyle(header).transitionDuration, getComputedStyle(toggle).transitionDuration,
      getComputedStyle(chevron).transitionDuration, getComputedStyle(panel).transitionDuration,
      getComputedStyle(inner).transitionDuration, getComputedStyle(indicator, "::after").transitionDuration,
      getComputedStyle(toggle, "::before").transitionDuration,
    ].every((value) => value.split(",").every((part) => parseFloat(part) === 0));
  });
  ok(reduced, `${name}: reduced motion transitions remain`);

  await page.emulateMedia({ forcedColors: "active" });
  await gotoFixture("?support");
  await page.keyboard.press("Tab");
  const forced = await page.evaluate(() => {
    const probe = (property, value) => {
      const node = document.createElement("span");
      node.style.setProperty(property, value);
      document.body.append(node);
      const result = getComputedStyle(node).getPropertyValue(property);
      node.remove();
      return result;
    };
    const root = document.querySelector("#mount .mtrl-accordion");
    const item = root.querySelector(".mtrl-accordion__item");
    const header = root.querySelector(".mtrl-accordion__header");
    const active = document.activeElement;
    const activeStyle = getComputedStyle(active);
    header.click();
    const indicator = getComputedStyle(root.querySelector(".mtrl-accordion__item--expanded .mtrl-accordion__indicator"));
    const itemStyle = getComputedStyle(item);
    return {
      active: active === header,
      focus: [activeStyle.outlineStyle, activeStyle.outlineWidth, activeStyle.outlineColor],
      canvasText: probe("color", "CanvasText"),
      itemBorder: [itemStyle.borderTopStyle, itemStyle.borderTopWidth, itemStyle.borderTopColor],
      indicator: [indicator.outlineStyle, indicator.outlineWidth, indicator.outlineColor],
      highlight: probe("outline-color", "Highlight"),
    };
  });
  ok(forced.active && forced.focus[0] === "solid" && forced.focus[1] === "3px" && forced.focus[2] === forced.canvasText,
    `${name}: forced focus reads ${JSON.stringify(forced.focus)} vs ${forced.canvasText}`);
  ok(forced.itemBorder[0] === "solid" && forced.itemBorder[1] === "1px" && forced.itemBorder[2] === forced.canvasText,
    `${name}: forced item border reads ${JSON.stringify(forced.itemBorder)}`);
  ok(forced.indicator[0] === "solid" && forced.indicator[1] === "2px" && forced.indicator[2] === forced.highlight,
    `${name}: forced expanded indicator reads ${JSON.stringify(forced.indicator)} vs ${forced.highlight}`);
  await page.emulateMedia({ forcedColors: "none" });

  // Table layout: ARIA roles, reference geometry, sorting, sub-rows and rich panels.
  await page.emulateMedia({ forcedColors: "none", reducedMotion: "no-preference" });
  await page.goto(`${base}/${table}`);
  await page.waitForFunction(() => window.accordionReady === true);
  const tableInitial = await page.evaluate(() => {
    const root = document.querySelector("#mount .mtrl-accordion");
    const css = (node) => getComputedStyle(node);
    const box = (node) => {
      const r = node.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, width: r.width, height: r.height };
    };
    const headRow = root.querySelector(".mtrl-accordion__tr--header");
    const ths = [...root.querySelectorAll('[role="columnheader"]')];
    const groups = [...root.querySelectorAll(".mtrl-accordion__item")];
    const firstGroup = groups[0];
    const firstRow = firstGroup.querySelector(".mtrl-accordion__tr--group");
    const firstCells = [...firstRow.querySelectorAll('[role="cell"]')];
    const secondCell = firstCells[1];
    const totalGroup = root.querySelector(".mtrl-accordion__total");
    const totalRow = root.querySelector(".mtrl-accordion__tr--total");
    const firstPanel = firstGroup.querySelector(".mtrl-accordion__panel");
    const firstInner = firstPanel.querySelector(".mtrl-accordion__panel-inner");
    const firstContent = firstPanel.querySelector(".mtrl-accordion__content");
    const subrows = [...firstPanel.querySelectorAll(".mtrl-accordion__subrow")];
    const venueGroup = groups[1];
    const venuePanel = venueGroup.querySelector(".mtrl-accordion__panel");
    const venueContent = venuePanel.querySelector(".mtrl-accordion__content");
    const contactGroup = groups.find((group) => group.dataset.id === "contact");
    const contactRow = contactGroup.querySelector(".mtrl-accordion__tr--group");
    const contactCell = contactRow.querySelector('[role="cell"]');
    const contactText = contactCell.querySelector(".mtrl-accordion__td-text");
    const contactStyle = css(contactCell);
    const expandableText = firstRow.querySelector(".mtrl-accordion__cell-text");
    const range = document.createRange();
    range.selectNodeContents(secondCell);
    const thStyle = css(ths[1]);
    const thCell = css(ths[0]);
    const secondCellStyle = css(secondCell);
    const totalStyle = css(totalRow);
    const headStyle = css(headRow);
    const line = getComputedStyle(headRow, "::after");
    const button = firstRow.querySelector("button");
    return {
      rootRole: root.getAttribute("role"),
      rootClass: root.className,
      rootBg: css(root).backgroundColor,
      rootColor: css(root).color,
      childRoles: [...root.children].map((node) => node.getAttribute("role")),
      colHeaders: ths.map((cell) => ({
        role: cell.getAttribute("role"), text: cell.textContent,
        sort: cell.getAttribute("aria-sort"), end: cell.classList.contains("mtrl-accordion__cell--end"),
      })),
      sortButton: (() => {
        const node = ths[1].querySelector("button");
        return { tag: node?.tagName, type: node?.type, name: node?.textContent, key: node?.dataset.sort };
      })(),
      head: {
        bg: headStyle.backgroundColor, color: thCell.color,
        font: [thStyle.fontSize, thStyle.lineHeight, thStyle.fontWeight, thStyle.letterSpacing],
        padding: [thStyle.paddingTop, thStyle.paddingRight, thStyle.paddingBottom, thStyle.paddingLeft],
        height: box(headRow).height, cells: ths.map(box),
      },
      divider: { content: line.content, height: line.height, color: line.backgroundColor, start: line.insetInlineStart || line.left },
      groups: groups.map((group) => ({ id: group.dataset.id, role: group.getAttribute("role") })),
      firstRow: {
        role: firstRow.getAttribute("role"), height: box(firstRow).height, cells: firstCells.map(box),
        padding: [secondCellStyle.paddingTop, secondCellStyle.paddingRight, secondCellStyle.paddingBottom, secondCellStyle.paddingLeft],
        font: [secondCellStyle.fontSize, secondCellStyle.lineHeight, secondCellStyle.fontWeight, secondCellStyle.letterSpacing],
        color: secondCellStyle.color,
      },
      button: { tag: button?.tagName, type: button?.type, expanded: button?.getAttribute("aria-expanded"), controls: button?.getAttribute("aria-controls"), panelId: firstPanel.id },
      endAlign: {
        justify: secondCellStyle.justifyContent, textAlign: secondCellStyle.textAlign,
        numeric: secondCellStyle.fontVariantNumeric, paddingRight: secondCellStyle.paddingRight,
        cell: box(secondCell), text: box(range),
      },
      panel: {
        inert: firstPanel.inert, role: firstPanel.getAttribute("role"),
        innerRole: firstInner.getAttribute("role"), contentRole: firstContent.getAttribute("role"),
        subrows: subrows.map((row) => ({
          role: row.getAttribute("role"),
          cells: [...row.querySelectorAll('[role="cell"]')].map((cell) => cell.textContent),
          indent: css(row.querySelector(".mtrl-accordion__subrow-indent")).paddingLeft,
        })),
      },
      venuePanel: {
        role: venuePanel.getAttribute("role"), innerRole: venuePanel.querySelector(".mtrl-accordion__panel-inner").getAttribute("role"),
        contentRole: venueContent.getAttribute("role"), colspan: venueContent.getAttribute("aria-colspan"),
        text: venueContent.textContent, inert: venuePanel.inert,
      },
      staticRow: {
        hasDisclosure: contactCell.classList.contains("mtrl-accordion__td--disclosure"),
        padding: [contactStyle.paddingTop, contactStyle.paddingRight, contactStyle.paddingBottom, contactStyle.paddingLeft],
        text: contactText?.textContent, hasButton: Boolean(contactRow.querySelector("button")),
        cells: [...contactRow.querySelectorAll('[role="cell"]')].map((cell) => cell.textContent),
        textLeft: box(contactText).left, expandableTextLeft: box(expandableText).left,
        cellsBox: [...contactRow.querySelectorAll('[role="cell"]')].map(box),
      },
      total: {
        groupRole: totalGroup.getAttribute("role"), rowRole: totalRow.getAttribute("role"),
        cells: [...totalRow.querySelectorAll('[role="cell"]')].map((cell) => cell.textContent),
        hasButton: Boolean(totalRow.querySelector("button")),
        font: [totalStyle.fontSize, totalStyle.lineHeight, totalStyle.fontWeight, totalStyle.letterSpacing],
        bg: totalStyle.backgroundColor, border: [totalStyle.borderTopStyle, totalStyle.borderTopWidth, totalStyle.borderTopColor],
        height: box(totalRow).height,
      },
      order: groups.map((group) => group.dataset.id),
      rich: { created: window.fixture.richCreated(), destroyed: window.fixture.richDestroyed(), present: Boolean(document.querySelector(".rich-action")) },
    };
  });
  ok(tableInitial.rootRole === "table" && tableInitial.rootClass.includes("mtrl-accordion-list") && tableInitial.rootClass.includes("mtrl-accordion--table"),
    `${name}: table root reads ${tableInitial.rootRole}/${tableInitial.rootClass}`);
  ok(tableInitial.childRoles.length === 7 && tableInitial.childRoles.every((role) => role === "rowgroup"),
    `${name}: table rowgroups read ${JSON.stringify(tableInitial.childRoles)}`);
  ok(tableInitial.groups.length === 5 && tableInitial.groups.every((group) => group.role === "rowgroup"),
    `${name}: group rowgroups read ${JSON.stringify(tableInitial.groups)}`);
  ok(tableInitial.colHeaders.length === 2
    && tableInitial.colHeaders[0].text === "Section" && tableInitial.colHeaders[0].sort === null && !tableInitial.colHeaders[0].end
    && tableInitial.colHeaders[1].text === "Items" && tableInitial.colHeaders[1].sort === "none" && tableInitial.colHeaders[1].end
    && tableInitial.colHeaders.every((cell) => cell.role === "columnheader"),
  `${name}: column headers read ${JSON.stringify(tableInitial.colHeaders)}`);
  ok(tableInitial.sortButton.tag === "BUTTON" && tableInitial.sortButton.type === "button"
    && tableInitial.sortButton.name === "Items" && tableInitial.sortButton.key === "items",
  `${name}: sort header button reads ${JSON.stringify(tableInitial.sortButton)}`);
  ok(tableInitial.rootBg === ref.table.backgroundColor && tableInitial.rootColor === ref.td.color,
    `${name}: table root reads ${tableInitial.rootBg}/${tableInitial.rootColor} vs ${ref.table.backgroundColor}/${ref.td.color}`);
  ok(tableInitial.head.bg === ref.thead.backgroundColor && tableInitial.head.color === ref.th.color
    && tableInitial.head.font.join("/") === [ref.th.fontSize, ref.th.lineHeight, ref.th.fontWeight, ref.th.letterSpacing].join("/")
    && tableInitial.head.padding.join(" ") === [ref.th.paddingTop, ref.th.paddingRight, ref.th.paddingBottom, ref.th.paddingLeft].join(" ")
    && Math.abs(tableInitial.head.height - 44) <= 0.5,
  `${name}: table head reads ${JSON.stringify(tableInitial.head)} vs table head ${JSON.stringify(ref.th)}`);
  ok(tableInitial.divider.content === "\"\"" && tableInitial.divider.height === "1px"
    && tableInitial.divider.color === ref.td.borderBottomColor && tableInitial.divider.start === "0px",
  `${name}: table header divider reads ${JSON.stringify(tableInitial.divider)}`);
  ok(tableInitial.firstRow.role === "row" && tableInitial.firstRow.cells.length === 2
    && Math.abs(tableInitial.firstRow.height - parseFloat(ref.summaryRow.height)) <= 0.5
    && tableInitial.firstRow.cells.every((cell, index) => Math.abs(cell.left - tableInitial.head.cells[index].left) <= 0.5
      && Math.abs(cell.width - tableInitial.head.cells[index].width) <= 0.5)
    && tableInitial.firstRow.padding.join(" ") === [ref.td.paddingTop, ref.td.paddingRight, ref.td.paddingBottom, ref.td.paddingLeft].join(" ")
    && tableInitial.firstRow.font.join("/") === [ref.td.fontSize, ref.td.lineHeight, ref.td.fontWeight, ref.td.letterSpacing].join("/")
    && tableInitial.firstRow.color === ref.td.color,
  `${name}: table row reads ${JSON.stringify(tableInitial.firstRow)}`);
  ok(tableInitial.button.tag === "BUTTON" && tableInitial.button.type === "button"
    && tableInitial.button.expanded === "false" && tableInitial.button.controls === tableInitial.button.panelId,
  `${name}: table disclosure reads ${JSON.stringify(tableInitial.button)}`);
  ok(tableInitial.endAlign.justify === "flex-end" && tableInitial.endAlign.textAlign === "end"
    && tableInitial.endAlign.numeric === "tabular-nums" && tableInitial.endAlign.paddingRight === "16px"
    && Math.abs(tableInitial.endAlign.text.right - (tableInitial.endAlign.cell.right - 16)) <= 1.5,
  `${name}: table end alignment reads ${JSON.stringify(tableInitial.endAlign)}`);
  ok(tableInitial.panel.inert === true && tableInitial.panel.role === "presentation"
    && tableInitial.panel.innerRole === "presentation" && tableInitial.panel.contentRole === "presentation"
    && tableInitial.panel.subrows.length === 2
    && tableInitial.panel.subrows.every((row) => row.role === "row" && row.indent === "32px")
    && tableInitial.panel.subrows[0].cells.join("|") === "Morning session|8"
    && tableInitial.panel.subrows[1].cells.join("|") === "Afternoon session|4",
  `${name}: sub-row panel reads ${JSON.stringify(tableInitial.panel)}`);
  ok(tableInitial.venuePanel.inert === true && tableInitial.venuePanel.role === "row"
    && tableInitial.venuePanel.innerRole === "presentation" && tableInitial.venuePanel.contentRole === "cell"
    && tableInitial.venuePanel.colspan === "2" && tableInitial.venuePanel.text?.includes("Doors open at 09:45."),
  `${name}: rich content panel reads ${JSON.stringify(tableInitial.venuePanel)}`);
  ok(!tableInitial.staticRow.hasDisclosure && !tableInitial.staticRow.hasButton
    && tableInitial.staticRow.text === "Contact" && tableInitial.staticRow.cells.join("|") === "Contact|0"
    && tableInitial.staticRow.padding.join(" ") === [ref.td.paddingTop, ref.td.paddingRight, ref.td.paddingBottom, ref.td.paddingLeft].join(" ")
    && Math.abs(tableInitial.staticRow.textLeft - tableInitial.staticRow.expandableTextLeft) <= 0.5
    && tableInitial.staticRow.cellsBox.every((cell, index) => Math.abs(cell.left - tableInitial.firstRow.cells[index].left) <= 0.5
      && Math.abs(cell.width - tableInitial.firstRow.cells[index].width) <= 0.5),
  `${name}: static table row reads ${JSON.stringify(tableInitial.staticRow)}`);
  ok(tableInitial.total.groupRole === "rowgroup" && tableInitial.total.rowRole === "row"
    && tableInitial.total.cells.join("|") === "Total|19" && !tableInitial.total.hasButton
    && tableInitial.total.font.join("/") === [ref.caption.fontSize, ref.caption.lineHeight, ref.caption.fontWeight, ref.caption.letterSpacing].join("/")
    && tableInitial.total.bg === ref.table.backgroundColor
    && tableInitial.total.border.join(" ") === `solid 1px ${ref.td.borderBottomColor}`
    && Math.abs(tableInitial.total.height - parseFloat(ref.summaryRow.height)) <= 0.5,
  `${name}: total row reads ${JSON.stringify(tableInitial.total)} vs caption ${JSON.stringify(ref.caption)}`);
  ok(tableInitial.order.join(",") === "workshop,venue,directions,materials,contact" && tableInitial.rich.created === 0 && !tableInitial.rich.present,
    `${name}: initial table order/rich reads ${JSON.stringify({ order: tableInitial.order, rich: tableInitial.rich })}`);

  const beforeOpen = await page.evaluate(() => {
    const box = (node) => {
      const r = node.getBoundingClientRect();
      return { left: r.left, width: r.width, height: r.height };
    };
    const group = document.querySelector('[data-id="workshop"]');
    return {
      headers: [...document.querySelectorAll('[role="columnheader"]')].map(box),
      cells: [...group.querySelectorAll(".mtrl-accordion__tr--group [role=cell]")].map(box),
    };
  });
  await page.getByRole("button", { name: /^Workshop schedule/ }).click();
  await page.waitForFunction(() => {
    const panel = document.querySelector('[data-id="workshop"] .mtrl-accordion__panel');
    const inner = panel?.querySelector(".mtrl-accordion__panel-inner");
    return panel && !panel.inert && inner && getComputedStyle(inner).opacity === "1";
  });
  const tableOpen = await page.evaluate((before) => {
    const root = document.querySelector("#mount .mtrl-accordion");
    const box = (node) => {
      const r = node.getBoundingClientRect();
      return { left: r.left, width: r.width, height: r.height };
    };
    const group = root.querySelector('[data-id="workshop"]');
    const panel = group.querySelector(".mtrl-accordion__panel");
    const content = panel.querySelector(".mtrl-accordion__content");
    const subrows = [...panel.querySelectorAll(".mtrl-accordion__subrow")];
    const button = group.querySelector("button");
    const text = group.querySelector(".mtrl-accordion__cell-text");
    const range = document.createRange();
    range.selectNodeContents(subrows[0].querySelector('[role="cell"]'));
    const subrowText = range.getBoundingClientRect();
    const headers = [...root.querySelectorAll('[role="columnheader"]')].map(box);
    const cells = [...group.querySelectorAll(".mtrl-accordion__tr--group [role=cell]")].map(box);
    const same = (a, b) => a.every((item, index) => Math.abs(item.left - b[index].left) <= 0.5 && Math.abs(item.width - b[index].width) <= 0.5);
    const total = root.lastElementChild;
    return {
      expanded: button.getAttribute("aria-expanded"), inert: panel.inert,
      headersSame: same(headers, before.headers), cellsSame: same(cells, before.cells),
      subrows: subrows.map((row) => ({ ...box(row), role: row.getAttribute("role"), text: row.textContent })),
      indent: subrowText.left - box(text).left,
      totalLast: total.className.includes("mtrl-accordion__total"),
      totalCells: [...total.querySelectorAll('[role="cell"]')].map((cell) => cell.textContent),
    };
  }, beforeOpen);
  ok(tableOpen.expanded === "true" && tableOpen.inert === false && tableOpen.headersSame && tableOpen.cellsSame,
    `${name}: opening sub-rows reads ${JSON.stringify(tableOpen)}`);
  ok(tableOpen.subrows.length === 2 && tableOpen.subrows.every((row) => row.role === "row" && Math.abs(row.height - parseFloat(ref.summaryRow.height)) <= 0.5)
    && tableOpen.indent >= 14
    && tableOpen.totalLast && tableOpen.totalCells.join("|") === "Total|19",
  `${name}: sub-row geometry reads ${JSON.stringify(tableOpen)}`);

  await page.getByRole("button", { name: "Items", exact: true }).click();
  await page.waitForFunction(() => document.querySelector('[role="columnheader"][data-key="items"]')?.getAttribute("aria-sort") === "ascending");
  const sortedAscending = await page.evaluate(() => ({
    order: [...document.querySelectorAll(".mtrl-accordion__item")].map((item) => item.dataset.id),
    sort: document.querySelector('[role="columnheader"][data-key="items"]')?.getAttribute("aria-sort"),
    events: window.fixture.sorts,
    active: document.activeElement?.dataset?.sort,
    open: window.fixture.accordion.isOpen("workshop"),
    expanded: document.querySelector('[data-id="workshop"] button')?.getAttribute("aria-expanded"),
    inert: document.querySelector('[data-id="workshop"] .mtrl-accordion__panel')?.inert,
    subrows: document.querySelectorAll('[data-id="workshop"] .mtrl-accordion__subrow').length,
    totalLast: document.querySelector("#mount .mtrl-accordion").lastElementChild?.className.includes("mtrl-accordion__total"),
    rich: window.fixture.richCreated(),
  }));
  ok(sortedAscending.order.join(",") === "contact,materials,directions,venue,workshop"
    && sortedAscending.sort === "ascending" && sortedAscending.events.map((entry) => entry.join(":")).join(",") === "items:ascending"
    && sortedAscending.active === "items" && sortedAscending.open && sortedAscending.expanded === "true"
    && sortedAscending.inert === false && sortedAscending.subrows === 2 && sortedAscending.totalLast && sortedAscending.rich === 0,
  `${name}: ascending sort reads ${JSON.stringify(sortedAscending)}`);
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelector('[role="columnheader"][data-key="items"]')?.getAttribute("aria-sort") === "descending");
  const sortedDescending = await page.evaluate(() => ({
    order: [...document.querySelectorAll(".mtrl-accordion__item")].map((item) => item.dataset.id),
    events: window.fixture.sorts,
    active: document.activeElement?.dataset?.sort,
    open: window.fixture.accordion.isOpen("workshop"),
    expanded: document.querySelector('[data-id="workshop"] button')?.getAttribute("aria-expanded"),
  }));
  ok(sortedDescending.order.join(",") === "workshop,venue,directions,materials,contact"
    && sortedDescending.events.map((entry) => entry.join(":")).join(",") === "items:ascending,items:descending"
    && sortedDescending.active === "items" && sortedDescending.open && sortedDescending.expanded === "true",
  `${name}: descending sort reads ${JSON.stringify(sortedDescending)}`);
  await page.keyboard.press("Space");
  await page.waitForFunction(() => document.querySelector('[role="columnheader"][data-key="items"]')?.getAttribute("aria-sort") === "none");
  const sortedNone = await page.evaluate(() => ({
    order: [...document.querySelectorAll(".mtrl-accordion__item")].map((item) => item.dataset.id),
    events: window.fixture.sorts,
    active: document.activeElement?.dataset?.sort,
    open: window.fixture.accordion.isOpen("workshop"),
    expanded: document.querySelector('[data-id="workshop"] button')?.getAttribute("aria-expanded"),
    totalCells: [...document.querySelectorAll(".mtrl-accordion__tr--total [role=cell]")].map((cell) => cell.textContent),
  }));
  ok(sortedNone.order.join(",") === "workshop,venue,directions,materials,contact"
    && sortedNone.events.map((entry) => entry.join(":")).join(",") === "items:ascending,items:descending,items:none"
    && sortedNone.active === "items" && sortedNone.open && sortedNone.expanded === "true"
    && sortedNone.totalCells.join("|") === "Total|19",
  `${name}: cleared sort reads ${JSON.stringify(sortedNone)}`);

  await page.getByRole("button", { name: /^Materials/ }).click();
  await page.waitForFunction(() => {
    const button = document.querySelector(".rich-action");
    const inner = document.querySelector('[data-id="materials"] .mtrl-accordion__panel-inner');
    return button && inner && getComputedStyle(inner).opacity === "1";
  });
  await page.locator(".rich-action").click();
  const richOpen = await page.evaluate(() => ({
    created: window.fixture.richCreated(), destroyed: window.fixture.richDestroyed(), clicks: window.fixture.richClicks(),
    inert: document.querySelector('[data-id="materials"] .mtrl-accordion__panel')?.inert,
    visible: getComputedStyle(document.querySelector(".rich-action")).visibility,
  }));
  ok(richOpen.created === 1 && richOpen.destroyed === 0 && richOpen.clicks === 1 && richOpen.inert === false && richOpen.visible === "visible",
    `${name}: rich panel open reads ${JSON.stringify(richOpen)}`);
  const richWide = await page.evaluate(() => {
    const grid = document.querySelector(".rich-grid");
    const cards = [...grid.querySelectorAll(".rich-card")];
    const root = document.querySelector("#mount .mtrl-accordion");
    const panel = document.querySelector('[data-id="materials"] .mtrl-accordion__panel');
    const rects = cards.map((card) => card.getBoundingClientRect());
    return {
      gridWidth: grid.clientWidth, panelHeight: panel.getBoundingClientRect().height,
      gridHeight: grid.getBoundingClientRect().height,
      rows: new Set(rects.map((r) => Math.round(r.top))).size,
      overflow: [document.documentElement.scrollWidth - document.documentElement.clientWidth, root.scrollWidth - root.clientWidth, panel.scrollWidth - panel.clientWidth, grid.scrollWidth - grid.clientWidth],
      vertical: [panel.scrollHeight - panel.clientHeight, grid.scrollHeight - grid.clientHeight],
      within: rects.every((r) => r.left >= grid.getBoundingClientRect().left - 1 && r.right <= grid.getBoundingClientRect().right + 1),
    };
  });
  await page.evaluate(() => { document.querySelector("#mount").style.maxInlineSize = "280px"; });
  await page.waitForTimeout(350);
  const richNarrow = await page.evaluate(() => {
    const grid = document.querySelector(".rich-grid");
    const cards = [...grid.querySelectorAll(".rich-card")];
    const root = document.querySelector("#mount .mtrl-accordion");
    const panel = document.querySelector('[data-id="materials"] .mtrl-accordion__panel');
    const rects = cards.map((card) => card.getBoundingClientRect());
    return {
      gridWidth: grid.clientWidth, panelHeight: panel.getBoundingClientRect().height,
      gridHeight: grid.getBoundingClientRect().height,
      rows: new Set(rects.map((r) => Math.round(r.top))).size,
      overflow: [document.documentElement.scrollWidth - document.documentElement.clientWidth, root.scrollWidth - root.clientWidth, panel.scrollWidth - panel.clientWidth, grid.scrollWidth - grid.clientWidth],
      vertical: [panel.scrollHeight - panel.clientHeight, grid.scrollHeight - grid.clientHeight],
      within: rects.every((r) => r.left >= grid.getBoundingClientRect().left - 1 && r.right <= grid.getBoundingClientRect().right + 1),
    };
  });
  await page.evaluate(() => { document.querySelector("#mount").style.maxInlineSize = ""; });
  ok(richNarrow.gridWidth < richWide.gridWidth && richNarrow.rows > richWide.rows && richNarrow.panelHeight > richWide.panelHeight
    && richWide.overflow.every((value) => value <= 1) && richNarrow.overflow.every((value) => value <= 1)
    && richWide.vertical.every((value) => value <= 1) && richNarrow.vertical.every((value) => value <= 1)
    && richWide.within && richNarrow.within,
  `${name}: rich reflow reads ${JSON.stringify({ wide: richWide, narrow: richNarrow })}`);
  await page.locator(".rich-action").focus();
  await page.evaluate(() => window.fixture.accordion.close("materials"));
  await page.waitForFunction(() => {
    const panel = document.querySelector('[data-id="materials"] .mtrl-accordion__panel');
    return panel?.inert && getComputedStyle(panel).visibility === "hidden";
  });
  const richFocus = await page.evaluate(() => {
    const panel = document.querySelector('[data-id="materials"] .mtrl-accordion__panel');
    return {
      focusReturned: document.activeElement === document.querySelector('[data-id="materials"] button'),
      created: window.fixture.richCreated(), destroyed: window.fixture.richDestroyed(),
      inert: panel?.inert, panelHeight: panel?.getBoundingClientRect().height,
      retained: Boolean(document.querySelector('[data-id="materials"] .rich-action')),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  ok(richFocus.focusReturned && richFocus.created === 1 && richFocus.destroyed === 0 && richFocus.inert === true
    && richFocus.panelHeight <= 0.5 && richFocus.retained && richFocus.overflow <= 1,
    `${name}: collapsed rich panel reads ${JSON.stringify(richFocus)}`);
  await page.getByRole("button", { name: /^Materials/ }).focus();
  await page.keyboard.press("Tab");
  const richTab = await page.evaluate(() => ({
    focusOnAction: document.activeElement?.classList.contains("rich-action") ?? false,
    inPanel: Boolean(document.activeElement?.closest('[data-id="materials"] .mtrl-accordion__panel')),
  }));
  ok(!richTab.focusOnAction && !richTab.inPanel, `${name}: collapsed rich panel tab reads ${JSON.stringify(richTab)}`);
  await page.getByRole("button", { name: /^Materials/ }).click();
  await page.waitForFunction(() => {
    const inner = document.querySelector('[data-id="materials"] .mtrl-accordion__panel-inner');
    return inner && getComputedStyle(inner).opacity === "1" && !document.querySelector('[data-id="materials"] .mtrl-accordion__panel').inert;
  });
  await page.locator(".rich-action").click();
  const richReopen = await page.evaluate(() => ({
    created: window.fixture.richCreated(), destroyed: window.fixture.richDestroyed(), clicks: window.fixture.richClicks(),
  }));
  ok(richReopen.created === 1 && richReopen.destroyed === 0 && richReopen.clicks === 2,
    `${name}: rich panel reopen reads ${JSON.stringify(richReopen)}`);
  await page.addScriptTag({ content: axeSource });
  const tableAxe = await page.evaluate(async () => {
    const result = await window.axe.run(document, { resultTypes: ["violations"] });
    return result.violations.map((violation) => ({ id: violation.id, impact: violation.impact, nodes: violation.nodes.map((node) => node.target) }));
  });
  ok(tableAxe.length === 0, `${name}: table axe violations: ${JSON.stringify(tableAxe)}`);
  await page.evaluate(() => window.fixture.accordion.destroy());
  const destroyed = await page.evaluate(() => {
    window.fixture.accordion.destroy();
    return {
      destroyed: window.fixture.richDestroyed(),
      root: Boolean(document.querySelector("#mount .mtrl-accordion")),
    };
  });
  ok(destroyed.destroyed === 1 && !destroyed.root, `${name}: rich destroy reads ${JSON.stringify(destroyed)}`);

  // RTL table alignment and indented sub-rows.
  await page.goto(`${base}/${table}?dir=rtl`);
  await page.waitForFunction(() => window.accordionReady === true);
  await page.getByRole("button", { name: /^Workshop schedule/ }).click();
  await page.waitForFunction(() => {
    const panel = document.querySelector('[data-id="workshop"] .mtrl-accordion__panel');
    const inner = panel?.querySelector(".mtrl-accordion__panel-inner");
    return panel && !panel.inert && inner && getComputedStyle(inner).opacity === "1";
  });
  const rtl = await page.evaluate(() => {
    const root = document.querySelector("#mount .mtrl-accordion");
    const cells = [...root.querySelectorAll('[role="columnheader"]')];
    const items = root.querySelector(".mtrl-accordion__tr--group [role=cell]:last-child");
    const range = document.createRange();
    range.selectNodeContents(items);
    const itemRect = items.getBoundingClientRect();
    const textRect = range.getBoundingClientRect();
    const button = root.querySelector('[data-id="workshop"] button');
    const buttonText = button.querySelector(".mtrl-accordion__cell-text").getBoundingClientRect();
    const subrowCell = root.querySelector(".mtrl-accordion__subrow [role=cell]");
    const subText = document.createRange();
    subText.selectNodeContents(subrowCell);
    return {
      dir: getComputedStyle(root).direction,
      firstRight: cells[0].getBoundingClientRect().right,
      itemsRight: cells[1].getBoundingClientRect().right,
      justify: getComputedStyle(items).justifyContent,
      numeric: getComputedStyle(items).fontVariantNumeric,
      padLeft: getComputedStyle(items).paddingLeft,
      cellLeft: itemRect.left,
      textLeft: textRect.left,
      indentPadding: getComputedStyle(subrowCell).paddingRight,
      subRowRight: subText.getBoundingClientRect().right,
      parentTextRight: buttonText.right,
    };
  });
  ok(rtl.dir === "rtl" && rtl.itemsRight < rtl.firstRight && rtl.justify === "flex-end" && rtl.numeric === "tabular-nums"
    && rtl.padLeft === "16px" && Math.abs(rtl.textLeft - (rtl.cellLeft + 16)) <= 1.5
    && rtl.indentPadding === "32px" && rtl.subRowRight <= rtl.parentTextRight - 14,
  `${name}: RTL table reads ${JSON.stringify(rtl)}`);

  // Narrow container (200 px) with a 3-column table: label keeps a usable minimum,
  // no text overlaps across columns, and the table scrolls inline cleanly.
  await page.goto(`${base}/${table}`);
  await page.waitForFunction(() => window.accordionReady === true);
  const narrowTable = await page.evaluate(async () => {
    const { createAccordion } = await import("/dist/components/accordion/index.mjs");
    const host = document.createElement("div");
    host.style.inlineSize = "200px";
    host.style.boxSizing = "border-box";
    document.body.append(host);
    const acc = createAccordion({
      layout: "table",
      columns: [
        { key: "category", title: "Category" },
        { key: "items", title: "Items", align: "end" },
        { key: "budget", title: "Budget", align: "end" },
      ],
      rows: [
        {
          id: "design",
          title: "Design",
          expanded: true,
          cells: { category: "Design", items: 4, budget: "$12,400" },
          children: [
            { id: "type", title: "Typography audit", cells: { category: "Typography audit", items: 2, budget: "$4,200" } },
            { id: "tokens", title: "Component tokens", cells: { category: "Component tokens", items: 2, budget: "$8,200" } },
          ],
        },
        {
          id: "eng",
          title: "Engineering",
          cells: { category: "Engineering", items: 6, budget: "$18,600" },
          children: [
            { id: "core", title: "Core runtime", cells: { category: "Core runtime", items: 6, budget: "$18,600" } },
          ],
        },
      ],
      total: { category: "Total", items: 10, budget: "$31,000" },
    });
    host.append(acc.element);
    const textRect = (node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      const r = range.getBoundingClientRect();
      return { left: Math.round(r.left * 10) / 10, right: Math.round(r.right * 10) / 10, width: Math.round(r.width * 10) / 10, height: Math.round(r.height * 10) / 10 };
    };
    const root = acc.element;
    const ths = [...root.querySelectorAll('[role="columnheader"]')];
    const headBoxes = ths.map((c) => ({ text: c.textContent.trim(), cellWidth: Math.round(c.getBoundingClientRect().width * 10) / 10, ...textRect(c) }));
    const designLabel = root.querySelector('[data-id="design"] .mtrl-accordion__cell-text');
    const designCell = root.querySelector('[data-id="design"] .mtrl-accordion__td--disclosure');
    const engLabel = root.querySelector('[data-id="eng"] .mtrl-accordion__cell-text');
    const subRow = root.querySelector('[data-id="design"] .mtrl-accordion__subrow');
    const subCells = [...subRow.querySelectorAll('[role="cell"]')];
    const subBoxes = subCells.map((c) => ({ text: c.textContent.trim(), cellWidth: Math.round(c.getBoundingClientRect().width * 10) / 10, ...textRect(c) }));
    const headRowWidth = Math.round(root.querySelector(".mtrl-accordion__tr--header").getBoundingClientRect().width * 10) / 10;
    const result = {
      overflowX: getComputedStyle(root).overflowX,
      clientWidth: root.clientWidth,
      scrollWidth: root.scrollWidth,
      pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      headRowWidth,
      columnsProp: root.style.getPropertyValue("--mtrl-accordion-columns"),
      headBoxes,
      designCellWidth: Math.round(designCell.getBoundingClientRect().width * 10) / 10,
      designText: textRect(designLabel),
      engText: textRect(engLabel),
      subBoxes,
    };
    acc.destroy();
    host.remove();
    return result;
  });
  console.log(`${name}: narrow 200px 3-col table measured:`, JSON.stringify(narrowTable));
  ok(narrowTable.overflowX === "auto" && narrowTable.scrollWidth > narrowTable.clientWidth && narrowTable.pageOverflow <= 1,
    `${name}: narrow 200px table should scroll inline cleanly without page overflow, got ${JSON.stringify({ overflowX: narrowTable.overflowX, clientWidth: narrowTable.clientWidth, scrollWidth: narrowTable.scrollWidth, pageOverflow: narrowTable.pageOverflow })}`);
  ok(narrowTable.designCellWidth >= 140 && narrowTable.designText.height <= 40 && narrowTable.engText.height <= 40,
    `${name}: narrow 200px label collapsed/wrapped: cellWidth=${narrowTable.designCellWidth} designText=${JSON.stringify(narrowTable.designText)} engText=${JSON.stringify(narrowTable.engText)}`);
  ok(narrowTable.headBoxes[0].right <= narrowTable.headBoxes[1].left && narrowTable.headBoxes[1].right <= narrowTable.headBoxes[2].left,
    `${name}: narrow 200px header text overlap: ${JSON.stringify(narrowTable.headBoxes)}`);
  ok(narrowTable.subBoxes[0].right <= narrowTable.subBoxes[1].left && narrowTable.subBoxes[1].right <= narrowTable.subBoxes[2].left,
    `${name}: narrow 200px subrow text overlap: ${JSON.stringify(narrowTable.subBoxes)}`);
  ok(narrowTable.headRowWidth >= narrowTable.scrollWidth - 1,
    `${name}: narrow 200px header bar width (${narrowTable.headRowWidth}) < scrollWidth (${narrowTable.scrollWidth})`);

  // Long unbroken sortable header + plain long cell at 200 px and 280 px:
  // text must wrap inside its track without clipping, keeping explicit column widths,
  // and a default 2-column table at 280 px must fit without horizontal scroll.
  const wrapAnd280 = await page.evaluate(async () => {
    const { createAccordion } = await import("/dist/components/accordion/index.mjs");
    const measureWrap = (containerWidth) => {
      const host = document.createElement("div");
      host.style.inlineSize = `${containerWidth}px`;
      host.style.boxSizing = "border-box";
      document.body.append(host);
      const acc = createAccordion({
        layout: "table",
        columns: [
          { key: "code", title: "SupercalifragilisticSortableHeader", sortable: true, width: 110 },
          { key: "detail", title: "Details" },
        ],
        rows: [
          {
            id: "r1",
            title: "UnbrokenIdentifierTokenValueForTestingWrap",
            cells: {
              code: "UnbrokenCodeToken1234567890",
              detail: "UnbrokenDetailIdentifierValueForTestingWrap",
            },
          },
        ],
      });
      host.append(acc.element);
      const th0 = acc.element.querySelector('[role="columnheader"]');
      const sortBtn = th0.querySelector(".mtrl-accordion__sort");
      const tds = [...acc.element.querySelectorAll('.mtrl-accordion__tr--group [role="cell"]')];
      const out = {
        containerWidth,
        th0Width: Math.round(th0.getBoundingClientRect().width * 10) / 10,
        th0Overflow: th0.scrollWidth - th0.clientWidth,
        sortOverflow: sortBtn.scrollWidth - sortBtn.clientWidth,
        sortHeight: Math.round(sortBtn.getBoundingClientRect().height * 10) / 10,
        td0Overflow: tds[0].scrollWidth - tds[0].clientWidth,
        td1Overflow: tds[1].scrollWidth - tds[1].clientWidth,
        td1Height: Math.round(tds[1].getBoundingClientRect().height * 10) / 10,
      };
      acc.destroy();
      host.remove();
      return out;
    };
    const measureTwoCol280 = () => {
      const host = document.createElement("div");
      host.style.inlineSize = "280px";
      host.style.boxSizing = "border-box";
      document.body.append(host);
      const acc = createAccordion({
        layout: "table",
        columns: [
          { key: "section", title: "Section" },
          { key: "items", title: "Items", align: "end", sortable: true },
        ],
        rows: [
          { id: "s1", title: "Workshop schedule", cells: { section: "Workshop schedule", items: 12 } },
        ],
      });
      host.append(acc.element);
      const out = { clientWidth: acc.element.clientWidth, scrollWidth: acc.element.scrollWidth };
      acc.destroy();
      host.remove();
      return out;
    };
    return { at200: measureWrap(200), at280: measureWrap(280), twoCol280: measureTwoCol280() };
  });
  console.log(`${name}: wrap & 280px 2-col measured:`, JSON.stringify(wrapAnd280));
  for (const [label, m] of [["200px", wrapAnd280.at200], ["280px", wrapAnd280.at280]]) {
    ok(Math.abs(m.th0Width - 110) <= 1 && m.th0Overflow <= 1 && m.sortOverflow <= 1 && m.sortHeight > 20
      && m.td0Overflow <= 1 && m.td1Overflow <= 1 && m.td1Height > 20,
    `${name}: ${label} long unbroken sortable/plain cell clipped or failed to wrap: ${JSON.stringify(m)}`);
  }
  ok(wrapAnd280.twoCol280.clientWidth === 280 && wrapAnd280.twoCol280.scrollWidth <= 280,
    `${name}: 280px 2-column table should not scroll horizontally, got ${JSON.stringify(wrapAnd280.twoCol280)}`);

  // Forced colours in the table layout.
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto(`${base}/${table}`);
  await page.waitForFunction(() => window.accordionReady === true);
  await page.keyboard.press("Tab");
  const tableForced = await page.evaluate(() => {
    const probe = (property, value) => {
      const node = document.createElement("span");
      node.style.setProperty(property, value);
      document.body.append(node);
      const result = getComputedStyle(node).getPropertyValue(property);
      node.remove();
      return result;
    };
    const active = document.activeElement;
    const activeStyle = getComputedStyle(active);
    const itemStyle = getComputedStyle(document.querySelector("#mount .mtrl-accordion__item"));
    return {
      sortFocused: active?.dataset?.sort === "items",
      focus: [activeStyle.outlineStyle, activeStyle.outlineWidth, activeStyle.outlineColor],
      canvasText: probe("color", "CanvasText"),
      itemBorder: [itemStyle.borderTopStyle, itemStyle.borderTopWidth, itemStyle.borderTopColor],
    };
  });
  ok(tableForced.sortFocused && tableForced.focus[0] === "solid" && tableForced.focus[1] === "3px" && tableForced.focus[2] === tableForced.canvasText
    && tableForced.itemBorder[0] === "solid" && tableForced.itemBorder[1] === "1px" && tableForced.itemBorder[2] === tableForced.canvasText,
  `${name}: table forced colours read ${JSON.stringify(tableForced)}`);
  await page.emulateMedia({ forcedColors: "none" });

  // md3.io conformance summary demo.
  await page.goto(`${base}/${conformance}`);
  await page.waitForFunction(() => window.accordionConformanceReady === true);
  await page.waitForFunction(() => {
    const inner = document.querySelector('[data-id="schedule"] .mtrl-accordion__panel-inner');
    return inner && getComputedStyle(inner).opacity === "1";
  });
  const conformanceInitial = await page.evaluate(() => {
    const root = document.querySelector("#mount .mtrl-accordion");
    const css = (node) => getComputedStyle(node);
    const box = (node) => {
      const r = node.getBoundingClientRect();
      return { left: r.left, width: r.width, height: r.height };
    };
    const ths = [...root.querySelectorAll('[role="columnheader"]')];
    const groups = [...root.querySelectorAll(".mtrl-accordion__item")];
    const schedule = groups[0];
    const scheduleButton = schedule.querySelector("button");
    const schedulePanel = schedule.querySelector(".mtrl-accordion__panel");
    return {
      h1: document.querySelector("h1")?.textContent,
      h2: document.querySelector("h2")?.textContent,
      roles: [...root.children].map((node) => node.getAttribute("role")),
      headers: ths.map((cell) => ({
        ...box(cell), text: cell.textContent.trim(),
        font: [css(cell).fontSize, css(cell).lineHeight, css(cell).fontWeight, css(cell).letterSpacing].join("/"),
        bg: css(cell.parentElement).backgroundColor, color: css(cell).color,
        padding: [css(cell).paddingTop, css(cell).paddingRight, css(cell).paddingBottom, css(cell).paddingLeft],
      })),
      rows: groups.map((group) => ({
        id: group.dataset.id,
        texts: [...group.querySelectorAll(".mtrl-accordion__tr--group [role=cell]")].map((cell) => cell.textContent.trim()),
        role: group.querySelector(".mtrl-accordion__tr--group").getAttribute("role"),
        height: group.querySelector(".mtrl-accordion__tr--group").getBoundingClientRect().height,
        cells: [...group.querySelectorAll(".mtrl-accordion__tr--group [role=cell]")].map(box),
        padding: (() => { const node = group.querySelector(".mtrl-accordion__tr--group [role=cell]:last-child"); const style = css(node); return [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft]; })(),
        font: [css(group.querySelector(".mtrl-accordion__tr--group [role=cell]:last-child")).fontSize, css(group.querySelector(".mtrl-accordion__tr--group [role=cell]:last-child")).lineHeight, css(group.querySelector(".mtrl-accordion__tr--group [role=cell]:last-child")).fontWeight, css(group.querySelector(".mtrl-accordion__tr--group [role=cell]:last-child")).letterSpacing].join("/"),
        color: css(group.querySelector(".mtrl-accordion__tr--group [role=cell]:last-child")).color,
      })),
      schedule: {
        expanded: scheduleButton.getAttribute("aria-expanded"),
        inert: schedulePanel.inert,
        text: schedulePanel.textContent,
        visible: css(schedulePanel).visibility,
      },
    };
  });
  ok(conformanceInitial.h1 === "Workshop details" && conformanceInitial.h2 === "Conformance summary"
    && conformanceInitial.roles.length === 3 && conformanceInitial.roles.every((role) => role === "rowgroup"),
  `${name}: conformance summary headings read ${JSON.stringify({ h1: conformanceInitial.h1, h2: conformanceInitial.h2, roles: conformanceInitial.roles })}`);
  ok(conformanceInitial.headers.every((cell) => cell.font === [ref.th.fontSize, ref.th.lineHeight, ref.th.fontWeight, ref.th.letterSpacing].join("/")
      && cell.bg === ref.thead.backgroundColor && cell.color === ref.th.color
      && Math.abs(cell.height - 44) <= 0.5
      && cell.padding.join(" ") === [ref.th.paddingTop, ref.th.paddingRight, ref.th.paddingBottom, ref.th.paddingLeft].join(" ")),
  `${name}: conformance headers read ${JSON.stringify(conformanceInitial.headers)} vs ${JSON.stringify(ref.th)}`);
  ok(conformanceInitial.rows.every((row, index) => row.role === "row"
      && Math.abs(row.height - parseFloat(ref.summaryRow.height)) <= 0.5
      && row.font === [ref.td.fontSize, ref.td.lineHeight, ref.td.fontWeight, ref.td.letterSpacing].join("/")
      && row.color === ref.td.color
      && row.padding.join(" ") === [ref.td.paddingTop, ref.td.paddingRight, ref.td.paddingBottom, ref.td.paddingLeft].join(" ")
      && row.cells.every((cell, column) => Math.abs(cell.left - conformanceInitial.headers[column].left) <= 0.5
        && Math.abs(cell.width - conformanceInitial.headers[column].width) <= 0.5)),
  `${name}: conformance rows read ${JSON.stringify(conformanceInitial.rows)}`);
  ok(conformanceInitial.headers.map((cell) => cell.text).join("|") === ref.summaryHead.join("|")
    && conformanceInitial.rows.map((row) => row.texts.join("|")).join("/") === ref.summaryRows.map((row) => row.join("|")).join("/"),
  `${name}: conformance figures read ${JSON.stringify({ head: conformanceInitial.headers.map((cell) => cell.text), rows: conformanceInitial.rows.map((row) => row.texts) })} vs ${JSON.stringify({ head: ref.summaryHead, rows: ref.summaryRows })}`);
  ok(conformanceInitial.schedule.expanded === "true" && conformanceInitial.schedule.inert === false
    && conformanceInitial.schedule.visible === "visible" && conformanceInitial.schedule.text.includes(ref.summaryDetailText),
  `${name}: conformance initial expansion reads ${JSON.stringify(conformanceInitial.schedule)}`);
  await page.getByRole("button", { name: /^Venue/ }).click();
  await page.waitForFunction(() => {
    const button = [...document.querySelectorAll(".mtrl-accordion__item button")].find((node) => node.textContent.includes("Venue"));
    const inner = button?.closest(".mtrl-accordion__item")?.querySelector(".mtrl-accordion__panel-inner");
    return button?.getAttribute("aria-expanded") === "true" && inner && getComputedStyle(inner).opacity === "1";
  });
  const conformanceExpanded = await page.evaluate(() => {
    const root = document.querySelector("#mount .mtrl-accordion");
    const box = (node) => {
      const r = node.getBoundingClientRect();
      return { left: r.left, width: r.width };
    };
    return {
      headers: [...root.querySelectorAll('[role="columnheader"]')].map(box),
      rows: [...root.querySelectorAll(".mtrl-accordion__tr--group")].map((row) => [...row.querySelectorAll('[role=cell]')].map(box)),
      expanded: [...root.querySelectorAll(".mtrl-accordion__item button")].map((button) => button.getAttribute("aria-expanded")),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  await page.setViewportSize({ width: 360, height: 780 });
  await page.waitForTimeout(50);
  const conformanceNarrow = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    root: (() => { const root = document.querySelector("#mount .mtrl-accordion"); return root.scrollWidth - root.clientWidth; })(),
  }));
  await page.setViewportSize({ width: 960, height: 780 });
  const conformanceShift = conformanceInitial.rows.map((row) => row.cells);
  ok(conformanceExpanded.headers.every((cell, index) => Math.abs(cell.left - conformanceInitial.headers[index].left) <= 0.5
      && Math.abs(cell.width - conformanceInitial.headers[index].width) <= 0.5)
    && conformanceExpanded.rows.every((cells, rowIndex) => cells.every((cell, columnIndex) =>
      Math.abs(cell.left - conformanceShift[rowIndex][columnIndex].left) <= 0.5
      && Math.abs(cell.width - conformanceShift[rowIndex][columnIndex].width) <= 0.5))
    && conformanceExpanded.expanded.join(",") === "false,true"
    && conformanceExpanded.overflow <= 1 && conformanceNarrow.overflow <= 1 && conformanceNarrow.root <= 1,
  `${name}: conformance expansion/layout reads ${JSON.stringify({ expanded: conformanceExpanded, narrow: conformanceNarrow })}`);
  await page.addScriptTag({ content: axeSource });
  const conformanceAxe = await page.evaluate(async () => {
    const result = await window.axe.run(document, { resultTypes: ["violations"] });
    return result.violations.map((violation) => ({ id: violation.id, impact: violation.impact, nodes: violation.nodes.map((node) => node.target) }));
  });
  ok(conformanceAxe.length === 0, `${name}: conformance axe violations: ${JSON.stringify(conformanceAxe)}`);

  // Axe, variants, demo and screenshots.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await gotoFixture("?support&badge&icon");
  await page.addScriptTag({ content: axeSource });
  const axe = await page.evaluate(async () => {
    const result = await window.axe.run(document, { resultTypes: ["violations"] });
    return result.violations.map((violation) => ({ id: violation.id, impact: violation.impact, nodes: violation.nodes.map((node) => node.target) }));
  });
  ok(axe.length === 0, `${name}: axe violations: ${JSON.stringify(axe)}`);

  await page.goto(`${base}/${gallery}`);
  await page.locator(".mtrl-accordion").first().waitFor();
  ok(await page.evaluate(() => document.querySelectorAll(".mtrl-accordion").length) === 7, `${name}: variants gallery count`);

  const demoErrors = [];
  const demoPage = await browser.newPage({ viewport: { width: 900, height: 700 } });
  demoPage.on("pageerror", (error) => demoErrors.push(`pageerror: ${error.message}`));
  demoPage.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") demoErrors.push(`${message.type()}: ${message.text()}`);
  });
  await demoPage.goto(`${base}/${demo}`);
  await demoPage.waitForFunction(() => window.accordionDemoReady === true);
  const demoState = await demoPage.evaluate(() => ({
    heading: document.querySelector("h2")?.textContent,
    sections: document.querySelectorAll(".mtrl-accordion__item").length,
    firstExpanded: document.querySelector(".mtrl-accordion__header")?.getAttribute("aria-expanded"),
    firstText: document.querySelector(".mtrl-accordion__content")?.textContent,
  }));
  ok(demoState.heading === "Workshop details" && demoState.sections === 2 && demoState.firstExpanded === "true"
    && demoState.firstText?.includes("Doors open at 09:45"),
  `${name}: demo reads ${JSON.stringify(demoState)}`);
  await demoPage.getByRole("button", { name: /^Venue/ }).click();
  await demoPage.waitForFunction(() => document.querySelectorAll(".mtrl-accordion__content")[1]?.textContent.includes("second-floor studio"));
  ok(demoErrors.length === 0, `${name}: demo console: ${demoErrors.join("; ")}`);
  await demoPage.close();
  await page.close();

  if (screenshots) {
    const shot = await browser.newPage({ viewport: { width: 900, height: 640 } });
    await shot.goto(`${base}/${fixture}?support&badge&icon`);
    await shot.waitForFunction(() => window.accordionReady === true);
    await shot.getByRole("button", { name: /^Billing/ }).click();
    await shot.waitForTimeout(350);
    await shot.screenshot({ path: join(screenshots, `accordion-${name}.png`) });
    await shot.close();
    const shotTable = await browser.newPage({ viewport: { width: 900, height: 640 } });
    await shotTable.goto(`${base}/${table}`);
    await shotTable.waitForFunction(() => window.accordionReady === true);
    await shotTable.getByRole("button", { name: /^Workshop schedule/ }).click();
    await shotTable.waitForTimeout(350);
    await shotTable.screenshot({ path: join(screenshots, `accordion-table-${name}.png`) });
    await shotTable.close();
    const shotConformance = await browser.newPage({ viewport: { width: 900, height: 640 } });
    await shotConformance.goto(`${base}/${conformance}`);
    await shotConformance.waitForFunction(() => window.accordionConformanceReady === true);
    await shotConformance.screenshot({ path: join(screenshots, `accordion-conformance-${name}.png`) });
    await shotConformance.close();
  }

  ok(errors.length === 0, `${name}: page errors: ${errors.join("; ")}`);
  if (failures.length) {
    console.error(`${name}: ${failures.length} accordion check failures:\n- ${failures.join("\n- ")}`);
    throw new Error(`${failures.length} accordion check failures in ${name}`);
  }
}
