// The accordion's browser conformance run.
//
// Verifies the table look and Drawer reveal motion in Chromium and WebKit:
// geometry against the add-ons table and md3.io conformance summary reference,
// row surfaces and dividers, hover/focus/press states with the real core
// ripple, the 0fr -> 1fr reveal with scaleY and chevron sync, inert panels and
// focus return, single/multiple expansion, keyboard navigation, options,
// RTL, reduced motion, forced colours, zero axe violations and a clean demo.
//
//   bun run build --production && node scripts/check-accordion.mjs
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { chromium, webkit } from "playwright";
import * as sass from "sass";
import { createServer } from "vite";

const fixture = "test/browser/accordion.html";
const gallery = "test/browser/accordion-variants.html";
const reference = "test/browser/accordion-table-reference.html";
const demo = "test/browser/accordion-demo.html";
const engines = { chromium, webkit };
const args = process.argv.slice(2);
const names = args.filter((arg) => !arg.startsWith("--"));
const screenshots = args.find((arg) => arg.startsWith("--screenshots="))?.slice("--screenshots=".length);
for (const name of names) assert.ok(Object.hasOwn(engines, name), `Unknown browser: ${name}`);

const js = readFileSync("dist/components/accordion/index.mjs");
const css = Buffer.from(sass.compile("src/styles/components/_accordion.scss", {
  loadPaths: ["node_modules"], style: "compressed", logger: sass.Logger.silent,
}).css);
for (const [label, bytes, ceiling] of [["JS", js, 3 * 1024], ["CSS", css, 1024]]) {
  const size = gzipSync(bytes, { level: 9 }).length;
  console.log(`Accordion ${label}: ${bytes.length} B raw, ${size} B gzip (budget ${ceiling} B)`);
  assert.ok(size < ceiling, `${label} exceeds the ${ceiling} B gzip budget`);
}

const axeSource = readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
const server = await createServer({
  configFile: false,
  optimizeDeps: { entries: [fixture, gallery, reference, demo] },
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
      console.log(`${name}: table look, Drawer motion, states, keyboard, options, RTL, reduced motion, forced colours and axe passed`);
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

  // Reference geometry from the add-ons table and md3.io summary styling.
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
      th: style(table.querySelector("thead th")),
      td: style(table.querySelector("tbody td")),
      summaryRow: style(document.querySelector(".summary-row__main")),
      summaryContainer: style(document.querySelector(".summary-rows")),
      summaryDetail: style(document.querySelector(".summary-detail")),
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
  }

  ok(errors.length === 0, `${name}: page errors: ${errors.join("; ")}`);
  if (failures.length) {
    console.error(`${name}: ${failures.length} accordion check failures:\n- ${failures.join("\n- ")}`);
    throw new Error(`${failures.length} accordion check failures in ${name}`);
  }
}
