import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { chromium, webkit } from "playwright";
import { compile } from "sass";
import { createServer } from "vite";

const fixture = "test/browser/accordion.html";
const gallery = "test/browser/accordion-variants.html";
const drawer = "test/browser/accordion-drawer-reference.html";
const engines = { chromium, webkit };
const args = process.argv.slice(2);
const names = args.filter(arg => !arg.startsWith("--"));
const screenshots = args.find(arg => arg.startsWith("--screenshots="))?.slice("--screenshots=".length);
const titleOnly = args.includes("--title-parity-only");
const layoutOnly = args.includes("--layout-only");
for (const name of names) assert.ok(Object.hasOwn(engines, name), `Unknown browser: ${name}`);

const js = readFileSync("dist/components/accordion/index.mjs");
const css = Buffer.from(compile("src/styles/components/_accordion.scss", {
  loadPaths: ["node_modules"], style: "compressed",
}).css);
for (const [label, bytes, ceiling] of [["JS", js, 3 * 1024], ["CSS", css, 1024]]) {
  const size = gzipSync(bytes, { level: 9 }).length;
  console.log(`Accordion ${label}: ${bytes.length} B raw, ${size} B gzip`);
  assert.ok(size < ceiling, `${label} exceeds the ${ceiling} B gzip budget`);
}

const server = await createServer({
  configFile: false,
  resolve: { alias: existsSync("node_modules/material-reference/package.json") ? {} : { "material-reference": "material" } },
  optimizeDeps: { entries: screenshots ? [fixture, drawer, gallery] : [fixture, drawer] },
  server: { host: "127.0.0.1", port: 0, hmr: false },
});
try {
  await server.listen();
  const base = `http://127.0.0.1:${server.httpServer.address().port}`;
  if (screenshots) mkdirSync(screenshots, { recursive: true });
  for (const name of names.length ? names : Object.keys(engines)) {
    const browser = await engines[name].launch();
    try {
      if (layoutOnly) {
        await checkLayout(browser, base, name);
        continue;
      }
      await checkTitleParity(browser, base, name);
      if (!titleOnly) {
        await checkLayout(browser, base, name);
        await check(browser, base, name);
      }
      if (screenshots) await capture(browser, base, name);
      if (!titleOnly) console.log(`${name}: Drawer geometry, ripple, synchronized reveal, focus, RTL and reduced motion passed`);
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}

async function checkLayout(browser, base, name) {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  const cases = [
    ["plain", ""],
    ["highlightExpanded", "&highlight"],
    ...["segmented", "outlined", "filled", "elevated"].map(variant => [variant, `&variant=${variant}`]),
    ["highlighted segmented", "&variant=segmented&highlight"],
    ["leading icon", "&icon"],
    ["plain single line", ""],
    ["plain dense", "&dense"],
  ];
  const results = [];
  for (const dir of ["ltr", "rtl"]) {
    for (const [label, query] of cases) {
      await page.goto(`${base}/${fixture}?body-layout&dir=${dir}${label === "plain single line" ? "" : "&support"}${query}`);
      await page.getByRole("button", { name: "Billing", exact: true }).click();
      const measurements = await page.locator(".mtrl-accordion__item").first().evaluate((item, dir) => {
        const row = item.querySelector(".mtrl-accordion__header");
        const title = row.querySelector(".mtrl-accordion__title");
        const subtitle = row.querySelector(".mtrl-accordion__description");
        const body = item.querySelector(".mtrl-accordion__content");
        const round = distance => Math.round(distance * 100) / 100;
        const itemBox = item.getBoundingClientRect();
        const start = target => {
          const text = document.createRange();
          text.selectNodeContents(target);
          const box = text.getBoundingClientRect();
          return round(dir === "rtl" ? itemBox.right - box.right : box.left - itemBox.left);
        };
        return {
          title: start(title),
          body: start(body),
          height: round(row.getBoundingClientRect().height),
          gap: subtitle && round(subtitle.getBoundingClientRect().top - title.getBoundingClientRect().bottom),
          siblingHeight: round(item.nextElementSibling.querySelector(".mtrl-accordion__header").getBoundingClientRect().height),
        };
      }, dir);
      console.log(`${name} Accordion layout ${dir} ${label} ${JSON.stringify(measurements)}`);
      results.push({ dir, label, ...measurements });
    }
  }
  await page.close();
  for (const { dir, label, title, body, height, gap, siblingHeight } of results) {
    const context = `${name} ${dir} ${label}`;
    assert.ok(Math.abs(body - title) <= 0.5, `${context}: body and title must share a logical start`);
    assert.equal(siblingHeight, label === "plain dense" ? 36 : 56, `${context}: single-line sibling height`);
    if (label === "plain single line") assert.equal(height, 56, `${context}: single-line header height`);
    else {
      assert.equal(height, label === "plain dense" ? 52 : 72, `${context}: two-line header height`);
      assert.equal(gap, 2, `${context}: title-to-subtitle gap`);
    }
  }
}

async function comparison(page, base, query) {
  await page.setContent(`<body style="margin:0;display:grid;grid-template-columns:1fr 1fr;height:100vh">
    <iframe title="Drawer 3.19.0" style="border:0;width:100%;height:100%" src="${base}/${drawer}${query}"></iframe>
    <iframe title="Accordion" style="border:0;width:100%;height:100%" src="${base}/${fixture}${query}"></iframe>
    </body>`);
  await page.waitForLoadState("networkidle");
  return [
    page.frameLocator('iframe[title="Drawer 3.19.0"]'),
    page.frameLocator('iframe[title="Accordion"]'),
  ];
}

async function checkTitleParity(browser, base, name) {
  const page = await browser.newPage({ viewport: { width: 840, height: 540 } });
  const actual = [];
  const expected = [];
  for (const dir of ["ltr", "rtl"]) {
    for (const details of [false, true]) {
      const [reference, accordion] = await comparison(page, base, `?dir=${dir}&parity${details ? "&support&badge" : ""}`);
      const metrics = frame => frame.locator(".mtrl-drawer__item").first().evaluate(row => {
        const label = row.querySelector(".mtrl-drawer__item-label");
        const title = label.querySelector('[id$="-label"]') ?? label;
        const text = document.createRange();
        text.selectNodeContents(title);
        const bounds = text.getBoundingClientRect();
        const style = getComputedStyle(title);
        const fromStart = element => {
          const box = element.getBoundingClientRect();
          const distance = style.direction === "rtl" ? box.right - bounds.right : bounds.left - box.left;
          return Math.round(distance * 100) / 100;
        };
        return {
          fontSize: style.fontSize,
          fontWeight: style.fontWeight,
          lineHeight: style.lineHeight,
          letterSpacing: style.letterSpacing,
          fontFamily: style.fontFamily,
          rowInset: fromStart(row),
          mountInset: fromStart(document.querySelector("#mount")),
        };
      });
      const [core, rebuilt] = await Promise.all([metrics(reference), metrics(accordion)]);
      const slots = await accordion.locator(".mtrl-accordion__header").first().evaluate(row => [
        row.querySelectorAll(".mtrl-accordion__icon").length,
        row.querySelectorAll(".mtrl-accordion__description").length,
        row.querySelectorAll(".mtrl-accordion__badge").length,
      ]);
      assert.deepEqual(slots, details ? [0, 1, 1] : [0, 0, 0]);
      console.log(`${name} plain title parity ${dir} ${details ? "subtitle and badge" : "no slots"} ${JSON.stringify({ core, accordion: rebuilt })}`);
      expected.push({ dir, details, ...core });
      actual.push({ dir, details, ...rebuilt });
    }
  }
  await page.close();
  assert.deepEqual(actual, expected, "Plain Accordion title must match Drawer typography and logical start");
}

async function check(browser, base, name) {
  const page = await browser.newPage({ viewport: { width: 900, height: 640 } });
  page.setDefaultTimeout(7500);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const open = async (search = "") => {
    await page.goto(`${base}/${fixture}${search}`);
    await page.waitForFunction(() => window.fixture);
  };
  await open();
  await page.locator(".mtrl-accordion").evaluate(root => {
    root.style.setProperty("--mtrl-accordion-motion-duration", "600ms");
  });
  const button = page.getByRole("button", { name: "Billing", exact: true });
  const next = page.getByRole("button", { name: "Account settings", exact: true });
  const panel = page.locator(".mtrl-accordion__panel").first();
  const inner = panel.locator(".mtrl-accordion__panel-inner");
  const chevron = button.locator(".mtrl-accordion__chevron");
  const indicator = button.locator(".mtrl-accordion__indicator");
  const initially = await button.evaluate(element => {
    const css = getComputedStyle(element);
    return {
      height: element.getBoundingClientRect().height,
      start: css.paddingInlineStart,
      end: css.paddingInlineEnd,
      gap: css.columnGap,
      radius: css.borderTopLeftRadius,
    };
  });
  assert.equal(initially.height, 56);
  assert.deepEqual([initially.start, initially.end, initially.gap], ["16px", "24px", "12px"]);
  assert.ok(parseFloat(initially.radius) >= 28);
  assert.equal(await panel.evaluate(element => element.inert), true);
  assert.equal(await page.evaluate(() => window.fixture.renders()), 0);
  assert.equal(await chevron.locator("svg").count(), 1);
  assert.equal(await chevron.evaluate(element => getComputedStyle(element).marginInlineEnd), "-6px");

  await button.hover();
  await page.waitForFunction(() => getComputedStyle(document.querySelector(".mtrl-accordion__indicator"), "::after").opacity === "0.08");
  await page.mouse.down();
  const wave = button.locator(".mtrl-ripple > .mtrl-ripple-wave.active:not(.fade-out)");
  assert.equal(await wave.count(), 1);
  assert.equal(await indicator.evaluate(element => getComputedStyle(element, "::after").opacity), "0");
  await page.mouse.up();
  assert.equal(await button.getAttribute("aria-expanded"), "true");
  assert.equal(await panel.evaluate(element => element.inert), false);
  assert.equal(await page.evaluate(() => window.fixture.renders()), 1);
  assert.equal(await panel.evaluate(element => getComputedStyle(element).overflowY), "hidden");
  assert.equal(await inner.evaluate(element => getComputedStyle(element).overflowY), "visible");
  const durations = await page.evaluate(() => [".mtrl-accordion__panel", ".mtrl-accordion__panel-inner", ".mtrl-accordion__chevron"]
    .map(selector => getComputedStyle(document.querySelector(selector)).transitionDuration.split(",")[0].trim()));
  assert.deepEqual(durations, ["0.6s", "0.6s", "0.6s"]);
  await page.waitForFunction(() => {
    const surface = document.querySelector(".mtrl-accordion__panel");
    const part = document.querySelector(".mtrl-accordion__panel-inner");
    const opacity = Number(getComputedStyle(part).opacity);
    const scale = new DOMMatrixReadOnly(getComputedStyle(part).transform).d;
    return surface.getBoundingClientRect().height > 0 && opacity > 0 && opacity < 1 && scale > 0 && scale < 1;
  });
  await page.waitForFunction(() => {
    const part = document.querySelector(".mtrl-accordion__panel-inner");
    return getComputedStyle(part).opacity === "1";
  });
  assert.ok(await chevron.evaluate(element => Math.abs(1 + new DOMMatrixReadOnly(getComputedStyle(element).transform).a) < 0.001));

  const inside = panel.getByRole("button", { name: "Download invoice" });
  await inside.focus();
  await page.evaluate(() => window.fixture.article.setExpanded("settings", true));
  assert.equal(await panel.evaluate(element => element.inert), true);
  assert.equal(await button.evaluate(element => element === document.activeElement), true);
  assert.equal(await next.getAttribute("aria-expanded"), "true");
  assert.deepEqual(await page.evaluate(() => window.fixture.changes), [["billing"]]);
  await page.keyboard.press("ArrowDown");
  assert.equal(await next.evaluate(element => element === document.activeElement), true);
  await page.keyboard.press("Home");
  assert.equal(await button.evaluate(element => element === document.activeElement), true);

  const action = page.getByRole("button", { name: "Reports", exact: true });
  const toggle = page.getByRole("button", { name: "Toggle Reports", exact: true });
  assert.equal(await action.evaluate((element, other) => element.parentElement === other.parentElement, await toggle.elementHandle()), true);
  await action.click();
  assert.equal(await toggle.getAttribute("aria-expanded"), "false");
  assert.equal(await page.evaluate(() => window.fixture.actions()), 1);
  await action.focus();
  await page.keyboard.press("Tab");
  assert.ok(await toggle.evaluate(element => element === document.activeElement));
  await page.keyboard.press("Shift+Tab");
  assert.ok(await action.evaluate(element => element === document.activeElement));
  await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(() => window.fixture.actions()), 2);
  assert.equal(await toggle.getAttribute("aria-expanded"), "false");
  await page.keyboard.press("Tab");
  await toggle.press("Space");
  assert.equal(await toggle.getAttribute("aria-expanded"), "true");
  assert.equal(await page.evaluate(() => window.fixture.actions()), 2);
  assert.deepEqual(await page.evaluate(() => window.fixture.mountShadow()), { focusReturned: true, open: ["two"] });

  await open("?dense&dir=rtl&variant=outlined");
  const rtl = await button.evaluate(element => {
    const css = getComputedStyle(element);
    return [element.getBoundingClientRect().height, css.paddingRight, css.paddingLeft, getComputedStyle(element, "::after").height];
  });
  assert.deepEqual(rtl, [36, "16px", "24px", "48px"]);
  const splitGeometry = await action.evaluate((label, control) => [
    getComputedStyle(label).paddingLeft,
    control.getBoundingClientRect().width,
    getComputedStyle(control, "::after").width,
  ], await toggle.elementHandle());
  assert.deepEqual(splitGeometry, ["44px", 36, "48px"]);
  await toggle.hover();
  await page.mouse.down();
  assert.equal(await toggle.locator(".mtrl-ripple-wave.active:not(.fade-out)").count(), 1);
  assert.equal(await action.locator(".mtrl-ripple-wave.active:not(.fade-out)").count(), 0);
  await page.mouse.up();
  assert.equal(await toggle.getAttribute("aria-expanded"), "true");
  assert.equal(await page.evaluate(() => window.fixture.actions()), 0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await button.press("Enter");
  for (const part of [panel, inner, chevron]) {
    assert.ok(await part.evaluate(element => getComputedStyle(element).transitionDuration.split(",").every(value => parseFloat(value) === 0)));
  }

  await page.emulateMedia({ forcedColors: "active" });
  if (await page.evaluate(() => matchMedia("(forced-colors: active)").matches)) {
    await button.focus();
    const [outline, edge] = await page.evaluate(() => [
      getComputedStyle(document.querySelector(".mtrl-accordion__header")).outlineWidth,
      getComputedStyle(document.querySelector(".mtrl-accordion__indicator")).borderTopWidth,
    ]);
    assert.deepEqual([outline, edge], ["3px", "2px"]);
  } else console.log(`${name}: forced-colors emulation unavailable`);
  await page.evaluate(() => window.fixture.article.destroy());
  assert.equal(await page.locator(".mtrl-accordion").count(), 0);
  assert.deepEqual(errors, []);
  await page.close();
}

async function capture(browser, base, name) {
  const page = await browser.newPage({ viewport: { width: 840, height: 540 } });
  await page.goto(`${base}/${fixture}`);
  for (const [suffix, theme, dir] of [["light", "light", "ltr"], ["dark", "dark", "ltr"], ["rtl", "light", "rtl"]]) {
    const query = `?theme=${theme}&dir=${dir}&parity${suffix === "dark" ? "" : "&support&badge"}`;
    const [reference, accordion] = await comparison(page, base, query);
    const coreToggle = reference.getByRole("button", { name: "Billing", exact: true });
    const newToggle = accordion.getByRole("button", { name: "Billing", exact: true });
    await coreToggle.click();
    await newToggle.click();
    await reference.getByText("Download invoice", { exact: true }).waitFor();
    await accordion.getByRole("button", { name: "Download invoice" }).waitFor();
    await page.waitForFunction(() => Array.from(document.querySelectorAll("iframe")).every(frame => {
      const chevron = frame.contentDocument?.querySelector(".mtrl-drawer__item--expanded .mtrl-drawer__item-chevron");
      if (!chevron) return false;
      const transform = frame.contentWindow.getComputedStyle(chevron).transform;
      return Math.abs(1 + new DOMMatrixReadOnly(transform).a) < 0.001;
    }));
    await coreToggle.evaluate(element => element.blur());
    await newToggle.evaluate(element => element.blur());
    await page.mouse.move(839, 539);
    await page.screenshot({ path: join(screenshots, `accordion-${name}-${suffix}.png`), animations: "disabled" });
  }
  await page.setViewportSize({ width: 1160, height: 800 });
  await page.goto(`${base}/${gallery}`);
  await page.locator(".mtrl-accordion--elevated").waitFor();
  await page.getByRole("button", { name: "Toggle View billing history" }).press("Enter");
  await page.getByText("Invoices from the last 12 months.").waitFor();
  await page.waitForFunction(() => getComputedStyle(document.querySelector("#split .mtrl-accordion__panel-inner")).opacity === "1");
  await page.getByRole("button", { name: "Toggle View billing history" }).evaluate(element => element.blur());
  await page.mouse.move(1159, 799);
  await page.screenshot({ path: join(screenshots, `accordion-${name}-variants.png`), animations: "disabled" });
  await page.close();
}
