// The stepper's browser behaviour that jsdom cannot prove: where focus lands
// after a panel action, with real visibility, inertness and native focus.
//
//   bun run build --production && node scripts/check-stepper.mjs
import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { createServer } from "vite";
import { MATERIAL_DEPS } from "./vite-deps.mjs";

const server = await createServer({
  configFile: false,
  optimizeDeps: { include: MATERIAL_DEPS, entries: ["test/browser/stepper.html"] },
  server: { host: "127.0.0.1", port: 0, hmr: false },
});
let browser;
try {
  await server.listen();
  const { port } = server.httpServer.address();
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  // A resize loop surfaces as a console error rather than a page error
  page.on("console", (message) => {
    if (message.type() === "error" && /ResizeObserver loop/i.test(message.text())) errors.push(message.text());
  });
  const reset = async () => {
    await page.goto(`http://127.0.0.1:${port}/test/browser/stepper.html`);
    // A dependency discovered mid-run reloads the page: settle the network
    // before waiting for the fixture, with room for a slow cold start
    await page.waitForLoadState("networkidle");
    await page.waitForFunction(() => !!window.stepper, {}, { timeout: 60000 });
  };

  // A destination whose first candidate cannot take focus
  const focusAfterAction = (config, content) => page.evaluate(async ({ config, content }) => {
    document.body.innerHTML = "";
    const stepper = window.stepper.createStepper({
      ...config,
      steps: [
        { value: "account", label: "Account details", content: `<button data-stepper-next>Next</button>` },
        { value: "address", label: "Shipping address", content },
      ],
    });
    document.body.append(stepper.element);
    stepper.element.querySelector("[data-stepper-next]").click();
    await new Promise((resolve) => setTimeout(resolve, 30));
    const active = document.activeElement;
    const panel = active === stepper.element.querySelectorAll(".mtrl-stepper__panel")[1];
    return {
      value: stepper.getValue(),
      // The panel's own id is an implementation detail; the case is "the panel"
      id: panel ? null : active?.id ?? null,
      panel,
    };
  }, { config, content });

  await reset();
  const hiddenInput = await focusAfterAction({}, `<input type="hidden" id="hint"><input id="city">`);
  assert.deepEqual(hiddenInput, { value: "address", id: "city", panel: false });

  const hiddenAttr = await focusAfterAction({}, `<input hidden id="hint"><input id="city">`);
  assert.deepEqual(hiddenAttr, { value: "address", id: "city", panel: false });

  const styled = await focusAfterAction({}, `<input style="display:none" id="hint"><input id="city">`);
  assert.deepEqual(styled, { value: "address", id: "city", panel: false });

  const inert = await focusAfterAction({}, `<div inert><input id="hint"></div><input id="city">`);
  assert.deepEqual(inert, { value: "address", id: "city", panel: false });

  const disabled = await focusAfterAction({}, `<button disabled id="hint">Skip</button><input id="city">`);
  assert.deepEqual(disabled, { value: "address", id: "city", panel: false });

  const fieldset = await focusAfterAction({}, `<fieldset disabled><input id="hint"></fieldset><input id="city">`);
  assert.deepEqual(fieldset, { value: "address", id: "city", panel: false });

  const noTarget = await focusAfterAction({}, `<p>Nothing to focus</p>`);
  assert.deepEqual(noTarget, { value: "address", id: null, panel: true });

  const headingMode = await focusAfterAction({ focusOnAction: "heading" }, `<h2 hidden id="hint">Hidden</h2><h2 id="title">Visible</h2>`);
  assert.deepEqual(headingMode, { value: "address", id: "title", panel: false });

  const headingFallback = await focusAfterAction({ focusOnAction: "heading" }, `<p>No heading</p><input id="city">`);
  assert.deepEqual(headingFallback, { value: "address", id: null, panel: true });

  // Header navigation keeps focus on the header it was on
  await reset();
  const headerFocus = await page.evaluate(async () => {
    document.body.innerHTML = "";
    const stepper = window.stepper.createStepper({
      steps: [{ value: "a", label: "A", content: "one" }, { value: "b", label: "B", content: `<input id="field">` }],
    });
    document.body.append(stepper.element);
    const header = stepper.element.querySelectorAll(".mtrl-stepper__header")[1];
    header.focus();
    header.click();
    await new Promise((resolve) => setTimeout(resolve, 30));
    return { value: stepper.getValue(), onHeader: document.activeElement === stepper.element.querySelectorAll(".mtrl-stepper__header")[1] };
  });
  assert.deepEqual(headerFocus, { value: "b", onHeader: true });

  // The element reports a failed validation as validationerror, never as error
  await reset();
  const events = await page.evaluate(async () => {
    document.body.innerHTML = `<div id="wrap"><m-stepper linear>
      <m-step value="a" label="A"><form><input required></form></m-step>
      <m-step value="b" label="B"></m-step></m-stepper></div>`;
    window.stepper.defineStepper();
    const host = document.querySelector("m-stepper");
    let hostSaw = 0;
    let ancestorSaw = 0;
    let nativeError = 0;
    host.addEventListener("validationerror", () => { hostSaw += 1; });
    document.getElementById("wrap").addEventListener("validationerror", () => { ancestorSaw += 1; });
    window.addEventListener("error", () => { nativeError += 1; }, true);
    await host.next();
    return { hostSaw, ancestorSaw, nativeError };
  });
  assert.deepEqual(events, { hostSaw: 1, ancestorSaw: 1, nativeError: 0 });

  // Slotted content: a form blocks the move, reset clears it, and the action
  // lands on a slotted control
  const slotted = await page.evaluate(async () => {
    document.body.innerHTML = `<m-stepper linear>
      <m-step value="account" label="Account"><form><input id="name" required></form><button type="button" data-stepper-next>Next</button></m-step>
      <m-step value="address" label="Address"><input id="city"></m-step></m-stepper>`;
    window.stepper.defineStepper();
    const host = document.querySelector("m-stepper");
    const input = host.querySelector("#name");
    const blocked = await host.next();
    input.value = "Ada";
    host.querySelector("[data-stepper-next]").click();
    await new Promise((resolve) => setTimeout(resolve, 50));
    const moved = host.value;
    const focused = document.activeElement === host.querySelector("#city");
    host.reset();
    return { blocked, moved, focused, value: host.value, field: input.value };
  });
  assert.deepEqual(slotted, { blocked: false, moved: "address", focused: true, value: "account", field: "" });

  // Progress display: the progress bar is visible and the header list is hidden
  await reset();
  const compact = await page.evaluate(async () => {
    const progressStepper = window.stepper.createStepper({
      display: "progress",
      steps: [
        { value: "a", label: "First", content: "one" },
        { value: "b", label: "Second", content: `<input id="second">` },
      ],
    });
    document.body.append(progressStepper.element);
    const progress = progressStepper.element.querySelector('[role="progressbar"]');
    const fill = progress.querySelector(".mtrl-stepper__progress-bar > span");
    const progressValues = {
      now: progress.getAttribute("aria-valuenow"),
      max: progress.getAttribute("aria-valuemax"),
      label: progress.querySelector(".mtrl-stepper__progress-label").textContent,
      fill: fill.getBoundingClientRect().width,
      listHidden: getComputedStyle(progressStepper.element.querySelector(".mtrl-stepper__header")).display === "none",
      visible: progress.getBoundingClientRect().height > 0,
    };
    progressStepper.element.remove();
    return { progressValues };
  });
  assert.equal(compact.progressValues.now, "1");
  assert.equal(compact.progressValues.max, "2");
  assert.equal(compact.progressValues.label, "Step 1 of 2: First");
  assert.ok(compact.progressValues.fill > 0 && compact.progressValues.visible, JSON.stringify(compact.progressValues));
  assert.equal(compact.progressValues.listHidden, true);

  // A bottom label under a vertical stepper: the label reads as the end
  // layout, so the circle, connector and label keep one axis
  await reset();
  const verticalBottom = await page.evaluate(async () => {
    document.body.replaceChildren();
    const stepper = window.stepper.createStepper({
      orientation: "vertical",
      labelPlacement: "bottom",
      steps: [
        { value: "store", label: "Store", content: "Choose a shop." },
        { value: "time", label: "Pickup time", content: "Choose a time." },
        { value: "review", label: "Review", content: "Review the order." },
      ],
    });
    stepper.element.style.width = "480px";
    document.body.append(stepper.element);
    await new Promise((resolve) => setTimeout(resolve, 60));
    const root = stepper.element;
    const items = [...root.querySelectorAll(".mtrl-stepper__item")];
    const rows = items.map((item) => {
      const indicator = item.querySelector(".mtrl-stepper__indicator");
      const label = item.querySelector(".mtrl-stepper__label");
      const connector = item.querySelector(".mtrl-stepper__connector");
      const box = (node) => (node ? node.getBoundingClientRect() : null);
      const circle = box(indicator);
      const words = box(label);
      const line = box(connector);
      return {
        centered: circle ? Math.round(circle.left + circle.width / 2) : null,
        line: line ? Math.round(line.left + line.width / 2) : null,
        labelBeside: Boolean(circle && words && words.left >= circle.right - 1),
      };
    });
    return {
      bottomClass: root.classList.contains("mtrl-stepper--label-bottom"),
      endClass: root.classList.contains("mtrl-stepper--label-end"),
      rows,
    };
  });
  assert.equal(verticalBottom.bottomClass, false, "a vertical stepper drops the bottom label class");
  assert.equal(verticalBottom.endClass, true, "a vertical stepper takes the end label class");
  for (const [index, row] of verticalBottom.rows.entries()) {
    // The last item draws no connector, so there is no rail to line up there
    if (row.line > 0) assert.ok(Math.abs(row.line - row.centered) <= 1, `vertical bottom: circle and connector share a centre on step ${index + 1}: ${JSON.stringify(row)}`);
    assert.equal(row.labelBeside, true, `vertical bottom: the label sits beside the circle on step ${index + 1}`);
  }

  // Vertical progress display: the active panel and its action stay visible, and
  // the hidden list is not a tab stop
  await reset();
  const vertical = await page.evaluate(async () => {
    document.body.innerHTML = "";
    const stepper = window.stepper.createStepper({
      orientation: "vertical",
      display: "progress",
      steps: [
        { value: "a", label: "First", content: `<button type="button" data-stepper-next>Next</button>` },
        { value: "b", label: "Second", content: `<input id="second">` },
      ],
    });
    document.body.append(stepper.element);
    const list = stepper.element.querySelector(".mtrl-stepper__list");
    const panel = stepper.element.querySelectorAll(".mtrl-stepper__panel")[0];
    const button = stepper.element.querySelector("[data-stepper-next]");
    const row = {
      display: "progress",
      listHidden: list.getAttribute("role") === "presentation" && stepper.element.querySelectorAll(".mtrl-stepper__header")[0].hidden,
      panelVisible: panel.getBoundingClientRect().height > 0,
      buttonVisible: button.getBoundingClientRect().height > 0,
      headerTabStop: stepper.element.querySelectorAll(".mtrl-stepper__header")[0].closest("[hidden]") === null,
    };
    stepper.element.remove();
    return [row];
  });
  for (const row of vertical) {
    assert.equal(row.listHidden, true, `vertical ${row.display} list hidden`);
    assert.equal(row.panelVisible, true, `vertical ${row.display} panel visible`);
    assert.equal(row.buttonVisible, true, `vertical ${row.display} button visible`);
    assert.equal(row.headerTabStop, false, `vertical ${row.display} header not a tab stop`);
  }

  // The compact status is exposed and kept current; a display change does not
  // touch the step state
  await reset();
  const announce = await page.evaluate(async () => {
    const stepper = window.stepper.createStepper({
      display: "progress",
      steps: [
        { value: "a", label: "First", content: "one" },
        { value: "b", label: "Second", content: "two" },
      ],
    });
    document.body.append(stepper.element);
    const progress = stepper.element.querySelector('[role="progressbar"]');
    const live = stepper.element.querySelector(".mtrl-stepper__live");
    const creation = { valueText: progress.getAttribute("aria-valuetext"), live: live.textContent };
    await stepper.next();
    const moved = { valueText: progress.getAttribute("aria-valuetext"), live: live.textContent };
    stepper.reset();
    const reset = { live: live.textContent };
    stepper.setSteps([
      { value: "x", label: "X", disabled: true },
      { value: "y", label: "Y", disabled: true },
    ]);
    const empty = { valueText: progress.getAttribute("aria-valuetext"), now: progress.getAttribute("aria-valuenow") };
    stepper.element.remove();

    document.body.innerHTML = `<m-stepper linear display="labels">
      <m-step value="a" label="A" no-edit><button type="button" data-stepper-next>Next</button></m-step>
      <m-step value="b" label="B"></m-step></m-stepper>`;
    window.stepper.defineStepper();
    const host = document.querySelector("m-stepper");
    await host.next();
    const component = host.component;
    host.setAttribute("display", "progress");
    await new Promise((resolve) => setTimeout(resolve, 0));
    const switched = {
      same: host.component === component,
      completed: host.getSteps()[0].completed,
      prev: await host.prev(),
    };
    // Clearing the attribute returns to labels, still without a rebuild
    host.removeAttribute("display");
    await new Promise((resolve) => setTimeout(resolve, 0));
    const cleared = {
      same: host.component === component,
      labels: host.shadowRoot.querySelector(".mtrl-stepper").classList.contains("mtrl-stepper--display-labels"),
      listVisible: host.shadowRoot.querySelector(".mtrl-stepper__list").getBoundingClientRect().height > 0,
      completed: host.getSteps()[0].completed,
    };
    return { creation, moved, reset, empty, switched, cleared };
  });
  assert.deepEqual(announce.creation, { valueText: "Step 1 of 2: First", live: "Step 1 of 2: First" });
  assert.deepEqual(announce.moved, { valueText: "Step 2 of 2: Second", live: "Step 2 of 2: Second" });
  assert.deepEqual(announce.reset, { live: "Step 1 of 2: First" });
  assert.deepEqual(announce.empty, { valueText: "", now: "0" });
  assert.deepEqual(announce.switched, { same: true, completed: true, prev: false });
  assert.deepEqual(announce.cleared, { same: true, labels: true, listVisible: true, completed: true });

  // Three-engine accessibility-tree check: display: contents on horizontal
  // items and flex on vertical items must both expose role="list" with N
  // listitems in Chromium, Firefox and WebKit.
  for (const [engineName, engine] of [["chromium", chromium], ["firefox", firefox], ["webkit", webkit]]) {
    const engineBrowser = engine === chromium ? browser : await engine.launch();
    try {
      const enginePage = await engineBrowser.newPage({ viewport: { width: 900, height: 700 } });
      await enginePage.goto(`http://127.0.0.1:${port}/test/browser/stepper.html`);
      await enginePage.waitForLoadState("networkidle");
      await enginePage.waitForFunction(() => !!window.stepper, {}, { timeout: 60000 });
      for (const orientation of ["horizontal", "vertical"]) {
        const meta = await enginePage.evaluate((orient) => {
          document.body.innerHTML = "";
          const stepper = window.stepper.createStepper({
            orientation: orient,
            steps: [
              { value: "a", label: "Account", content: "Account panel" },
              { value: "b", label: "Shipping", content: "Shipping panel" },
              { value: "c", label: "Review", content: "Review panel" },
            ],
          });
          document.body.append(stepper.element);
          const items = [...stepper.element.querySelectorAll(".mtrl-stepper__item")];
          const indicators = [...stepper.element.querySelectorAll(".mtrl-stepper__indicator")];
          return {
            itemDisplay: getComputedStyle(items[0]).display,
            indicatorLefts: indicators.map((el) => Math.round(el.getBoundingClientRect().left)),
          };
        }, orientation);
        if (orientation === "horizontal") {
          assert.equal(meta.itemDisplay, "contents", `${engineName} horizontal item should use display: contents`);
        } else {
          const spread = Math.max(...meta.indicatorLefts) - Math.min(...meta.indicatorLefts);
          assert.ok(spread <= 1, `${engineName} vertical indicators misaligned: ${meta.indicatorLefts.join(", ")}`);
        }
        const snap = await enginePage.locator(".mtrl-stepper__list").ariaSnapshot();
        assert.match(snap, /^- list\b/m, `${engineName} ${orientation} missing role=list in ariaSnapshot:\n${snap}`);
        const listitems = snap.match(/^\s*- listitem\b/gm) ?? [];
        assert.equal(
          listitems.length,
          3,
          `${engineName} ${orientation} expected 3 listitems in ariaSnapshot, got ${listitems.length}:\n${snap}`,
        );
      }
      await enginePage.close();
    } finally {
      if (engine !== chromium) await engineBrowser.close();
    }
  }

  assert.deepEqual(errors, []);
  console.log("Stepper passes browser focus eligibility, panel and heading fallbacks, header focus, validationerror, slotted content, progress display, vertical bottom label, and three-engine accessibility tree.");
} finally {
  await browser?.close();
  await server.close();
}
