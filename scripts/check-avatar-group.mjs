import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { createServer } from "vite";

const fixture = "test/browser/avatar-group.html";
const engines = { chromium, firefox, webkit };
const requested = process.argv.slice(2);
const names = requested.length ? requested : Object.keys(engines);
for (const name of names) assert.ok(Object.hasOwn(engines, name), `Unknown browser: ${name}`);

const server = await createServer({
  configFile: false,
  optimizeDeps: { entries: [fixture] },
  server: { host: "127.0.0.1", port: 0, hmr: false },
});

try {
  await server.listen();
  const url = `http://127.0.0.1:${server.httpServer.address().port}/${fixture}`;
  for (const name of names) {
    const browser = await engines[name].launch();
    try {
      const page = await browser.newPage({ viewport: { width: 360, height: 480 } });
      page.setDefaultTimeout(7_500);
      const errors = [];
      const requests = [];
      page.on("pageerror", error => errors.push(error.message));
      page.on("request", request => requests.push(new URL(request.url()).pathname));
      await page.goto(url);

      const group = page.getByRole("list", { name: "Project team" });
      const ada = group.getByRole("img", { name: "Ada Lovelace" });
      const grace = group.getByRole("img", { name: "Grace Hopper" });
      await ada.locator(".mtrl-avatar__text").waitFor({ state: "visible" });
      assert.equal(await ada.locator(".mtrl-avatar__text").textContent(), "AL");
      assert.equal(await grace.locator(".mtrl-avatar__text").textContent(), "GH");
      assert.ok(requests.includes("/missing-avatar-group.png"));
      assert.ok(!requests.includes("/never-rendered-avatar.png"));
      assert.equal(await group.getByRole("listitem").count(), 3);
      assert.equal(await group.locator(".mtrl-avatar-group__overflow").textContent(), "+2");
      const accessible = await group.ariaSnapshot();
      assert.match(accessible, /2 more people/);
      assert.doesNotMatch(accessible, /\+2|Katherine Johnson|Dorothy Vaughan/);
      const hidden = page.getByRole("list", { name: "Hidden team" });
      assert.equal(await hidden.getByRole("listitem").count(), 1);
      assert.match(await hidden.ariaSnapshot(), /1 more person/);
      const individual = page.getByRole("list", { name: "Individual" });
      assert.equal(await individual.getByRole("img", { name: "Mary Jackson" }).count(), 1);
      assert.equal(await individual.locator(".mtrl-avatar-group__overflow").count(), 0);
      assert.equal(await page.getByRole("list", { name: "Empty team" }).getByRole("listitem").count(), 0);

      const firstTwo = list => [...list.children].slice(0, 2).map(item => item.getBoundingClientRect().toJSON());
      const [first, second] = await group.evaluate(firstTwo);
      assert.ok(second.left > first.left && second.left < first.right);
      await group.evaluate(element => { element.dir = "rtl"; });
      const [rtlFirst, rtlSecond] = await group.evaluate(firstTwo);
      assert.ok(rtlSecond.right < rtlFirst.right && rtlSecond.right > rtlFirst.left);

      await page.locator("#before").focus();
      await page.keyboard.press("Tab");
      assert.ok(await page.locator("#after").evaluate(element => document.activeElement === element));
      await page.evaluate(() => {
        window.team.destroy();
        window.team.destroy();
      });
      assert.equal(await group.count(), 0);
      assert.deepEqual(errors, []);
      console.log(`${name}: Avatar composition, image fallback, accessible overflow, RTL overlap and teardown passed.`);
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
