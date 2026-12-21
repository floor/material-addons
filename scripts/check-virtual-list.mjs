// The virtual list's browser conformance run.
//
// Runs the production fixture in Chromium and WebKit and checks Material core
// token geometry against a core List reference, hover/pressed/focus/selected/
// disabled states, bounded scrolling and recycling, vertical RTL layout,
// reduced motion, forced colours, the listbox pattern with complete keyboard
// traversal, focus retention across recycling, axe accessibility with zero
// violations, and a clean console for the demo.
//
//   bun run build --production
//   bash ~/repos/team-briefs/conformance-browser-lock.sh builder@material-addons-charts \
//     bash -c 'source ~/.local/pw-libs/env.sh && node scripts/check-virtual-list.mjs'
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkVirtualListM2a } from "./check-virtual-list-m2a.mjs";
import { checkVirtualListM2b } from "./check-virtual-list-m2b.mjs";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, webkit } from "playwright";
import { createServer } from "vite";
import { MATERIAL_DEPS } from "./vite-deps.mjs";

const fixture = "test/browser/virtual-list.html";
const axeSource = readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
const screenshots = await mkdtemp(join(process.env.TMPDIR ?? tmpdir(), "virtual-list-screenshots."));
const server = await createServer({
  configFile: false,
  optimizeDeps: { include: MATERIAL_DEPS, entries: [fixture] },
  server: { host: "127.0.0.1", port: 0, hmr: false },
});

const failures = [];
const check = (condition, message) => {
  try {
    assert.ok(condition, message);
  } catch (error) {
    failures.push(error.message);
  }
};

const coreFields = ["height", "paddingTop", "paddingBottom", "paddingLeft", "paddingRight", "borderTopLeftRadius", "borderTopRightRadius", "borderBottomLeftRadius", "borderBottomRightRadius", "backgroundColor", "color"];

try {
  await server.listen();
  const url = `http://127.0.0.1:${server.httpServer.address().port}/${fixture}`;
  for (const [name, engine] of [["chromium", chromium], ["webkit", webkit]]) {
    const browser = await engine.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 1200, height: 1000 } });
      const errors = [];
      const consoleErrors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error" || message.type() === "warning") consoleErrors.push(`${message.type()}: ${message.text()}`);
      });
      await page.goto(url);
      await page.waitForFunction(() => window.virtualListReady === true);
      await page.locator("#selection [role=option]").first().waitFor();
      await page.waitForFunction(() => {
        const bar = document.querySelector("#selection .mtrl-virtual-list-engine-scrollbar");
        return bar && bar.getBoundingClientRect().height > 0;
      });

      const heading = await page.locator("h1").textContent();
      check(heading === "Workshop directory", `${name}: the demo heading reads "${heading}"`);
      const mounted = await page.locator("#selection .mtrl-list__item").count();
      check(mounted > 0 && mounted < 50, `${name} mounted ${mounted} of 1,000 rows`);
      const uniqueIds = await page.locator("[role=option][id]").evaluateAll((rows) =>
        new Set(rows.map((row) => row.id)).size === rows.length);
      check(uniqueIds, `${name} reused option DOM IDs across lists`);

      // ── Geometry from core Material tokens / core List reference ──────
      const geometry = await page.evaluate(() => {
        const cs = getComputedStyle(document.documentElement);
        const token = (constant) => cs.getPropertyValue(`--mtrl-sys-${constant}`).trim();
        const tokenColor = (role, property = "color") => {
          const probe = document.createElement("div");
          probe.style.setProperty(property, `var(--mtrl-sys-color-${role})`);
          document.body.append(probe);
          const value = getComputedStyle(probe)[property === "background-color" ? "backgroundColor" : "color"];
          probe.remove();
          return value;
        };
        const fields = (el) => {
          const s = getComputedStyle(el);
          return {
            height: s.height, paddingTop: s.paddingTop, paddingBottom: s.paddingBottom,
            paddingLeft: s.paddingLeft, paddingRight: s.paddingRight,
            borderTopLeftRadius: s.borderTopLeftRadius, borderTopRightRadius: s.borderTopRightRadius,
            borderBottomLeftRadius: s.borderBottomLeftRadius, borderBottomRightRadius: s.borderBottomRightRadius,
            backgroundColor: s.backgroundColor, color: s.color,
          };
        };
        const ref = document.createElement("div");
        ref.className = "mtrl-list mtrl-list--segmented";
        ref.style.width = "360px";
        const content = document.createElement("div");
        content.className = "mtrl-list__content";
        for (let index = 0; index < 3; index++) {
          const row = document.createElement("div");
          row.className = "mtrl-list__item mtrl-list__item--one-line";
          const text = document.createElement("div");
          text.className = "mtrl-list__text";
          const headline = document.createElement("div");
          headline.className = "mtrl-list__headline";
          headline.textContent = "Reference";
          text.append(headline);
          row.append(text);
          content.append(row);
        }
        ref.append(content);
        document.body.append(ref);
        const reference = { first: fields(content.children[0]), middle: fields(content.children[1]), last: fields(content.children[2]), gap: getComputedStyle(content).rowGap };
        ref.remove();
        const selection = document.getElementById("selection");
        const row0 = selection.querySelector("[data-id='row-0']");
        const row1 = selection.querySelector("[data-id='row-1']");
        const row2 = selection.querySelector("[data-id='row-2']");
        const rect0 = row0.getBoundingClientRect();
        const rect1 = row1.getBoundingClientRect();
        const rect2 = row2.getBoundingClientRect();
        return {
          tokens: {
            extraSmall: token("shape-corner-extra-small"),
            large: token("shape-corner-large"),
            full: token("shape-corner-full"),
            secondary: tokenColor("secondary"),
            secondaryContainer: tokenColor("secondary-container", "background-color"),
            onSecondaryContainer: tokenColor("on-secondary-container"),
            outlineVariant: tokenColor("outline-variant", "background-color"),
            onSurface: tokenColor("on-surface"),
          },
          reference,
          virtual: { first: fields(row0), middle: fields(row1), middle2: fields(row2) },
          gapPixels: rect1.top - rect0.top - rect0.height,
          secondGapPixels: rect2.top - rect1.top - rect1.height,
          row0Rect: { height: rect0.height, top: rect0.top },
        };
      });
      check(geometry.tokens.extraSmall === "4px" && geometry.tokens.large === "16px" && geometry.tokens.full === "9999px",
        `${name}: shape tokens read ${JSON.stringify(geometry.tokens)}`);
      for (const field of coreFields) {
        check(geometry.virtual.first[field] === geometry.reference.first[field],
          `${name}: first row ${field} ${JSON.stringify(geometry.virtual.first[field])} != core ${JSON.stringify(geometry.reference.first[field])}`);
        check(geometry.virtual.middle[field] === geometry.reference.middle[field],
          `${name}: middle row ${field} ${JSON.stringify(geometry.virtual.middle[field])} != core ${JSON.stringify(geometry.reference.middle[field])}`);
      }
      check(geometry.gapPixels === parseFloat(geometry.reference.gap) && geometry.gapPixels === 2,
        `${name}: segmented gap ${geometry.gapPixels}px != core ${geometry.reference.gap}`);
      check(geometry.secondGapPixels === geometry.gapPixels,
        `${name}: second segmented gap ${geometry.secondGapPixels}px != ${geometry.gapPixels}px`);
      check(geometry.virtual.first.borderTopLeftRadius === geometry.tokens.large
        && geometry.virtual.first.borderBottomLeftRadius === geometry.tokens.extraSmall
        && geometry.virtual.middle.borderTopLeftRadius === geometry.tokens.extraSmall,
      `${name}: segmented corner tokens do not match the 16/4 dp shapes`);

      // ── Initial roles and listbox structure ──────────────────────────
      const initialRoles = await page.evaluate(() => {
        const selection = document.getElementById("selection");
        const navigation = document.getElementById("navigation");
        const grouped = document.getElementById("groups");
        const groupListbox = document.getElementById("group-listbox");
        const content = (id) => document.querySelector(`#${id} .mtrl-virtual-list-engine-content`);
        const header = grouped.querySelector(".mtrl-virtual-list-engine-group-header");
        const sticky = grouped.querySelector(".mtrl-virtual-list-engine-sticky-header");
        const listboxHeader = groupListbox.querySelector(".mtrl-virtual-list-engine-group-header");
        const row = (id) => document.querySelector(`#${id} [role=option]`);
        return {
          selection: {
            role: content("selection").getAttribute("role"),
            label: content("selection").getAttribute("aria-label"),
            tabindex: content("selection").getAttribute("tabindex"),
            rowRole: selection.querySelector("[data-id='row-0']").getAttribute("role"),
            posinset: selection.querySelector("[data-id='row-0']").getAttribute("aria-posinset"),
            setsize: selection.querySelector("[data-id='row-0']").getAttribute("aria-setsize"),
            disabled: selection.querySelector("[data-id='row-1']").getAttribute("aria-disabled"),
          },
          navigation: {
            role: content("navigation").getAttribute("role"),
            tabindex: content("navigation").getAttribute("tabindex"),
            rowRole: row("navigation").getAttribute("role"),
          },
          grouped: {
            role: content("groups").getAttribute("role"),
            tabindex: content("groups").getAttribute("tabindex"),
            rowRole: grouped.querySelector("[data-id='row-0']").getAttribute("role"),
            headerRole: header.getAttribute("role"),
            headingRole: header.querySelector("h3").getAttribute("role") ?? "heading",
            headingText: header.querySelector("h3").textContent,
            headingCount: [...grouped.querySelectorAll("h3")].filter((heading) => !heading.closest('[aria-hidden="true"]')).length,
            stickyHeadingHidden: Boolean(sticky.querySelector("h3")) && sticky.getAttribute("aria-hidden") === "true",
            stickyRole: sticky.getAttribute("role"),
            stickyHidden: sticky.getAttribute("aria-hidden"),
          },
          groupListbox: {
            role: content("group-listbox").getAttribute("role"),
            tabindex: content("group-listbox").getAttribute("tabindex"),
            rowRole: row("group-listbox").getAttribute("role"),
            posinset: row("group-listbox").getAttribute("aria-posinset"),
            setsize: row("group-listbox").getAttribute("aria-setsize"),
            headerRole: listboxHeader.getAttribute("role"),
            headingRole: listboxHeader.querySelector("h3").getAttribute("role"),
          },
        };
      });
      check(initialRoles.selection.role === "listbox" && initialRoles.selection.label === "selection contacts"
        && initialRoles.selection.tabindex === "0" && initialRoles.selection.rowRole === "option"
        && initialRoles.selection.posinset === "1" && initialRoles.selection.setsize === "1000"
        && initialRoles.selection.disabled === "true",
      `${name}: selection listbox structure reads ${JSON.stringify(initialRoles.selection)}`);
      check(initialRoles.navigation.role === "listbox" && initialRoles.navigation.tabindex === "0"
        && initialRoles.navigation.rowRole === "option",
      `${name}: navigation listbox structure reads ${JSON.stringify(initialRoles.navigation)}`);
      check(initialRoles.grouped.role === "list" && initialRoles.grouped.tabindex === "0"
        && initialRoles.grouped.rowRole === "listitem" && initialRoles.grouped.headerRole === "listitem"
        && initialRoles.grouped.headingRole === "heading" && initialRoles.grouped.headingText === "Workshops"
        && initialRoles.grouped.headingCount === 1 && initialRoles.grouped.stickyHeadingHidden === true
        && initialRoles.grouped.stickyRole === "presentation" && initialRoles.grouped.stickyHidden === "true",
      `${name}: grouped display list structure reads ${JSON.stringify(initialRoles.grouped)}`);
      check(initialRoles.groupListbox.role === "listbox" && initialRoles.groupListbox.tabindex === "0"
        && initialRoles.groupListbox.rowRole === "option" && initialRoles.groupListbox.posinset === "1"
        && initialRoles.groupListbox.setsize === "1000" && initialRoles.groupListbox.headerRole === "presentation"
        && initialRoles.groupListbox.headingRole === "presentation",
      `${name}: grouped listbox structure reads ${JSON.stringify(initialRoles.groupListbox)}`);

      // ── Complete keyboard traversal on the a11y listbox ──────────────
      const navigationContent = page.locator("#navigation .mtrl-virtual-list-engine-content");
      await navigationContent.focus();
      const navigationStates = [];
      for (const key of ["Home", "ArrowDown", "ArrowUp", "PageDown", "PageUp", "End", "Home"]) {
        await page.keyboard.press(key);
        const state = await page.evaluate((pressed) => {
          const list = document.getElementById("navigation");
          const content = list.querySelector(".mtrl-virtual-list-engine-content");
          const id = content.getAttribute("aria-activedescendant");
          const target = id ? list.ownerDocument.getElementById(id) : null;
          const viewport = list.querySelector(".mtrl-virtual-list-engine-viewport");
          const focused = list.querySelector(".mtrl-virtual-list-engine-item--focused");
          return {
            key: pressed, id, dataId: target?.getAttribute("data-id") ?? null,
            inList: target ? list.contains(target) : false, focus: document.activeElement === content,
            focusedClass: focused?.getAttribute("data-id") ?? null,
            scrollTop: viewport.scrollTop,
            rows: list.querySelectorAll(".mtrl-virtual-list-engine-item").length,
            unique: new Set([...list.querySelectorAll(".mtrl-virtual-list-engine-item")].map((row) => row.id)).size
              === list.querySelectorAll(".mtrl-virtual-list-engine-item").length,
          };
        }, key);
        navigationStates.push(state);
      }
      const navByKey = (key, occurrence = 0) => navigationStates.filter((state) => state.key === key)[occurrence];
      check(navByKey("Home").dataId === "row-0", `${name}: Home focused ${navByKey("Home").dataId}`);
      check(navByKey("ArrowDown").dataId === "row-2", `${name}: ArrowDown skipped disabled row-1 and focused ${navByKey("ArrowDown").dataId}`);
      check(navByKey("ArrowUp").dataId === "row-0", `${name}: ArrowUp focused ${navByKey("ArrowUp").dataId}`);
      check(navByKey("PageDown").dataId === "row-4", `${name}: PageDown focused ${navByKey("PageDown").dataId}`);
      check(navByKey("PageUp").dataId === "row-0", `${name}: PageUp focused ${navByKey("PageUp").dataId}`);
      check(navByKey("End").dataId === "row-999" && navByKey("End").scrollTop > 0,
        `${name}: End focused ${navByKey("End").dataId} at scroll ${navByKey("End").scrollTop}`);
      check(navigationStates.every((state) => state.focus && state.inList && state.unique
        && state.focusedClass === state.dataId && state.rows > 0 && state.rows < 50),
      `${name}: keyboard traversal lost focus, active target or row bounds: ${JSON.stringify(navigationStates)}`);

      // ── Selection keyboard, disabled click and focus across recycling ─
      const selectionContent = page.locator("#selection .mtrl-virtual-list-engine-content");
      await selectionContent.focus();
      const selectionStates = [];
      for (const key of ["Home", "ArrowDown", "Space", "ArrowDown", "Enter"]) {
        await page.keyboard.press(key);
        const state = await page.evaluate((pressed) => {
          const list = document.getElementById("selection");
          const content = list.querySelector(".mtrl-virtual-list-engine-content");
          const id = content.getAttribute("aria-activedescendant");
          const target = id ? list.ownerDocument.getElementById(id) : null;
          return {
            key: pressed, dataId: target?.getAttribute("data-id") ?? null,
            selected: window.virtualListFixture.selectable.getSelected(),
            ariaSelected: target?.getAttribute("aria-selected"),
            selectedClass: target?.classList.contains("mtrl-list__item--selected"),
            focus: document.activeElement === content,
          };
        }, key);
        selectionStates.push(state);
      }
      const selByKey = (key, occurrence = 0) => selectionStates.filter((state) => state.key === key)[occurrence];
      check(selByKey("Home").dataId === "row-0", `${name}: selection Home focused ${selByKey("Home").dataId}`);
      check(selByKey("ArrowDown").dataId === "row-2", `${name}: selection ArrowDown skipped disabled row-1 and focused ${selByKey("ArrowDown").dataId}`);
      check(selByKey("Space").selected.join() === "row-2" && selByKey("Space").ariaSelected === "true"
        && selByKey("Space").selectedClass === true,
      `${name}: Space selection reads ${JSON.stringify(selByKey("Space"))}`);
      check(selByKey("ArrowDown", 1).dataId === "row-3", `${name}: selection ArrowDown focused ${selByKey("ArrowDown", 1).dataId}`);
      check(selByKey("Enter").selected.join() === "row-3" && selByKey("Enter").ariaSelected === "true",
        `${name}: Enter selection reads ${JSON.stringify(selByKey("Enter"))}`);
      check(selectionStates.every((state) => state.focus), `${name}: selection keyboard lost focus: ${JSON.stringify(selectionStates)}`);

      // Disabled pointer click is ignored.
      await page.locator("#selection [data-id='row-1']").dispatchEvent("click");
      const disabledClickSelected = await page.evaluate(() => window.virtualListFixture.selectable.getSelected());
      check(disabledClickSelected.join() === "row-3", `${name}: clicking disabled row selected ${JSON.stringify(disabledClickSelected)}`);

      const stateStyles = await page.evaluate(() => {
        const list = document.getElementById("selection");
        const selected = list.querySelector("[data-id='row-3']");
        const disabled = list.querySelector("[data-id='row-1']");
        const disabledText = disabled.querySelector(".mtrl-list__text");
        const colorOf = (role, property = "color") => {
          const probe = document.createElement("div");
          probe.style.setProperty(property, `var(--mtrl-sys-color-${role})`);
          document.body.append(probe);
          const value = getComputedStyle(probe)[property === "background-color" ? "backgroundColor" : "color"];
          probe.remove();
          return value;
        };
        const selectedStyle = getComputedStyle(selected);
        const nav = document.getElementById("navigation");
        const navContent = nav.querySelector(".mtrl-virtual-list-engine-content");
        navContent.focus();
        return {
          selected: {
            background: selectedStyle.backgroundColor,
            headlineColor: getComputedStyle(selected.querySelector(".mtrl-list__headline")).color,
            radii: [selectedStyle.borderTopLeftRadius, selectedStyle.borderTopRightRadius, selectedStyle.borderBottomLeftRadius, selectedStyle.borderBottomRightRadius],
          },
          disabled: {
            ariaDisabled: disabled.getAttribute("aria-disabled"),
            classDisabled: disabled.classList.contains("mtrl-list__item--disabled"),
            textOpacity: getComputedStyle(disabledText).opacity,
            textColor: getComputedStyle(disabledText).color,
          },
          tokens: {
            secondaryContainer: colorOf("secondary-container", "background-color"),
            onSecondaryContainer: colorOf("on-secondary-container"),
            onSurface: colorOf("on-surface"),
            large: getComputedStyle(document.documentElement).getPropertyValue("--mtrl-sys-shape-corner-large").trim(),
          },
        };
      });
      check(stateStyles.selected.background === stateStyles.tokens.secondaryContainer
        && stateStyles.selected.headlineColor === stateStyles.tokens.onSecondaryContainer,
      `${name}: selected row state reads ${JSON.stringify(stateStyles)}`);
      check(stateStyles.selected.radii.every((radius) => radius === stateStyles.tokens.large),
        `${name}: selected row shape reads ${JSON.stringify(stateStyles.selected.radii)}`);
      check(stateStyles.disabled.ariaDisabled === "true" && stateStyles.disabled.classDisabled
        && stateStyles.disabled.textOpacity === "0.38" && stateStyles.disabled.textColor === stateStyles.tokens.onSurface,
      `${name}: disabled row state reads ${JSON.stringify(stateStyles.disabled)}`);

      // Focus ring on the active option.
      await page.locator("#navigation .mtrl-virtual-list-engine-content").focus();
      await page.keyboard.press("Home");
      await page.keyboard.press("ArrowDown");
      const focusState = await page.evaluate(() => {
        const nav = document.getElementById("navigation");
        const focused = nav.querySelector(".mtrl-virtual-list-engine-item--focused");
        const style = getComputedStyle(focused);
        const probe = document.createElement("div");
        probe.style.color = "var(--mtrl-sys-color-secondary)";
        document.body.append(probe);
        const secondary = getComputedStyle(probe).color;
        probe.remove();
        return { id: focused?.getAttribute("data-id"), width: style.outlineWidth, style: style.outlineStyle, offset: style.outlineOffset, color: style.outlineColor, secondary };
      });
      check(focusState.id === "row-2" && focusState.width === "3px" && focusState.style === "solid"
        && focusState.offset === "-3px" && focusState.color === focusState.secondary,
      `${name}: active option focus ring reads ${JSON.stringify(focusState)}`);

      // Hover and pressed state layers.
      const hoverRow = page.locator("#selection [data-id='row-2']");
      await hoverRow.scrollIntoViewIfNeeded();
      await page.evaluate(() => new Promise((resolve) => {
        let last = window.scrollY;
        let stable = 0;
        let frames = 0;
        const step = () => {
          frames++;
          const y = window.scrollY;
          if (y === last) stable++;
          else { last = y; stable = 0; }
          if (stable >= 5 || frames >= 60) resolve();
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }));
      await page.mouse.move(0, 0);
      await hoverRow.hover();
      const hover = await page.evaluate(() => {
        const row = document.querySelector("#selection [data-id='row-2']");
        return { hover: row.matches(":hover"), opacity: getComputedStyle(row, "::before").opacity };
      });
      const hoverToken = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--mtrl-sys-state-hover-state-layer-opacity").trim());
      check(hover.hover && hover.opacity === hoverToken, `${name}: hover state layer reads ${JSON.stringify({ hover, hoverToken })}`);
      const box = await hoverRow.boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      const pressed = await page.evaluate(() => {
        const row = document.querySelector("#selection [data-id='row-2']");
        return { active: row.matches(":active"), opacity: getComputedStyle(row, "::before").opacity };
      });
      await page.mouse.up();
      const pressedToken = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--mtrl-sys-state-pressed-state-layer-opacity").trim());
      check(pressed.active && pressed.opacity === pressedToken, `${name}: pressed state layer reads ${JSON.stringify({ pressed, pressedToken })}`);
      await page.mouse.move(0, 0);

      // ── Scroll and recycling correctness ─────────────────────────────
      const scrollRecycle = await page.evaluate(async () => {
        const wrapper = window.virtualListFixture;
        const selection = document.getElementById("selection");
        const viewport = selection.querySelector(".mtrl-virtual-list-engine-viewport");
        const waitFor = async (selector) => {
          for (let attempt = 0; attempt < 120; attempt++) {
            if (selection.querySelector(selector)) return true;
            await new Promise(requestAnimationFrame);
          }
          return false;
        };
        wrapper.selectable.select("row-2");
        wrapper.selectable.scrollToIndex(500, "start");
        const at500 = await waitFor("[data-id='row-500']");
        const row500 = selection.querySelector("[data-id='row-500']");
        const mountedAfter = [...selection.querySelectorAll(".mtrl-virtual-list-engine-item")];
        const staleDisabled = mountedAfter.filter((row) => row.getAttribute("aria-disabled") === "true"
          && row.getAttribute("data-id") !== "row-1" && row.getAttribute("data-id") !== "row-50");
        const staleSelected = mountedAfter.filter((row) => row.classList.contains("mtrl-list__item--selected")
          && row.getAttribute("data-id") !== "row-2");
        const state500 = {
          mounted: at500,
          headline: row500?.querySelector(".mtrl-list__headline")?.textContent,
          posinset: row500?.getAttribute("aria-posinset"),
          setsize: row500?.getAttribute("aria-setsize"),
          id: row500?.id,
          disabledAttr: row500?.getAttribute("aria-disabled"),
          disabledClass: row500?.classList.contains("mtrl-list__item--disabled"),
          segment: row500?.dataset.segment,
          count: mountedAfter.length,
          unique: new Set(mountedAfter.map((row) => row.id)).size === mountedAfter.length,
          staleDisabled: staleDisabled.length,
          staleSelected: staleSelected.length,
          selectedState: wrapper.selectable.getSelected(),
          scrollTop: viewport.scrollTop,
          barValueNow: Number(selection.querySelector(".mtrl-virtual-list-engine-scrollbar")?.getAttribute("aria-valuenow") ?? 0),
          barHeight: selection.querySelector(".mtrl-virtual-list-engine-scrollbar")?.getBoundingClientRect().height ?? 0,
        };
        wrapper.selectable.scrollToIndex(999, "start");
        const at999 = await waitFor("[data-id='row-999']");
        const row999 = selection.querySelector("[data-id='row-999']");
        const last = {
          mounted: at999,
          segment: row999?.dataset.segment,
          bottomRadius: row999 ? getComputedStyle(row999).borderBottomLeftRadius : null,
          selected: row999?.getAttribute("aria-selected"),
        };
        wrapper.selectable.scrollToIndex(0, "start");
        const back0 = await waitFor("[data-id='row-0']");
        const back = {
          mounted: back0,
          row2Selected: selection.querySelector("[data-id='row-2']")?.getAttribute("aria-selected"),
          row2Class: selection.querySelector("[data-id='row-2']")?.classList.contains("mtrl-list__item--selected"),
          row1Disabled: selection.querySelector("[data-id='row-1']")?.getAttribute("aria-disabled"),
          count: selection.querySelectorAll(".mtrl-virtual-list-engine-item").length,
          focus: document.activeElement === selection.querySelector(".mtrl-virtual-list-engine-content"),
          selectedState: wrapper.selectable.getSelected(),
        };
        wrapper.selectable.clearSelection();
        return { state500, last, back };
      });
      check(scrollRecycle.state500.mounted && scrollRecycle.state500.headline === "Contact 500"
        && scrollRecycle.state500.posinset === "501" && scrollRecycle.state500.setsize === "1000"
        && scrollRecycle.state500.disabledAttr === null && !scrollRecycle.state500.disabledClass
        && scrollRecycle.state500.segment === "middle" && scrollRecycle.state500.count > 0 && scrollRecycle.state500.count < 50
        && scrollRecycle.state500.unique && scrollRecycle.state500.staleDisabled === 0
        && scrollRecycle.state500.staleSelected === 0 && scrollRecycle.state500.selectedState.join() === "row-2"
        && scrollRecycle.state500.scrollTop > 0 && scrollRecycle.state500.barValueNow > 0 && scrollRecycle.state500.barHeight > 0,
      `${name}: scroll/recycle state at 500 reads ${JSON.stringify(scrollRecycle.state500)}`);
      check(scrollRecycle.last.mounted && scrollRecycle.last.segment === "last" && scrollRecycle.last.bottomRadius === geometry.tokens.large
        && scrollRecycle.last.selected !== "true",
      `${name}: last recycled row state reads ${JSON.stringify(scrollRecycle.last)}`);
      check(scrollRecycle.back.mounted && scrollRecycle.back.row2Selected === "true" && scrollRecycle.back.row2Class
        && scrollRecycle.back.row1Disabled === "true" && scrollRecycle.back.count < 50 && scrollRecycle.back.focus
        && scrollRecycle.back.selectedState.join() === "row-2",
      `${name}: selection restoration after recycling reads ${JSON.stringify(scrollRecycle.back)}`);

      // Active option recovery while focus stays on the listbox content.
      await page.locator("#navigation .mtrl-virtual-list-engine-content").focus();
      await page.keyboard.press("Home");
      await page.keyboard.press("ArrowDown");
      const activeBefore = await page.evaluate(() => document.querySelector("#navigation .mtrl-virtual-list-engine-content").getAttribute("aria-activedescendant"));
      await page.evaluate(() => window.virtualListFixture.navigation.scrollToIndex(990, "start"));
      await page.waitForFunction(() => document.querySelector("#navigation [data-id='row-990']"));
      const offscreen = await page.evaluate(() => {
        const list = document.getElementById("navigation");
        const content = list.querySelector(".mtrl-virtual-list-engine-content");
        const id = content.getAttribute("aria-activedescendant");
        return {
          id, valid: id === null || Boolean(id && list.contains(list.ownerDocument.getElementById(id))),
          focus: document.activeElement === content,
          rows: list.querySelectorAll(".mtrl-virtual-list-engine-item").length,
        };
      });
      check(offscreen.valid && offscreen.focus && offscreen.rows > 0 && offscreen.rows < 50,
        `${name}: active option while scrolled away reads ${JSON.stringify(offscreen)}`);
      await page.evaluate(() => window.virtualListFixture.navigation.scrollToIndex(0, "start"));
      await page.waitForFunction(() => document.querySelector("#navigation [data-id='row-0']"));
      const restored = await page.evaluate(() => {
        const content = document.querySelector("#navigation .mtrl-virtual-list-engine-content");
        return { id: content.getAttribute("aria-activedescendant"), focus: document.activeElement === content };
      });
      check(restored.id === activeBefore && restored.focus,
        `${name}: active option restored to ${JSON.stringify(restored)} from ${activeBefore}`);

      // Grouped listbox: option counts exclude headers, headers are presentation, corners hold.
      await page.evaluate(() => window.virtualListFixture.groupListbox.scrollToIndex(520, "start"));
      await page.waitForFunction(() => document.querySelector("#group-listbox [data-id='row-520'] .mtrl-list__headline")?.textContent === "Contact 520");
      const groupedListbox = await page.evaluate(() => {
        const list = document.getElementById("group-listbox");
        const row = list.querySelector("[data-id='row-520']");
        const style = getComputedStyle(row);
        return {
          segment: row.getAttribute("data-segment"),
          posinset: row.getAttribute("aria-posinset"),
          setsize: row.getAttribute("aria-setsize"),
          headline: row.querySelector(".mtrl-list__headline")?.textContent,
          topLeft: style.borderTopLeftRadius,
          bottomLeft: style.borderBottomLeftRadius,
          stickyHidden: list.querySelector(".mtrl-virtual-list-engine-sticky-header")?.getAttribute("aria-hidden"),
          stickyCount: [...list.querySelectorAll(".mtrl-virtual-list-engine-sticky-header, .mtrl-virtual-list-engine-group-header")]
            .filter((node) => node.textContent === "Volunteers").length,
        };
      });
      check(groupedListbox.segment === "middle" && groupedListbox.posinset === "521"
        && groupedListbox.setsize === "1000" && groupedListbox.headline === "Contact 520"
        && groupedListbox.topLeft === geometry.tokens.extraSmall && groupedListbox.bottomLeft === geometry.tokens.extraSmall
        && groupedListbox.stickyHidden === "true" && groupedListbox.stickyCount <= 2,
      `${name}: grouped listbox state reads ${JSON.stringify(groupedListbox)}`);

      // Logical segmented corners stay middle when the first row is far outside the window.
      await page.evaluate(() => window.virtualListFixture.selectable.scrollToIndex(20, "start"));
      await page.waitForFunction(() => document.querySelector("#selection [data-id='row-20']"));
      const scrolledCorners = await page.evaluate(() => {
        const row = document.querySelector("#selection [data-id='row-20']");
        const row2 = document.querySelector("#selection [data-id='row-21']");
        const style = getComputedStyle(row);
        const style2 = getComputedStyle(row2);
        return {
          first: row.dataset.segment,
          row2: row2?.dataset.segment,
          topLeft: style.borderTopLeftRadius,
          bottomLeft: style.borderBottomLeftRadius,
          secondTopLeft: style2.borderTopLeftRadius,
          row0Mounted: Boolean(document.querySelector("#selection [data-id='row-0']")),
        };
      });
      check(scrolledCorners.first === "middle" && scrolledCorners.row2 === "middle"
        && scrolledCorners.topLeft === geometry.tokens.extraSmall && scrolledCorners.bottomLeft === geometry.tokens.extraSmall
        && scrolledCorners.secondTopLeft === geometry.tokens.extraSmall && !scrolledCorners.row0Mounted,
      `${name}: segmented corner state after scroll reads ${JSON.stringify(scrolledCorners)}`);
      await page.evaluate(() => window.virtualListFixture.selectable.scrollToIndex(0, "start"));
      await page.waitForFunction(() => document.querySelector("#selection [data-id='row-0']"));

      // ── Scrollbar and RTL geometry ───────────────────────────────────
      const rtlState = await page.evaluate(() => {
        const selection = document.getElementById("selection");
        const rtl = document.getElementById("rtl");
        const rect = (el) => {
          const box = el.getBoundingClientRect();
          return { left: box.left, right: box.right, top: box.top, width: box.width, height: box.height };
        };
        const selectionBar = selection.querySelector(".mtrl-virtual-list-engine-scrollbar");
        const rtlBar = rtl.querySelector(".mtrl-virtual-list-engine-scrollbar");
        const rtlRow = rtl.querySelector(".mtrl-virtual-list-engine-item");
        const thumb = selection.querySelector(".mtrl-virtual-list-engine-scrollbar__thumb");
        const barStyle = getComputedStyle(selectionBar);
        const thumbStyle = getComputedStyle(thumb);
        return {
          rtlDir: getComputedStyle(rtl).direction,
          rtlContentDir: getComputedStyle(rtl.querySelector(".mtrl-virtual-list-engine-content")).direction,
          rtlRowDir: getComputedStyle(rtlRow).direction,
          rtlBar: rect(rtlBar),
          rtlRect: rect(rtl),
          selectionBar: rect(selectionBar),
          selectionRect: rect(selection),
          barStyle: { width: barStyle.width, height: barStyle.height, opacity: barStyle.opacity },
          thumbStyle: { radius: thumbStyle.borderTopLeftRadius, background: thumbStyle.backgroundColor, width: thumbStyle.width },
          thumbAtHoverWidth: null,
          leading: rect(rtlRow.querySelector(".mtrl-list__leading")),
          text: rect(rtlRow.querySelector(".mtrl-list__text")),
          trailing: rect(rtlRow.querySelector(".mtrl-list__trailing")),
        };
      });
      check(rtlState.rtlDir === "rtl" && rtlState.rtlContentDir === "rtl" && rtlState.rtlRowDir === "rtl",
        `${name}: RTL direction reads ${JSON.stringify({ root: rtlState.rtlDir, content: rtlState.rtlContentDir, row: rtlState.rtlRowDir })}`);
      check(rtlState.leading.left > rtlState.text.left && rtlState.trailing.left < rtlState.text.left,
        `${name}: RTL inline slots read ${JSON.stringify({ leading: rtlState.leading, text: rtlState.text, trailing: rtlState.trailing })}`);
      check(Math.abs(rtlState.selectionBar.right - rtlState.selectionRect.right) <= 3
        && Math.abs(rtlState.rtlBar.left - rtlState.rtlRect.left) <= 3
        && rtlState.selectionBar.width === 8 && rtlState.rtlBar.width === 8,
      `${name}: scrollbar RTL side reads ${JSON.stringify({ selectionBar: rtlState.selectionBar, selectionRect: rtlState.selectionRect, rtlBar: rtlState.rtlBar, rtlRect: rtlState.rtlRect })}`);
      check(rtlState.barStyle.width === "8px" && parseFloat(rtlState.barStyle.height) > 0
        && parseFloat(rtlState.barStyle.opacity) > 0.9 && rtlState.thumbStyle.radius === geometry.tokens.full
        && rtlState.thumbStyle.background === geometry.tokens.outlineVariant,
      `${name}: scrollbar geometry and tokens read ${JSON.stringify({ barStyle: rtlState.barStyle, thumbStyle: rtlState.thumbStyle })}`);

      // ── Reduced motion ───────────────────────────────────────────────
      const motionDefault = await page.evaluate(() => {
        const bar = document.querySelector("#selection .mtrl-virtual-list-engine-scrollbar");
        const style = getComputedStyle(bar);
        return { property: style.transitionProperty, duration: style.transitionDuration, timing: style.transitionTimingFunction };
      });
      check(motionDefault.property.includes("opacity") && parseFloat(motionDefault.duration) > 0
        && motionDefault.timing !== "ease-out" && motionDefault.timing !== "ease",
      `${name}: default scrollbar motion reads ${JSON.stringify(motionDefault)}`);
      await page.emulateMedia({ reducedMotion: "reduce" });
      const motionReduced = await page.evaluate(() => {
        const bar = document.querySelector("#selection .mtrl-virtual-list-engine-scrollbar");
        const style = getComputedStyle(bar);
        return { property: style.transitionProperty, duration: style.transitionDuration, timing: style.transitionTimingFunction };
      });
      check(parseFloat(motionReduced.duration) <= 0.001,
        `${name}: reduced-motion scrollbar transition reads ${JSON.stringify(motionReduced)}`);
      await page.emulateMedia({ reducedMotion: "no-preference" });

      // ── Forced colours ───────────────────────────────────────────────
      await page.locator("#navigation .mtrl-virtual-list-engine-content").focus();
      await page.keyboard.press("Home");
      await page.keyboard.press("ArrowDown");
      await page.emulateMedia({ forcedColors: "active" });
      const forced = await page.evaluate(() => {
        const probeOutline = document.createElement("div");
        probeOutline.style.outline = "2px solid Highlight";
        const probeThumb = document.createElement("div");
        probeThumb.style.backgroundColor = "ButtonText";
        const probeCanvas = document.createElement("div");
        probeCanvas.style.backgroundColor = "Canvas";
        document.body.append(probeOutline, probeThumb, probeCanvas);
        const expected = {
          highlight: getComputedStyle(probeOutline).outlineColor,
          buttonText: getComputedStyle(probeThumb).backgroundColor,
          canvas: getComputedStyle(probeCanvas).backgroundColor,
        };
        probeOutline.remove();
        probeThumb.remove();
        probeCanvas.remove();
        const nav = document.getElementById("navigation");
        const focused = nav.querySelector(".mtrl-virtual-list-engine-item--focused");
        const style = getComputedStyle(focused);
        const thumb = getComputedStyle(document.querySelector("#selection .mtrl-virtual-list-engine-scrollbar__thumb"));
        const bar = getComputedStyle(document.querySelector("#selection .mtrl-virtual-list-engine-scrollbar"));
        return {
          id: focused?.getAttribute("data-id"),
          outlineWidth: style.outlineWidth, outlineStyle: style.outlineStyle,
          outlineColor: style.outlineColor, outlineOffset: style.outlineOffset,
          thumbBackground: thumb.backgroundColor,
          barBackground: bar.backgroundColor,
          expected,
        };
      });
      check(forced.id === "row-2" && forced.outlineWidth === "3px" && forced.outlineStyle === "solid"
        && forced.outlineOffset === "-3px" && forced.outlineColor === forced.expected.highlight
        && forced.thumbBackground === forced.expected.buttonText,
      `${name}: forced colours read ${JSON.stringify(forced)}`);
      await page.emulateMedia({ forcedColors: "none" });

      // ── M2a: AutoSize, Data, Page, Snapshots and lifecycle cases ─────
      await checkVirtualListM2a(page, browser, name, url, axeSource, check);
      await checkVirtualListM2b(browser, name, url, axeSource, check);

      // ── Accessibility scan in both engines ───────────────────────────
      await page.addScriptTag({ content: axeSource });
      const axeViolations = await page.evaluate(async () => {
        const results = await window.axe.run(document, { resultTypes: ["violations"] });
        return results.violations.map((violation) => ({
          id: violation.id, impact: violation.impact,
          targets: violation.nodes.map((node) => node.target),
        }));
      });
      check(axeViolations.length === 0, `${name}: axe violations ${JSON.stringify(axeViolations)}`);

      await page.screenshot({ path: join(screenshots, `${name}.png`) });
      check(errors.length === 0, `${name}: page errors ${JSON.stringify(errors)}`);
      check(consoleErrors.length === 0, `${name}: console errors/warnings ${JSON.stringify(consoleErrors)}`);

      // The README demo page loads in both engines with a clean console.
      const demo = await browser.newPage({ viewport: { width: 760, height: 420 } });
      const demoErrors = [];
      const demoConsole = [];
      demo.on("pageerror", (error) => demoErrors.push(error.message));
      demo.on("console", (message) => {
        if (message.type() === "error" || message.type() === "warning") demoConsole.push(`${message.type()}: ${message.text()}`);
      });
      try {
        await demo.goto(new URL("virtual-list-demo.html", url).href);
        await demo.waitForFunction(() => window.virtualListDemoReady === true);
        await demo.locator(".mtrl-virtual-list-engine [data-id='kai']").waitFor();
        const demoState = await demo.evaluate(() => {
          const row = document.querySelector(".mtrl-virtual-list-engine [data-id='kai']");
          return {
            heading: document.querySelector("h2")?.textContent,
            rows: document.querySelectorAll(".mtrl-virtual-list-engine .mtrl-list__item").length,
            selected: row?.getAttribute("aria-selected"),
            selectedClass: row?.classList.contains("mtrl-list__item--selected"),
            options: window.virtualListDemo.getSelected(),
          };
        });
        check(demoState.heading === "Workshop contacts" && demoState.rows === 3 && demoState.selected === "true"
          && demoState.selectedClass === true && demoState.options.join() === "kai",
        `${name}: demo state reads ${JSON.stringify(demoState)}`);
        check(demoErrors.length === 0 && demoConsole.length === 0,
          `${name}: demo errors ${JSON.stringify({ demoErrors, demoConsole })}`);
      } finally {
        await demo.close();
      }

      // Striped rows with only material/styles/list and the add-on stylesheet.
      const striped = await browser.newPage({ viewport: { width: 760, height: 420 } });
      const stripedErrors = [];
      striped.on("pageerror", (error) => stripedErrors.push(error.message));
      try {
        await striped.goto(new URL("virtual-list-striped.html", url).href);
        await striped.waitForFunction(() => window.virtualListStripedReady === true);
        await striped.locator("#striped .mtrl-virtual-list-engine-item").first().waitFor();
        const stripedState = await striped.evaluate(() => {
          const rows = [...document.querySelectorAll("#striped .mtrl-virtual-list-engine-item")];
          const probe = document.createElement("div");
          document.body.append(probe);
          probe.style.backgroundColor = "var(--mtrl-sys-color-surface)";
          const surface = getComputedStyle(probe).backgroundColor;
          probe.style.backgroundColor = "var(--mtrl-sys-color-surface-container-low)";
          const stripedToken = getComputedStyle(probe).backgroundColor;
          probe.remove();
          return {
            rows: rows.map((row) => ({
              id: row.getAttribute("data-id"),
              odd: row.classList.contains("mtrl-virtual-list-engine-item--odd"),
              background: getComputedStyle(row).backgroundColor,
            })),
            surface,
            stripedToken,
          };
        });
        const even = stripedState.rows.find((row) => !row.odd);
        const odd = stripedState.rows.find((row) => row.odd);
        check(Boolean(even && odd), `${name}: striped rows need both parities ${JSON.stringify(stripedState)}`);
        check(even && odd && even.background !== odd.background,
          `${name}: striped odd and even rows share background ${JSON.stringify(stripedState)}`);
        check(even && odd && even.background === stripedState.surface && odd.background === stripedState.stripedToken,
          `${name}: striped rows do not match surface and surface-container-low ${JSON.stringify(stripedState)}`);
        check(stripedErrors.length === 0, `${name}: striped fixture errors ${JSON.stringify(stripedErrors)}`);
      } finally {
        await striped.close();
      }
      console.log(`${name}: geometry, states, keyboard, recycling, RTL, motion, forced colours, axe and demo console passed (${mounted}/1000 rows mounted).`);
    } catch (error) {
      failures.push(`${name}: ${error.message}`);
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}

if (failures.length > 0) {
  console.error(`\n${failures.length} virtual list browser ${failures.length === 1 ? "failure" : "failures"}:`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log(`Screenshots: ${screenshots}`);
  console.log("All virtual list browser checks passed in Chromium and WebKit.");
}
