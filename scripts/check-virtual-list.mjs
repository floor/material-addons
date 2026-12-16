import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, webkit } from "playwright";
import { createServer } from "vite";

const fixture = "test/browser/virtual-list.html";
const screenshots = await mkdtemp(join(tmpdir(), "virtual-list-screenshots."));
const server = await createServer({
  configFile: false,
  optimizeDeps: { entries: [fixture] },
  server: { host: "127.0.0.1", port: 0, hmr: false },
});

try {
  await server.listen();
  const url = `http://127.0.0.1:${server.httpServer.address().port}/${fixture}`;
  for (const [name, engine] of [["chromium", chromium], ["webkit", webkit]]) {
    const browser = await engine.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 1200, height: 390 } });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(url);
      await page.locator("#selection [role=option]").first().waitFor();
      const mounted = await page.locator("#selection .mtrl-list__item").count();
      assert.ok(mounted > 0 && mounted < 50, `${name} mounted ${mounted} of 1,000 rows`);

      const uniqueIds = await page.locator("[role=option][id]").evaluateAll((rows) =>
        new Set(rows.map((row) => row.id)).size === rows.length);
      assert.ok(uniqueIds, `${name} reused option DOM IDs across lists`);

      await page.evaluate(() => window.virtualListFixture.selectable.select("row-1"));
      const disabledRow = page.locator("#selection [data-id='row-1']");
      assert.equal(await disabledRow.getAttribute("aria-disabled"), "true");
      assert.notEqual(await disabledRow.getAttribute("aria-selected"), "true",
        `${name} selected a disabled option`);
      await page.evaluate(() => window.virtualListFixture.selectable.select("row-2"));
      await page.waitForFunction(() => document.querySelector("#selection [data-id='row-2']")
        ?.classList.contains("mtrl-list__item--selected"));
      assert.equal(await page.locator("#selection [data-id='row-2']").getAttribute("aria-selected"), "true");

      const navigation = page.locator("#navigation [role=listbox]");
      await navigation.focus();
      await page.keyboard.press("Home");
      await page.keyboard.press("ArrowDown");
      const activeId = await navigation.getAttribute("aria-activedescendant");
      assert.ok(activeId, `${name} did not expose a keyboard active option`);
      assert.equal(activeId, await page.locator("#navigation [data-id='row-2']").getAttribute("id"),
        `${name} did not skip the disabled option`);
      assert.ok(await navigation.evaluate((list, id) => list.contains(list.ownerDocument.getElementById(id)), activeId),
        `${name} reported an active option outside its own list`);

      await page.evaluate(() => window.virtualListFixture.navigation.scrollToIndex(990, "start"));
      await page.locator("#navigation [data-id='row-990']").waitFor();
      const offscreenId = await navigation.getAttribute("aria-activedescendant");
      assert.ok(offscreenId === null || await navigation.evaluate((list, id) =>
        list.contains(list.ownerDocument.getElementById(id)), offscreenId),
      `${name} kept a detached active option reference after scrolling`);
      await page.evaluate(() => window.virtualListFixture.navigation.scrollToIndex(0, "start"));
      await page.locator("#navigation [data-id='row-0']").waitFor();
      assert.equal(await navigation.getAttribute("aria-activedescendant"), activeId,
        `${name} failed to restore the keyed active option`);

      await page.evaluate(() => window.virtualListFixture.grouped.scrollToIndex(520, "start"));
      await page.waitForFunction(() => document.querySelector("#groups [data-id='row-520'] .mtrl-list__headline")
        ?.textContent === "Contact 520");
      assert.equal(await page.locator("#groups [data-id='row-520']").getAttribute("data-segment"), "middle");
      assert.equal(await page.locator("#selection .mtrl-virtual-list-engine-scrollbar").count(), 1);
      await page.screenshot({ path: join(screenshots, `${name}.png`) });
      assert.deepEqual(errors, [], `${name} page errors`);
      console.log(`${name}: window ${mounted}/1000, unique option IDs, selection, keyboard, groups and scrollbar passed.`);
    } finally {
      await browser.close();
    }
  }
  console.log(`Screenshots: ${screenshots}`);
} finally {
  await server.close();
}
