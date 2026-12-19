// The transfer list's browser conformance run.
//
// Renders the production fixture in test/browser/transfer-list.html and
// checks the controlled transfer contract at the platform level: two labeled
// panes of Material core multi-select rows, visible keyboard-operable move
// controls, local keyed selection, one controlled change event whose ignored
// proposal leaves data/selection/focus untouched, immediate acceptance while
// preserving focus, stable ordering both ways, keyed focus across updates,
// disabled and empty states, theme tokens, forced colours and the element's
// shadow rendering.
//
//   bun run build --production && node scripts/check-transfer-list.mjs
//
// Browser runs hold the server's browser lock; run it as
//   bash ~/repos/team-briefs/conformance-browser-lock.sh builder@material-addons-charts \
//     node scripts/check-transfer-list.mjs
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { chromium } from "playwright";
import { createServer } from "vite";

const DIST = "dist/components/transfer-list/index.mjs";
if (!existsSync(DIST)) {
  console.error(`check-transfer-list: ${DIST} is missing; run \`bun run build --production\` first.`);
  process.exit(2);
}

const server = await createServer({
  configFile: false,
  cacheDir: "node_modules/.vite-transfer-list",
  optimizeDeps: { entries: ["test/browser/transfer-list.html"] },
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

const STAGE = "#transfer-default";
const sourceSel = `${STAGE} [data-pane="source"]`;
const targetSel = `${STAGE} [data-pane="target"]`;
const actionSel = (pane, id) => `${STAGE} [data-pane="${pane}"] .mtrl-list__item[data-id="${id}"] .mtrl-list__action`;
const controlSel = (direction) => `${STAGE} .mtrl-transfer-list__control[data-direction="${direction}"]`;

let browser;
try {
  await server.listen();
  const { port } = server.httpServer.address();
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 900, height: 1400 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${port}/test/browser/transfer-list.html`);
  await page.waitForFunction(() => window.transferReady === true);

  const reset = async () => {
    await page.evaluate(() => {
      window.transferFixture.reset();
      document.activeElement?.blur?.();
    });
  };
  const activeInfo = () => page.evaluate(() => {
    const active = document.activeElement;
    return {
      tag: active?.tagName ?? "",
      cls: active?.className ?? "",
      rowId: active?.closest?.(".mtrl-list__item")?.getAttribute("data-id") ?? null,
      pane: active?.closest?.("[data-pane]")?.getAttribute("data-pane") ?? null,
      direction: active?.getAttribute?.("data-direction") ?? null,
      visible: active?.matches?.(":focus-visible") ?? false,
    };
  });
  const paneIds = () => page.evaluate(() => {
    const read = (pane) => [...document.querySelectorAll(`#transfer-default [data-pane="${pane}"] .mtrl-list__item`)]
      .map((row) => row.getAttribute("data-id"));
    return { source: read("source"), target: read("target") };
  });
  const events = () => page.evaluate(() => window.transferFixture.events.map((detail) => ({
    direction: detail.direction,
    movedIds: [...detail.movedIds],
    source: detail.source.map((item) => item.id),
    target: detail.target.map((item) => item.id),
  })));

  // ── Structure and semantics ─────────────────────────────────────
  const structure = await page.evaluate(() => {
    const root = document.querySelector("#transfer-default .mtrl-transfer-list");
    const pane = (name) => {
      const el = root.querySelector(`[data-pane="${name}"]`);
      const label = el.querySelector(".mtrl-transfer-list__label");
      const list = el.querySelector(".mtrl-list__content");
      return {
        role: el.getAttribute("role"),
        labelledby: el.getAttribute("aria-labelledby"),
        labelId: label?.id ?? "",
        label: label?.textContent ?? "",
        tag: label?.tagName ?? "",
        listRole: list?.getAttribute("role") ?? "",
        listLabel: list?.getAttribute("aria-label") ?? "",
        rows: [...el.querySelectorAll(".mtrl-list__item")].map((row) => {
          const action = row.querySelector(".mtrl-list__action");
          const headline = row.querySelector(".mtrl-list__headline");
          const supporting = row.querySelector(".mtrl-list__supporting");
          return {
            id: row.getAttribute("data-id"),
            role: row.getAttribute("role"),
            headline: headline?.textContent ?? "",
            supporting: supporting?.textContent ?? null,
            actionTag: action?.tagName ?? "",
            pressed: action?.getAttribute("aria-pressed") ?? "",
            disabled: action?.disabled ?? false,
            labelledby: action?.getAttribute("aria-labelledby") ?? "",
            describedby: action?.getAttribute("aria-describedby") ?? "",
            headlineId: headline?.id ?? "",
            supportingId: supporting?.id ?? "",
          };
        }),
      };
    };
    const controls = [...root.querySelectorAll(".mtrl-transfer-list__control")].map((button) => {
      const box = button.getBoundingClientRect();
      return {
        direction: button.getAttribute("data-direction"),
        tag: button.tagName,
        label: button.getAttribute("aria-label"),
        disabled: button.getAttribute("aria-disabled"),
        glyph: button.querySelector("[aria-hidden='true']")?.textContent ?? "",
        width: Math.round(box.width),
        height: Math.round(box.height),
        display: getComputedStyle(button).display,
        visibility: getComputedStyle(button).visibility,
      };
    });
    return {
      role: root.getAttribute("role"),
      label: root.getAttribute("aria-label"),
      disabled: root.getAttribute("aria-disabled"),
      source: pane("source"),
      target: pane("target"),
      controls,
    };
  });
  check(structure.role === "group" && structure.label === "Field picker" && structure.disabled === "false",
    `the root reads ${structure.role} "${structure.label}" disabled ${structure.disabled}`);
  check(structure.source.role === "group" && structure.source.tag === "H3"
    && structure.source.labelId === `${structure.source.labelledby}`
    && structure.source.label === "Available fields"
    && structure.source.listRole === "list" && structure.source.listLabel === "Available fields",
    `the source pane reads ${JSON.stringify(structure.source)}`);
  check(structure.target.label === "Selected fields" && structure.target.listLabel === "Selected fields"
    && structure.target.labelId === structure.target.labelledby,
    `the target pane reads ${JSON.stringify({ ...structure.target, rows: undefined })}`);
  check(structure.source.rows.map((row) => row.id).join(",") === "alpha,bravo,charlie,delta,echo",
    `the source rows read ${structure.source.rows.map((row) => row.id).join(",")}`);
  check(structure.source.rows[0].role === "listitem" && structure.source.rows[0].actionTag === "BUTTON"
    && structure.source.rows[0].pressed === "false"
    && structure.source.rows[0].headline === "Alpha" && structure.source.rows[0].supporting === "First field"
    && structure.source.rows[0].labelledby === structure.source.rows[0].headlineId
    && structure.source.rows[0].describedby === structure.source.rows[0].supportingId,
    `the first row reads ${JSON.stringify(structure.source.rows[0])}`);
  check(structure.source.rows[2].disabled === true, "the disabled item's action is disabled");
  check(structure.controls.length === 2
    && structure.controls[0].direction === "to-target" && structure.controls[0].label === "Move to selected"
    && structure.controls[1].direction === "to-source" && structure.controls[1].label === "Move to available",
    `the move controls read ${JSON.stringify(structure.controls)}`);
  check(structure.controls.every((c) => c.tag === "BUTTON" && c.disabled === "true"
    && c.width >= 36 && c.height >= 36 && c.display !== "none" && c.visibility === "visible"),
  `the move controls are not visible buttons: ${JSON.stringify(structure.controls)}`);
  check(structure.controls[0].glyph === "→" && structure.controls[1].glyph === "←",
    "the move controls lack their visible glyphs");

  let aria = "";
  try {
    aria = await page.locator(STAGE).ariaSnapshot();
  } catch (error) {
    failures.push(`ariaSnapshot failed: ${error.message}`);
  }
  check(/group "Available fields"/.test(aria) && /group "Selected fields"/.test(aria)
    && /list "Available fields"/.test(aria) && /list "Selected fields"/.test(aria)
    && /button "Move to selected"/.test(aria) && /button "Alpha"/.test(aria),
  `the accessibility snapshot lacks group/list/button semantics:\n${aria.slice(0, 600)}`);

  // ── Keyboard selection, arrows and focus marker ─────────────────
  await reset();
  await page.keyboard.press("Tab");
  const firstTab = await activeInfo();
  const firstOutline = await page.evaluate(() => {
    const style = getComputedStyle(document.activeElement);
    return { outline: style.outlineStyle, width: style.outlineWidth };
  });
  check(firstTab.rowId === "alpha" && firstTab.pane === "source" && firstTab.visible,
    `the first tab stop reads ${JSON.stringify(firstTab)}`);
  check(firstOutline.outline === "solid" && firstOutline.width === "3px",
    `the row focus marker reads ${firstOutline.outline} ${firstOutline.width}`);
  await page.keyboard.press("Space");
  await page.waitForFunction(() =>
    document.querySelector('#transfer-default [data-pane="source"] .mtrl-list__item[data-id="alpha"] .mtrl-list__action')
      ?.getAttribute("aria-pressed") === "true");
  const afterSelect = await page.evaluate(() => ({
    selection: window.transferFixture.list.getSelection("source"),
    toTarget: document.querySelector('#transfer-default [data-direction="to-target"]')?.getAttribute("aria-disabled"),
  }));
  check(afterSelect.selection.join(",") === "alpha" && afterSelect.toTarget === "false",
    `keyboard selection reads ${JSON.stringify(afterSelect)}`);
  const pressedAria = await page.locator(STAGE).ariaSnapshot();
  check(/button "Alpha" \[pressed\]/.test(pressedAria) && !/button "Bravo" \[pressed\]/.test(pressedAria),
    `the accessibility snapshot does not convey aria-pressed:\n${pressedAria.slice(0, 600)}`);
  await page.keyboard.press("ArrowDown");
  const afterArrow = await activeInfo();
  check(afterArrow.rowId === "bravo" && afterArrow.pane === "source",
    `ArrowDown moved focus to ${JSON.stringify(afterArrow)}`);
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Space");
  const afterKeys = await page.evaluate(() => ({
    active: document.activeElement?.closest?.(".mtrl-list__item")?.getAttribute("data-id"),
    selection: window.transferFixture.list.getSelection("source"),
    alpha: document.querySelector('#transfer-default [data-id="alpha"] .mtrl-list__action')?.getAttribute("aria-pressed"),
    bravo: document.querySelector('#transfer-default [data-id="bravo"] .mtrl-list__action')?.getAttribute("aria-pressed"),
  }));
  check(afterKeys.active === "alpha" && afterKeys.selection.join(",") === "bravo"
    && afterKeys.alpha === "false" && afterKeys.bravo === "true",
    `keyboard toggles read ${JSON.stringify(afterKeys)}`);

  // ── Declined proposal, pending state and later acceptance ───────
  await reset();
  await page.locator(actionSel("source", "bravo")).click();
  await page.locator(actionSel("source", "delta")).click();
  await page.locator(controlSel("to-target")).focus();
  await page.keyboard.press("Enter");
  const proposal = await events();
  const pendingData = await page.evaluate(() => window.transferFixture.data());
  const pendingSelection = await page.evaluate(() => window.transferFixture.list.getSelection("source"));
  const pendingActive = await activeInfo();
  check(proposal.length === 1 && proposal[0].direction === "to-target"
    && proposal[0].movedIds.join(",") === "bravo,delta"
    && proposal[0].source.join(",") === "alpha,charlie,echo"
    && proposal[0].target.join(",") === "foxtrot,golf,bravo,delta",
  `the proposed move reads ${JSON.stringify(proposal)}`);
  check(pendingData.source.map((item) => item.id).join(",") === "alpha,bravo,charlie,delta,echo"
    && pendingData.target.map((item) => item.id).join(",") === "foxtrot,golf",
  "the ignored proposal changed the membership");
  check(pendingSelection.join(",") === "bravo,delta" && pendingActive.rowId === null
    && pendingActive.direction === "to-target",
  `the ignored proposal changed selection or focus: ${JSON.stringify({ pendingSelection, pendingActive })}`);
  await page.keyboard.press("Space");
  const proposals = await events();
  check(proposals.length === 2 && proposals[1].movedIds.join(",") === "bravo,delta",
    `a second activation did not report the same proposal: ${JSON.stringify(proposals)}`);
  const beforeAccept = await paneIds();
  check(beforeAccept.source.join(",") === "alpha,bravo,charlie,delta,echo",
    "repeated ignored proposals changed the panes");
  const acceptedLater = await page.evaluate(() => window.transferFixture.acceptPending());
  const afterAccept = await paneIds();
  const acceptState = await page.evaluate(() => ({
    selection: window.transferFixture.list.getSelection("source"),
    active: document.activeElement?.getAttribute("data-direction") ?? null,
    toTarget: document.querySelector('#transfer-default [data-direction="to-target"]')?.getAttribute("aria-disabled"),
  }));
  check(acceptedLater && afterAccept.source.join(",") === "alpha,charlie,echo"
    && afterAccept.target.join(",") === "foxtrot,golf,bravo,delta",
  `the later acceptance reads ${JSON.stringify(afterAccept)}`);
  check(acceptState.selection.length === 0 && acceptState.active === "to-target" && acceptState.toTarget === "true",
    `the later acceptance reads ${JSON.stringify(acceptState)}`);

  // ── Immediate acceptance both ways with stable ordering ─────────
  await reset();
  await page.evaluate(() => window.transferFixture.setAccept(true));
  await page.locator(actionSel("source", "delta")).click();
  await page.locator(actionSel("source", "bravo")).click();
  await page.locator(controlSel("to-target")).focus();
  await page.keyboard.press("Enter");
  const accepted = await events();
  const forwardIds = await paneIds();
  const forwardActive = await activeInfo();
  check(accepted.length === 1 && accepted[0].movedIds.join(",") === "bravo,delta"
    && accepted[0].target.join(",") === "foxtrot,golf,bravo,delta",
  `the accepted forward move reads ${JSON.stringify(accepted)}`);
  check(forwardIds.source.join(",") === "alpha,charlie,echo"
    && forwardIds.target.join(",") === "foxtrot,golf,bravo,delta",
  `the forward panes read ${JSON.stringify(forwardIds)}`);
  check(forwardActive.direction === "to-target", `the immediate acceptance lost focus to ${JSON.stringify(forwardActive)}`);
  const movedAria = await page.locator(STAGE).ariaSnapshot();
  check(/group "Available fields"/.test(movedAria) && /group "Selected fields"/.test(movedAria)
    && /button "Bravo"/.test(movedAria) && /button "Delta"/.test(movedAria)
    && !/\[pressed\]/.test(movedAria),
  `the accepted accessibility snapshot lacks the moved rows or a clear selection:\n${movedAria.slice(0, 800)}`);
  await page.locator(actionSel("target", "foxtrot")).click();
  await page.locator(actionSel("target", "bravo")).click();
  await page.locator(controlSel("to-source")).focus();
  await page.keyboard.press("Space");
  const back = await events();
  const backIds = await paneIds();
  const backActive = await activeInfo();
  check(back.length === 2 && back[1].direction === "to-source"
    && back[1].movedIds.join(",") === "foxtrot,bravo"
    && back[1].source.join(",") === "alpha,charlie,echo,foxtrot,bravo"
    && back[1].target.join(",") === "golf,delta",
  `the reverse proposal reads ${JSON.stringify(back)}`);
  check(backIds.source.join(",") === "alpha,charlie,echo,foxtrot,bravo"
    && backIds.target.join(",") === "golf,delta",
  `the reverse panes read ${JSON.stringify(backIds)}`);
  check(backActive.direction === "to-source", `the reverse acceptance lost focus to ${JSON.stringify(backActive)}`);

  // ── Keyed focus across controlled updates ───────────────────────
  await reset();
  await page.locator(actionSel("source", "alpha")).focus();
  await page.evaluate(() => window.transferFixture.moveAlphaExternally());
  const movedFocus = await activeInfo();
  check(movedFocus.rowId === "alpha" && movedFocus.pane === "target",
    `focus did not follow the moved key ${JSON.stringify(movedFocus)}`);
  await reset();
  await page.locator(actionSel("source", "bravo")).focus();
  await page.evaluate(() => window.transferFixture.reorderSource());
  const reorderFocus = await activeInfo();
  const reorderedIds = await paneIds();
  check(reorderFocus.rowId === "bravo" && reorderFocus.pane === "source"
    && reorderedIds.source.join(",") === "echo,delta,charlie,bravo,alpha",
  `focus did not stay on the reordered key ${JSON.stringify({ reorderFocus, reorderedIds })}`);
  await reset();
  await page.locator(actionSel("source", "bravo")).focus();
  await page.evaluate(() => window.transferFixture.removeBravo());
  const removedFocus = await activeInfo();
  check(removedFocus.rowId === "alpha" && removedFocus.pane === "source",
    `focus did not fall to the first surviving source row ${JSON.stringify(removedFocus)}`);

  // ── Disabled option ─────────────────────────────────────────────
  await reset();
  await page.locator(actionSel("source", "alpha")).click();
  await page.evaluate(() => window.transferFixture.list.setOptions({ disabled: true }));
  const disabledState = await page.evaluate(() => {
    const root = document.querySelector("#transfer-default .mtrl-transfer-list");
    return {
      root: root.getAttribute("aria-disabled"),
      panes: [...root.querySelectorAll("[data-pane]")].map((pane) => pane.getAttribute("aria-disabled")),
      controls: [...root.querySelectorAll(".mtrl-transfer-list__control")].map((b) => b.getAttribute("aria-disabled")),
    };
  });
  check(disabledState.root === "true" && disabledState.panes.every((value) => value === "true")
    && disabledState.controls.every((value) => value === "true"),
  `the disabled state reads ${JSON.stringify(disabledState)}`);
  await page.evaluate(() => {
    document.querySelector('#transfer-default [data-pane="source"] .mtrl-list__item[data-id="delta"] .mtrl-list__action')?.click();
    document.querySelector('#transfer-default [data-direction="to-target"]')?.click();
  });
  const blocked = await page.evaluate(() => ({
    selection: window.transferFixture.list.getSelection("source"),
    events: window.transferFixture.events.length,
  }));
  check(blocked.selection.join(",") === "alpha" && blocked.events === 0,
    `the disabled list still changed: ${JSON.stringify(blocked)}`);
  await page.evaluate(() => window.transferFixture.list.setOptions({ disabled: false }));
  const enabledState = await page.evaluate(() => ({
    root: document.querySelector("#transfer-default .mtrl-transfer-list")?.getAttribute("aria-disabled"),
    toTarget: document.querySelector('#transfer-default [data-direction="to-target"]')?.getAttribute("aria-disabled"),
    paneDisabled: document.querySelector('#transfer-default [data-pane="source"]')?.getAttribute("aria-disabled"),
  }));
  check(enabledState.root === "false" && enabledState.toTarget === "false" && enabledState.paneDisabled === null,
    `the re-enabled state reads ${JSON.stringify(enabledState)}`);

  // ── Empty panes ─────────────────────────────────────────────────
  await reset();
  const empty = await page.evaluate(() => {
    const root = document.querySelector("#transfer-empty .mtrl-transfer-list");
    const read = (name) => {
      const pane = root.querySelector(`[data-pane="${name}"]`);
      const message = pane.querySelector(".mtrl-list__empty");
      return {
        label: pane.querySelector(".mtrl-transfer-list__label")?.textContent,
        listRole: pane.querySelector(".mtrl-list__content")?.getAttribute("role"),
        listLabel: pane.querySelector(".mtrl-list__content")?.getAttribute("aria-label"),
        text: message?.textContent ?? "",
        visible: message ? message.getBoundingClientRect().height > 0 : false,
        rows: pane.querySelectorAll(".mtrl-list__item").length,
      };
    };
    const before = window.transferFixture.events.length;
    root.querySelector('[data-direction="to-target"]')?.click();
    root.querySelector('[data-direction="to-source"]')?.click();
    return {
      source: read("source"),
      target: read("target"),
      controls: [...root.querySelectorAll(".mtrl-transfer-list__control")].map((b) => b.getAttribute("aria-disabled")),
      newEvents: window.transferFixture.events.length - before,
    };
  });
  check(empty.source.label === "Empty source" && empty.target.label === "Empty target"
    && empty.source.listRole === "list" && empty.target.listLabel === "Empty target",
  `the empty panes read ${JSON.stringify({ source: empty.source, target: empty.target })}`);
  check(empty.source.text === "No items" && empty.target.text === "No items"
    && empty.source.visible && empty.target.visible
    && empty.source.rows === 0 && empty.target.rows === 0
    && empty.controls.every((value) => value === "true") && empty.newEvents === 0,
  `the empty state reads ${JSON.stringify(empty)}`);

  // ── Themes ──────────────────────────────────────────────────────
  await reset();
  await page.locator(actionSel("source", "alpha")).click();
  const rowsTable = [];
  const colours = {};
  for (const entry of THEMES) {
    await page.evaluate(
      ([theme, contrast, mode]) => window.transferFixture.setTheme(theme, contrast, mode),
      [entry.theme, entry.contrast, entry.mode],
    );
    await page.waitForTimeout(30);
    const data = await page.evaluate(() => {
      const root = document.querySelector("#transfer-default .mtrl-transfer-list");
      const label = root.querySelector(".mtrl-transfer-list__label");
      const list = root.querySelector(".mtrl-list");
      const control = root.querySelector(".mtrl-transfer-list__control");
      const selected = root.querySelector('.mtrl-list__item[data-id="alpha"]');
      return {
        label: getComputedStyle(label).color,
        labelSize: getComputedStyle(label).fontSize,
        list: getComputedStyle(list).backgroundColor,
        listHeight: getComputedStyle(list).blockSize,
        control: getComputedStyle(control).color,
        controlBackground: getComputedStyle(control).backgroundColor,
        selected: getComputedStyle(selected).backgroundColor,
      };
    });
    colours[entry.name] = data;
    rowsTable.push(`| ${entry.name} | ${hex(data.label)} | ${hex(data.list)} | ${hex(data.controlBackground)} |`);
    check(rgb(data.label) !== null && rgb(data.list) !== null && rgb(data.control) !== null
      && rgb(data.controlBackground) !== null && rgb(data.selected) !== null,
    `${entry.name}: the theme colours do not resolve`);
    check(data.labelSize === "14px" && data.listHeight === "220px",
      `${entry.name}: the label/list metrics read ${data.labelSize} / ${data.listHeight}`);
  }
  check(hex(colours.light.label) !== hex(colours.dark.label)
    && hex(colours.light.list) !== hex(colours.dark.list),
  "the label or pane colour does not change between light and dark");
  check(hex(colours.light.selected) !== hex(colours.dark.selected),
    "the selected row colour does not change between light and dark");

  // ── Forced colours and control focus marker ─────────────────────
  await page.emulateMedia({ forcedColors: "active" });
  await page.evaluate(() => window.transferFixture.setTheme("baseline"));
  await reset();
  await page.locator(actionSel("source", "echo")).focus();
  await page.keyboard.press("Tab");
  const forced = await page.evaluate(() => {
    const root = document.querySelector("#transfer-default .mtrl-transfer-list");
    const label = root.querySelector(".mtrl-transfer-list__label");
    const list = root.querySelector(".mtrl-list");
    const control = document.activeElement;
    const style = getComputedStyle(control);
    return {
      label: getComputedStyle(label).color,
      listBackground: getComputedStyle(list).backgroundColor,
      listBorder: getComputedStyle(list).borderStyle,
      listBorderWidth: getComputedStyle(list).borderWidth,
      controlBackground: style.backgroundColor,
      controlColor: style.color,
      controlBorder: style.borderStyle,
      controlOutline: style.outlineStyle,
      controlOutlineWidth: style.outlineWidth,
      controlDirection: control?.getAttribute("data-direction") ?? null,
    };
  });
  const forcedSystem = /^rgb\((0, 0, 0|255, 255, 255)\)$/;
  check(forcedSystem.test(forced.label) && forcedSystem.test(forced.listBackground)
    && forcedSystem.test(forced.controlBackground) && forcedSystem.test(forced.controlColor),
  `forced colours do not resolve to system colours: ${JSON.stringify(forced)}`);
  check(forced.listBorder === "solid" && forced.listBorderWidth === "1px",
    `forced colours: the pane border reads ${forced.listBorder} ${forced.listBorderWidth}`);
  check(forced.controlDirection === "to-target" && forced.controlBorder === "solid"
    && forced.controlOutline === "solid" && forced.controlOutlineWidth === "2px",
  `forced colours: the focused control reads ${JSON.stringify(forced)}`);
  await page.emulateMedia({ forcedColors: "none" });
  await page.evaluate(() => window.transferFixture.setTheme("baseline"));

  // ── The element ─────────────────────────────────────────────────
  await reset();
  const element = await page.evaluate(() => {
    const host = window.transferFixture.element();
    const root = host.shadowRoot?.querySelector(".mtrl-transfer-list");
    const pane = (name) => {
      const el = root?.querySelector(`[data-pane="${name}"]`);
      return {
        label: el?.querySelector(".mtrl-transfer-list__label")?.textContent ?? "",
        listRole: el?.querySelector(".mtrl-list__content")?.getAttribute("role") ?? "",
        listLabel: el?.querySelector(".mtrl-list__content")?.getAttribute("aria-label") ?? "",
        rows: [...(el?.querySelectorAll(".mtrl-list__item") ?? [])].map((row) => row.getAttribute("data-id")),
      };
    };
    const control = host.shadowRoot?.querySelector('.mtrl-transfer-list__control[data-direction="to-target"]');
    control?.focus();
    return {
      role: root?.getAttribute("role") ?? "",
      label: root?.getAttribute("aria-label") ?? "",
      height: root?.style.getPropertyValue("--mtrl-transfer-list-height") ?? "",
      listHeight: root ? getComputedStyle(root.querySelector(".mtrl-list")).blockSize : "",
      listBorder: root ? getComputedStyle(root.querySelector(".mtrl-list")).borderStyle : "",
      source: pane("source"),
      target: pane("target"),
      active: host.shadowRoot?.activeElement === control,
    };
  });
  check(element.role === "group" && element.label === "Message routing" && element.height === "200px"
    && element.listHeight === "200px" && element.listBorder === "solid",
  `the element reads ${JSON.stringify(element)}`);
  check(element.source.label === "Inbox" && element.source.listRole === "list"
    && element.source.listLabel === "Inbox"
    && element.source.rows.join(",") === "inbox-one,inbox-two"
    && element.target.label === "Archive" && element.target.rows.join(",") === "archive-one",
  `the element panes read ${JSON.stringify({ source: element.source, target: element.target })}`);
  await page.evaluate(() => {
    const host = window.transferFixture.element();
    host.shadowRoot.querySelector('[data-pane="source"] .mtrl-list__item[data-id="inbox-one"] .mtrl-list__action')?.click();
  });
  await page.keyboard.press("Enter");
  const elementState = await page.evaluate(() => {
    const host = window.transferFixture.element();
    const root = host.shadowRoot;
    const control = root.querySelector('.mtrl-transfer-list__control[data-direction="to-target"]');
    const read = (pane) => [...root.querySelectorAll(`[data-pane="${pane}"] .mtrl-list__item`)]
      .map((row) => row.getAttribute("data-id"));
    return {
      events: window.transferFixture.elementEvents.length,
      detail: window.transferFixture.elementEvents.at(-1)
        ? {
          direction: window.transferFixture.elementEvents.at(-1).direction,
          movedIds: window.transferFixture.elementEvents.at(-1).movedIds,
        }
        : null,
      source: read("source"),
      target: read("target"),
      active: root.activeElement === control,
      selection: host.getSelection("source"),
    };
  });
  check(elementState.events === 1 && elementState.detail?.direction === "to-target"
    && elementState.detail?.movedIds?.join(",") === "inbox-one"
    && elementState.source.join(",") === "inbox-two"
    && elementState.target.join(",") === "archive-one,inbox-one",
  `the element change reads ${JSON.stringify(elementState)}`);
  check(elementState.active && elementState.selection.length === 0,
    `the element acceptance lost focus or selection: ${JSON.stringify(elementState)}`);
  await page.evaluate(() => window.transferFixture.element().setAttribute("disabled", ""));
  const elementDisabled = await page.evaluate(() =>
    window.transferFixture.element().shadowRoot.querySelector(".mtrl-transfer-list")?.getAttribute("aria-disabled"));
  check(elementDisabled === "true", `the element disabled attribute reads "${elementDisabled}"`);
  await page.evaluate(() => {
    const host = window.transferFixture.element();
    host.removeAttribute("disabled");
    host.setAttribute("source-label", "Queue");
  });
  const relabel = await page.evaluate(() => {
    const host = window.transferFixture.element();
    const pane = host.shadowRoot.querySelector('[data-pane="source"]');
    return {
      label: pane?.querySelector(".mtrl-transfer-list__label")?.textContent,
      listLabel: pane?.querySelector(".mtrl-list__content")?.getAttribute("aria-label"),
    };
  });
  check(relabel.label === "Queue" && relabel.listLabel === "Queue",
    `the element relabel reads ${JSON.stringify(relabel)}`);

  const identity = await page.evaluate(() => {
    const ids = [...document.querySelectorAll("[id]")].map((node) => node.id);
    return ids.filter((id, at) => ids.indexOf(id) !== at);
  });
  check(identity.length === 0, `duplicate ids: ${identity.join(", ")}`);
  check(errors.length === 0, `page errors: ${errors.join("; ")}`);

  console.log("Transfer list browser conformance");
  console.log("| Theme | Label | Pane | Control |");
  console.log("|---|---|---|---|");
  console.log(rowsTable.join("\n"));
  console.log(`Panes: group "${structure.label}", source list "${structure.source.listLabel}" (${structure.source.rows.length} rows), target list "${structure.target.listLabel}" (${structure.target.rows.length} rows).`);
  console.log(`Controls: ${structure.controls.map((c) => `${c.label} ${c.width}x${c.height}`).join(", ")}.`);
  console.log(`Keyboard: Tab -> alpha (${firstOutline.outline} ${firstOutline.width}), Space selects, ArrowDown -> bravo, toggles -> ${afterKeys.selection.join(",")}.`);
  console.log(`Proposal: ${proposal.map((p) => `${p.direction}:${p.movedIds.join("+")}`).join(" | ")}; ignored preserved membership, selection and control focus; later acceptance -> ${afterAccept.source.join(",")} / ${afterAccept.target.join(",")}.`);
  console.log(`Accepted: forward -> ${forwardIds.source.join(",")} / ${forwardIds.target.join(",")}; reverse -> ${backIds.source.join(",")} / ${backIds.target.join(",")}; focus kept on the controls.`);
  console.log(`Keyed focus: moved alpha -> ${movedFocus.pane} ${movedFocus.rowId}; reorder stayed ${reorderFocus.rowId}; removal fell to ${removedFocus.rowId}.`);
  console.log(`Forced colours: label ${hex(forced.label)}, pane ${hex(forced.listBackground)}, focused control ${forced.controlDirection} outline ${forced.controlOutline} ${forced.controlOutlineWidth}.`);
  console.log(`Element: "${element.label}" ${element.source.label}/${element.target.label}, active ${elementState.active}, events ${elementState.events}.`);
  console.log(`Empty: ${empty.source.text}; blocked disabled: ${blocked.selection.join(",")} events ${blocked.events}.`);
  console.log("Accessibility snapshot: group/list labels and button names; Alpha is [pressed] after local selection; after acceptance the moved rows appear with no [pressed]; focus stayed on the move control. The component has no live region and this check does not test screen-reader speech.");

  if (failures.length > 0) {
    console.error(`\n${failures.length} transfer list check ${failures.length === 1 ? "failure" : "failures"}:`);
    for (const failure of failures) console.error(`- ${failure}`);
    process.exitCode = 1;
  } else {
    console.log("All transfer list checks passed.");
  }
} finally {
  await browser?.close();
  await server.close();
}
