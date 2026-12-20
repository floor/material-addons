// The paginator in a browser: the range and dots looks, themes and
// direction, 48x48 dot targets, the capped 100-page window, roving keyboard
// focus, the core select, M3 motion and reduced motion, forced colours and
// the four adapters.
//
//   bun run build --production && node scripts/check-paginator.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { compile } from "svelte/compiler";
import { createServer } from "vite";

const server = await createServer({
  configFile: false,
  define: {
    __VUE_OPTIONS_API__: true,
    __VUE_PROD_DEVTOOLS__: false,
    __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: false,
  },
  resolve: { conditions: ["svelte", "module", "browser", "development"] },
  cacheDir: "node_modules/.vite-paginator",
  optimizeDeps: { entries: ["test/browser/paginator-adapters.html"], exclude: ["material-addons/svelte", "svelte"] },
  server: { host: "127.0.0.1", port: 0, hmr: false },
  plugins: [{
    name: "compile-svelte-fixture",
    transform(source, filename) {
      if (!filename.endsWith(".svelte")) return;
      return compile(source, { filename, generate: "client" }).js;
    },
  }],
});

let browser;
try {
  await server.listen();
  const { port } = server.httpServer.address();
  browser = await chromium.launch();
  const base = `http://127.0.0.1:${port}`;
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.stack ?? error.message));
  const reset = async () => {
    await page.goto(`${base}/test/browser/paginator.html`);
    await page.waitForFunction(() => !!window.paginator);
  };

  // Range look: the core select label, the range, labelled icon buttons with
  // 48px targets, themes and direction.
  for (const mode of ["light", "dark"]) {
    for (const direction of ["ltr", "rtl"]) {
      await reset();
      const geometry = await page.evaluate(({ mode, direction }) => {
        document.documentElement.dataset.themeMode = mode;
        document.documentElement.dir = direction;
        document.body.replaceChildren();
        const paginator = window.paginator.createPaginator({ total: 100, page: 2, pageSize: 10 });
        document.body.append(paginator.element);
        const root = paginator.element;
        const prev = root.querySelector(".mtrl-paginator__button--prev");
        const next = root.querySelector(".mtrl-paginator__button--next");
        const range = root.querySelector(".mtrl-paginator__range");
        const target = getComputedStyle(prev, "::after");
        return {
          look: root.classList.contains("mtrl-paginator--range"),
          range: range.textContent,
          label: root.textContent.includes("Items per page"),
          prevLabel: prev.getAttribute("aria-label"),
          nextLabel: next.getAttribute("aria-label"),
          prevTarget: [target.width, target.height],
          selectWidth: root.querySelector(".mtrl-paginator__select").getBoundingClientRect().width,
          iconMirrored: getComputedStyle(prev.querySelector("svg")).transform !== "none",
          rangeColor: getComputedStyle(range).color,
        };
      }, { mode, direction });
      assert.equal(geometry.look, true, `${mode}/${direction} range look`);
      assert.equal(geometry.range, "11–20 of 100", `${mode}/${direction} range text`);
      assert.equal(geometry.label, true, `${mode}/${direction} select label`);
      assert.equal(geometry.prevLabel, "Previous page", `${mode}/${direction} prev name`);
      assert.equal(geometry.nextLabel, "Next page", `${mode}/${direction} next name`);
      assert.deepEqual(geometry.prevTarget, ["48px", "48px"], `${mode}/${direction} icon button target`);
      assert.ok(geometry.selectWidth > 80 && geometry.selectWidth < 220, `${mode}/${direction} compact select width`);
      assert.equal(geometry.iconMirrored, direction === "rtl", `${mode}/${direction} chevrons mirror`);
      assert.notEqual(geometry.rangeColor, "rgba(0, 0, 0, 0)", `${mode}/${direction} range color`);
    }
  }

  // Range select: choosing an option moves to page 1 and the new size; a
  // veto restores the selected option.
  await reset();
  await page.evaluate(() => {
    document.body.replaceChildren();
    window.testTheme = [];
    window.veto = false;
    const paginator = window.paginator.createPaginator({ total: 100, page: 3, pageSize: 25 });
    window.testPaginator = paginator;
    paginator.on("beforechange", (event) => {
      window.testTheme.push(["before", event.page, event.pageSize]);
      if (window.veto) event.preventDefault();
    });
    paginator.on("change", (event) => window.testTheme.push(["change", event.page, event.pageSize]));
    document.body.append(paginator.element);
  });
  await page.locator(".mtrl-paginator__select").click();
  await page.getByRole("option", { name: "50", exact: true }).click();
  await page.waitForTimeout(100);
  const chosen = await page.evaluate(() => ({
    page: window.testPaginator.getPage(),
    pageSize: window.testPaginator.getPageSize(),
    value: window.testPaginator.select.getValue(),
    text: window.testPaginator.select.getText(),
    range: window.testPaginator.range.textContent,
    seen: window.testTheme,
  }));
  assert.deepEqual([chosen.page, chosen.pageSize, chosen.value, chosen.text], [1, 50, "50", "50"]);
  assert.equal(chosen.range, "1–50 of 100");
  assert.deepEqual(chosen.seen, [["before", 1, 50], ["change", 1, 50]]);
  await page.evaluate(() => { window.veto = true; });
  await page.locator(".mtrl-paginator__select").click();
  await page.getByRole("option", { name: "100", exact: true }).click();
  await page.waitForTimeout(100);
  const vetoed = await page.evaluate(() => ({
    page: window.testPaginator.getPage(),
    pageSize: window.testPaginator.getPageSize(),
    value: window.testPaginator.select.getValue(),
    text: window.testPaginator.select.getText(),
    last: window.testTheme.at(-1),
  }));
  assert.deepEqual([vetoed.page, vetoed.pageSize, vetoed.value, vetoed.text], [1, 50, "50", "50"]);
  assert.deepEqual(vetoed.last, ["before", 1, 100]);

  // Dots cap with 100 pages: a sliding window of 7, active pill, 48x48
  // targets, smaller edge marks, tokens and the M3 pill motion.
  await reset();
  const cap = await page.evaluate(() => {
    document.body.replaceChildren();
    const paginator = window.paginator.createPaginator({ look: "dots", page: 50, pageSize: 1, total: 100 });
    document.body.append(paginator.element);
    const probe = document.createElement("div");
    probe.style.color = "var(--mtrl-sys-color-secondary-container)";
    document.body.append(probe);
    const activeColor = getComputedStyle(probe).color;
    probe.remove();
    const measure = () => {
      const dots = [...paginator.element.querySelectorAll(".mtrl-paginator__dot")];
      const current = dots.find((button) => button.getAttribute("aria-current") === "page");
      const marks = dots.map((button) => {
        const box = button.getBoundingClientRect();
        const mark = button.querySelector(".mtrl-paginator__dot-mark");
        const rect = mark.getBoundingClientRect();
        const style = getComputedStyle(mark);
        return {
          label: button.getAttribute("aria-label"),
          small: button.classList.contains("mtrl-paginator__dot--small"),
          button: [box.width, box.height],
          mark: [rect.width, rect.height],
          markBg: style.backgroundColor,
          transitionDuration: style.transitionDuration,
          transitionTiming: style.transitionTimingFunction,
          transitionProperty: style.transitionProperty,
        };
      });
      return {
        labels: marks.map((mark) => mark.label),
        current: current?.getAttribute("aria-label"),
        marks,
        activeColor,
        rootLook: paginator.element.classList.contains("mtrl-paginator--dots"),
        select: paginator.select,
        range: paginator.range,
      };
    };
    const middle = measure();
    paginator.setPage(1);
    const start = measure();
    paginator.setPage(100);
    const end = measure();
    return { middle, start, end };
  });
  assert.equal(cap.middle.rootLook, true);
  assert.equal(cap.middle.select, undefined);
  assert.equal(cap.middle.range, undefined);
  assert.deepEqual(cap.middle.labels, ["Page 47", "Page 48", "Page 49", "Page 50", "Page 51", "Page 52", "Page 53"]);
  assert.equal(cap.middle.current, "Page 50");
  for (const dot of cap.middle.marks) {
    assert.ok(dot.button[0] >= 48 && dot.button[1] >= 48, `${dot.label} target ${dot.button}`);
  }
  const active = cap.middle.marks[3];
  assert.ok(active.mark[0] > active.mark[1] && Math.abs(active.mark[1] - 8) < 0.5, `active pill ${active.mark}`);
  assert.equal(active.markBg, cap.middle.activeColor, "active pill uses secondary-container");
  assert.equal(active.transitionProperty.includes("inline-size"), true, "pill transitions width");
  assert.match(active.transitionDuration, /0\.25s/, "pill uses duration-medium1");
  assert.match(active.transitionTiming, /cubic-bezier\(0\.3, 0, 0, 1\)/, "pill uses emphasized easing");
  assert.equal(active.small, false);
  const firstMiddle = cap.middle.marks[0];
  const lastMiddle = cap.middle.marks[6];
  const normalMiddle = cap.middle.marks[1];
  assert.equal(firstMiddle.small, true, "first dot shrinks when pages lie before it");
  assert.equal(lastMiddle.small, true, "last dot shrinks when pages lie after it");
  assert.ok(firstMiddle.mark[0] < normalMiddle.mark[0], "first edge dot is smaller");
  assert.ok(lastMiddle.mark[0] < normalMiddle.mark[0], "last edge dot is smaller");
  assert.deepEqual(cap.start.labels, ["Page 1", "Page 2", "Page 3", "Page 4", "Page 5", "Page 6", "Page 7"]);
  assert.equal(cap.start.marks[0].small, false);
  assert.equal(cap.start.marks[6].small, true);
  assert.deepEqual(cap.end.labels, ["Page 94", "Page 95", "Page 96", "Page 97", "Page 98", "Page 99", "Page 100"]);
  assert.equal(cap.end.marks[0].small, true);
  assert.equal(cap.end.marks[6].small, false);

  // Keyboard: one dot tab stop; Tab skips the other dots; arrows, Home and
  // End move focus and roving tabindex without changing the page; Enter
  // commits and focus follows the new current dot.
  await reset();
  await page.evaluate(() => {
    document.body.replaceChildren();
    const before = document.createElement("button");
    before.id = "before";
    before.textContent = "before";
    const after = document.createElement("button");
    after.id = "after";
    after.textContent = "after";
    const paginator = window.paginator.createPaginator({ look: "dots", page: 50, pageSize: 1, total: 100 });
    window.testPaginator = paginator;
    document.body.append(before, paginator.element, after);
  });
  const focusInfo = () => page.evaluate(() => {
    const active = document.activeElement;
    return {
      label: active?.getAttribute("aria-label") ?? active?.id ?? active?.localName,
      className: active?.className ?? "",
      page: window.testPaginator.getPage(),
      tabStops: [...document.querySelectorAll(".mtrl-paginator__dot")]
        .filter((button) => button.tabIndex === 0)
        .map((button) => button.getAttribute("aria-label")),
      current: document.querySelector(".mtrl-paginator__dot[aria-current='page']")?.getAttribute("aria-label"),
    };
  });
  await page.focus("#before");
  await page.keyboard.press("Tab");
  let focused = await focusInfo();
  assert.match(focused.className, /mtrl-paginator__button--prev/, "Tab reaches previous first");
  await page.keyboard.press("Tab");
  focused = await focusInfo();
  assert.equal(focused.label, "Page 50", "Tab reaches the current dot as the one dot tab stop");
  await page.keyboard.press("Tab");
  focused = await focusInfo();
  assert.match(focused.className, /mtrl-paginator__button--next/, "the next Tab skips the other dots");
  await page.keyboard.press("Tab");
  focused = await focusInfo();
  assert.equal(focused.label, "after", "and leaves the paginator");

  await page.evaluate(() => {
    document.querySelector('.mtrl-paginator__dot[aria-current="page"]').focus();
  });
  await page.keyboard.press("ArrowRight");
  focused = await focusInfo();
  assert.equal(focused.label, "Page 51");
  assert.deepEqual(focused.tabStops, ["Page 51"]);
  assert.equal(focused.page, 50, "arrows move focus without committing");
  await page.keyboard.press("ArrowLeft");
  assert.equal((await focusInfo()).label, "Page 50");
  await page.keyboard.press("Home");
  focused = await focusInfo();
  assert.equal(focused.label, "Page 47");
  assert.deepEqual(focused.tabStops, ["Page 47"]);
  await page.keyboard.press("End");
  focused = await focusInfo();
  assert.equal(focused.label, "Page 53");
  assert.deepEqual(focused.tabStops, ["Page 53"]);
  await page.keyboard.press("ArrowLeft");
  focused = await focusInfo();
  assert.equal(focused.label, "Page 52");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(50);
  focused = await focusInfo();
  assert.equal(focused.page, 52, "Enter commits the focused dot");
  assert.equal(focused.current, "Page 52");
  assert.equal(focused.label, "Page 52", "focus stays on the new current dot");
  assert.deepEqual(focused.tabStops, ["Page 52"]);
  await page.keyboard.press("Tab");
  focused = await focusInfo();
  assert.match(focused.className, /mtrl-paginator__button--next/, "Tab after the dot reaches next");

  // The element inside its shadow root: arrows and Enter work there too.
  await reset();
  await page.evaluate(() => {
    document.body.replaceChildren();
    document.body.innerHTML = `<m-paginator look="dots" page="50" page-size="1" total="100"></m-paginator>`;
    window.paginator.definePaginator();
    const host = document.querySelector("m-paginator");
    const current = host.shadowRoot.querySelector(".mtrl-paginator__dot[aria-current='page']");
    current.focus();
  });
  await page.keyboard.press("ArrowRight");
  const shadow = await page.evaluate(() => {
    const host = document.querySelector("m-paginator");
    return { label: host.shadowRoot.activeElement?.getAttribute("aria-label"), page: host.getPage() };
  });
  assert.deepEqual(shadow, { label: "Page 51", page: 50 });
  await page.keyboard.press("Enter");
  await page.waitForTimeout(50);
  const shadowAfter = await page.evaluate(() => {
    const host = document.querySelector("m-paginator");
    return {
      label: host.shadowRoot.activeElement?.getAttribute("aria-label"),
      page: host.getPage(),
      attr: host.getAttribute("page"),
    };
  });
  assert.deepEqual(shadowAfter, { label: "Page 51", page: 51, attr: "51" });

  // Reduced motion makes the pill width change instant; forced colours use
  // the system colours.
  await reset();
  await page.emulateMedia({ reducedMotion: "reduce" });
  const reduced = await page.evaluate(() => {
    document.body.replaceChildren();
    const paginator = window.paginator.createPaginator({ look: "dots", page: 2, pageSize: 1, total: 5 });
    document.body.append(paginator.element);
    const mark = paginator.element.querySelector(".mtrl-paginator__dot--current .mtrl-paginator__dot-mark");
    const style = getComputedStyle(mark);
    return { duration: style.transitionDuration, property: style.transitionProperty };
  });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  assert.match(reduced.duration, /^0s(?:, 0s)*$/, "reduced motion zeroes the pill transition");
  assert.ok(reduced.property === "none" || reduced.duration === "0s", "reduced motion is instant");

  await page.emulateMedia({ forcedColors: "active" });
  const forced = await page.evaluate(() => {
    document.body.replaceChildren();
    const paginator = window.paginator.createPaginator({ look: "dots", page: 2, pageSize: 1, total: 5 });
    document.body.append(paginator.element);
    const probe = document.createElement("div");
    probe.style.cssText = "forced-color-adjust:none;color:HighlightText;background:Highlight;border-color:ButtonText";
    document.body.append(probe);
    const current = paginator.element.querySelector(".mtrl-paginator__dot--current .mtrl-paginator__dot-mark");
    const plain = paginator.element.querySelector(".mtrl-paginator__dot:not(.mtrl-paginator__dot--current) .mtrl-paginator__dot-mark");
    return {
      currentBg: getComputedStyle(current).backgroundColor,
      plainBg: getComputedStyle(plain).backgroundColor,
      highlight: getComputedStyle(probe).backgroundColor,
      buttonText: getComputedStyle(probe).borderColor,
    };
  });
  await page.emulateMedia({ forcedColors: "none" });
  assert.equal(forced.currentBg, forced.highlight, "forced colours: active dot Highlight");
  assert.equal(forced.plainBg, forced.buttonText, "forced colours: other dots ButtonText");

  // The four adapters: a move reports the pair, and a veto leaves the model.
  for (const framework of ["react", "vue", "solid", "svelte"]) {
    const adapterPage = await browser.newPage();
    const adapterErrors = [];
    adapterPage.on("pageerror", (error) => adapterErrors.push(error.message));
    try {
      await adapterPage.goto(`${base}/test/browser/paginator-adapters.html?framework=${framework}`);
      await adapterPage.waitForFunction(() => !!document.querySelector("m-paginator")?.component, {}, { timeout: 15000 });
      const next = adapterPage.locator("m-paginator").locator(".mtrl-paginator__button--next");
      await next.click();
      await adapterPage.waitForTimeout(50);
      assert.equal(await adapterPage.evaluate(() => document.querySelector("m-paginator").getAttribute("page")), "2", framework);
      await adapterPage.evaluate(() => { window.veto = true; });
      await next.click();
      await adapterPage.waitForTimeout(50);
      const state = await adapterPage.evaluate(() => ({
        page: document.querySelector("m-paginator").getAttribute("page"),
        events: window.events,
      }));
      assert.equal(state.page, "2", `${framework} veto keeps the page`);
      assert.deepEqual(state.events.at(-1), ["change", 3, 25, true], `${framework} cancelable change`);
      assert.deepEqual(adapterErrors, [], framework);
      console.log(`${framework}: paginator mounts, reports and vetoes`);
    } finally {
      await adapterPage.close();
    }
  }

  assert.deepEqual(errors, []);
  console.log("Paginator passes range and dots looks, 100-page cap, 48x48 dots, roving keyboard, core select, motion, forced colours and the four adapters.");
} finally {
  await browser?.close();
  await server.close();
}
