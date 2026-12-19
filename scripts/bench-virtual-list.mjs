import { chromium, webkit } from "playwright";
import { createServer } from "vite";

const modes = process.argv.includes("--baseline") ? ["long-list"] : ["long-list", "virtual-list"];
const fixture = "test/browser/virtual-list-performance.html";
const server = await createServer({
  configFile: false,
  optimizeDeps: { entries: [fixture] },
  server: { host: "127.0.0.1", port: 0, hmr: false },
});

try {
  await server.listen();
  const url = `http://127.0.0.1:${server.httpServer.address().port}/${fixture}`;
  for (const [engineName, engine] of [["chromium", chromium], ["webkit", webkit]]) {
    const browser = await engine.launch();
    try {
      for (const mode of modes) {
        for (let sample = 1; sample <= 3; sample++) {
          const page = await browser.newPage({ viewport: { width: 760, height: 420 } });
          try {
            await page.goto(`${url}?mode=${mode}`);
            await page.waitForFunction(() => window.compareLists);
            const cdp = engineName === "chromium" ? await page.context().newCDPSession(page) : null;
            const heap = async () => {
              if (!cdp) return null;
              await cdp.send("HeapProfiler.collectGarbage");
              return (await cdp.send("Runtime.getHeapUsage")).usedSize;
            };
            const initial = await page.evaluate(() => window.compareLists.mount());
            const firstHeap = await heap();
            const recycled = await page.evaluate(() => window.compareLists.scroll());
            const lastHeap = await heap();
            const retainedHeapDelta = firstHeap === null || lastHeap === null ? null : lastHeap - firstHeap;
            console.log(JSON.stringify({ engine: engineName, mode, sample, ...initial, ...recycled, retainedHeapDelta }));
            await page.evaluate(() => window.compareLists.destroy());
          } finally {
            await page.close();
          }
        }
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
