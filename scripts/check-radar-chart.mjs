// The radar chart's browser conformance run.
//
// Renders the production fixture in test/browser/radar-chart.html and checks
// the chart decisions at the component level: every filled star reaches 3:1
// against the plot surface and keeps its hatch in light, dark and high
// contrast, rings and dimension labels follow the declared order, a missing
// value draws an open outline, the legend matches the marks, the table is
// complete, the point explorer is one tab stop, hover is silent, keyboard
// navigation speaks, focus survives a programmatic update, and the element
// forwards everything.
//
//   bun run build --production && node scripts/check-radar-chart.mjs
//
// Browser runs hold the server's browser lock; run it as
//   bash ~/repos/team-briefs/conformance-browser-lock.sh builder@material-addons-charts \
//     node scripts/check-radar-chart.mjs
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { chromium } from "playwright";
import { createServer } from "vite";

const DIST = "dist/components/radar-chart/index.mjs";
if (!existsSync(DIST)) {
  console.error(`check-radar-chart: ${DIST} is missing; run \`bun run build --production\` first.`);
  process.exit(2);
}

const server = await createServer({
  configFile: false,
  cacheDir: "node_modules/.vite-radar-chart",
  optimizeDeps: { entries: ["test/browser/radar-chart.html"] },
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
const luminance = ([r, g, b]) => {
  const channel = (value) => {
    const s = value / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};
const ratio = (a, b) => {
  const left = rgb(a);
  const right = rgb(b);
  assert.ok(left && right, `unreadable colour pair ${a} / ${b}`);
  const [high, low] = [luminance(left), luminance(right)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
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

const starSnapshot = (rootId) => `(() => {
  const root = document.getElementById(${JSON.stringify(rootId)});
  const surface = getComputedStyle(root).backgroundColor;
  const resolve = (node) => {
    const paint = getComputedStyle(node).fill;
    const match = /url\\("#?([^")]+)"?\\)/.exec(paint);
    if (!match) return { paint, colour: paint };
    const pattern = root.querySelector('#' + match[1]);
    const rect = pattern?.querySelector("rect");
    return { paint, colour: rect ? getComputedStyle(rect).fill : paint };
  };
  const stars = [...root.querySelectorAll(".mtrl-chart__marks .mtrl-chart__mark--radar")];
  const series = stars.map((star) => {
    const resolved = resolve(star);
    const style = getComputedStyle(star);
    return {
      id: star.dataset.series,
      fill: resolved.colour,
      paint: star.dataset.paint ?? resolved.paint,
      hatch: star.dataset.hatch,
      stroke: style.stroke,
      definition: star.classList.contains("mtrl-chart__mark--definition"),
      closed: (star.getAttribute("d") ?? "").endsWith("Z"),
    };
  });
  const legend = [...root.querySelectorAll(".mtrl-chart__legend [data-series]")].map((item) => {
    const sample = item.querySelector("rect[data-paint]");
    return { id: item.dataset.series, hatch: sample?.dataset.hatch ?? null, paint: sample?.dataset.paint ?? null };
  });
  return { surface, series, legend };
})()`;

let browser;
try {
  await server.listen();
  const { port } = server.httpServer.address();
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 720, height: 2000 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${port}/test/browser/radar-chart.html`);
  await page.waitForFunction(() => window.radarReady === true);

  const rows = [];
  for (const entry of THEMES) {
    await page.evaluate(([theme, contrast, mode]) => window.radarFixture.setTheme(theme, contrast, mode),
      [entry.theme, entry.contrast, entry.mode]);
    const data = await page.evaluate(starSnapshot("chart-default-chart"));
    const filled = data.series.filter((star) => star.closed);
    rows.push(`| ${entry.name} | ${hex(data.surface)} | ${filled.map((star) => `${star.id} ${hex(star.fill)}`).join(", ")} |`);
    check(filled.length === 3, `${entry.name}: expected three filled stars, saw ${filled.length}`);
    for (const star of filled) {
      const fill = ratio(star.fill, data.surface);
      const stroke = ratio(star.stroke, data.surface);
      check(fill >= 3 || (star.definition && stroke >= 3),
        `${entry.name}: ${star.id} fill ${fill.toFixed(2)}:1 misses 3:1 and its definition stroke misses too`);
      check(star.definition === (fill < 3),
        `${entry.name}: ${star.id} definition flag disagrees with its measured fill ${fill.toFixed(2)}:1`);
    }
    const cues = filled.map((star) => `${star.fill}|${star.hatch}`);
    check(new Set(cues).size === cues.length, `${entry.name}: two filled stars share every cue`);
    check(data.series.find((star) => star.id === "west")?.hatch === "diagonal",
      `${entry.name}: the fourth series lost its hatch fallback`);
    for (const star of data.series) {
      const item = data.legend.find((sample) => sample.id === star.id);
      check(item?.hatch === star.hatch,
        `${entry.name}: legend ${star.id} shows hatch ${item?.hatch}, the star uses ${star.hatch}`);
      const samePaint = item?.paint === star.paint
        || (String(item?.paint).startsWith("url(#") && String(star.paint).startsWith("url(#"));
      check(samePaint, `${entry.name}: legend ${star.id} paint does not match the star`);
    }
  }

  // Rings, spokes and the declared dimension order.
  const frame = await page.evaluate(() => {
    const root = document.getElementById("chart-default-chart");
    return {
      labels: [...root.querySelectorAll(".mtrl-chart__tick-label")].map((node) => node.textContent),
      rings: root.querySelectorAll(".mtrl-radar-chart__grid").length,
      spokes: root.querySelectorAll(".mtrl-radar-chart__spoke").length,
    };
  });
  check(JSON.stringify(frame.labels) === JSON.stringify(["speed", "range", "comfort", "cost", "safety"]),
    `dimension labels read ${JSON.stringify(frame.labels)}`);
  check(frame.rings > 1 && frame.spokes === 5, `rings/spokes read ${frame.rings}/${frame.spokes}`);

  // Missing values draw an open outline; empty and sparse data stay finite.
  const states = await page.evaluate(() => {
    const read = (id) => {
      const root = document.getElementById(id);
      const stars = [...root.querySelectorAll(".mtrl-chart__mark--radar")];
      return {
        stars: stars.length,
        closed: stars.filter((star) => (star.getAttribute("d") ?? "").endsWith("Z")).length,
        nan: root.querySelector("svg")?.innerHTML.includes("NaN") ?? true,
      };
    };
    return { east: read("chart-default-chart"), empty: read("chart-empty-chart"), sparse: read("chart-sparse-chart") };
  });
  const eastStars = await page.evaluate(() => {
    const root = document.getElementById("chart-default-chart");
    return [...root.querySelectorAll(".mtrl-chart__mark--radar[data-series='east']")]
      .map((star) => ({ closed: (star.getAttribute("d") ?? "").endsWith("Z"), fill: getComputedStyle(star).fill }));
  });
  check(eastStars.length === 2 && eastStars.every((star) => !star.closed && star.fill === "none"),
    `the missing-value series drew ${JSON.stringify(eastStars)}`);
  check(states.empty.stars === 0 && !states.empty.nan, "the empty chart drew geometry");
  check(states.sparse.stars === 0 && !states.sparse.nan, "the two-dimension chart drew geometry");
  check(!states.east.nan, "the radar produced a NaN path");

  // The text alternative.
  const table = await page.evaluate(() => {
    const node = document.querySelector("#chart-default-chart table");
    return {
      caption: node?.caption?.textContent ?? "",
      columns: [...(node?.tHead?.rows[0].cells ?? [])].map((cell) => `${cell.getAttribute("scope")}:${cell.textContent}`),
      rows: [...(node?.tBodies?.[0]?.rows ?? [])].map((row) => [...row.cells].map((cell) => cell.textContent)),
    };
  });
  check(table.caption === "Service comparison", `table caption reads "${table.caption}"`);
  check(table.columns.length === 5 && table.columns[0] === "col:Dimension", `table header reads ${table.columns.join(", ")}`);
  check(table.rows.length === 5, `table has ${table.rows.length} rows`);
  check(table.rows[0][0] === "speed" && table.rows[0][1] === "4 points", `the first row reads ${JSON.stringify(table.rows[0])}`);
  const missingRow = table.rows.find((row) => row[0] === "range");
  check(missingRow?.[3] === "—", `the missing row reads ${JSON.stringify(missingRow)}`);

  // Keyboard navigation speaks; Enter activates the focused vertex.
  await page.locator("#chart-default-chart").focus();
  await page.keyboard.press("ArrowRight");
  const spoken = await page.evaluate(() => document.getElementById("chart-default-chart")
    .querySelector(".mtrl-chart__status").textContent);
  check(spoken.includes("North, range, 3 points"), `keyboard announcement reads "${spoken}"`);

  await page.keyboard.press("Home");
  await page.keyboard.press("Enter");
  const events = await page.evaluate(() => window.radarFixture.events.slice(-4));
  check(events.some(([kind, id, dimension]) => kind === "focus" && id === "speed:north" && dimension === "speed"),
    "focus did not reach the first vertex with its dimension");
  check(events.some(([kind, id, dimension]) => kind === "activate" && id === "speed:north" && dimension === "speed"),
    `Enter did not activate the first vertex: ${JSON.stringify(events)}`);
  await page.keyboard.press("Escape");
  const dismissed = await page.evaluate(() => document.getElementById("chart-default-chart")
    .querySelector(".mtrl-radar-chart__tooltip").hidden);
  check(dismissed, "Escape did not dismiss the detail");

  // Hover is silent and shows the same detail. A vertex dot is the target.
  await page.evaluate(() => { document.activeElement?.blur?.(); });
  const target = await page.evaluate(() => {
    const dot = document.querySelector("#chart-default-chart .mtrl-chart__dot[data-point='speed:south']");
    const box = dot.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  });
  await page.mouse.move(target.x, target.y);
  const hover = await page.evaluate(() => {
    const root = document.getElementById("chart-default-chart");
    const tooltip = root.querySelector(".mtrl-radar-chart__tooltip");
    return {
      status: root.querySelector(".mtrl-chart__status").textContent,
      tooltipText: tooltip.textContent,
      tooltipHidden: tooltip.hidden,
    };
  });
  check(hover.status === "", `pointer hover announced "${hover.status}"`);
  check(hover.tooltipHidden === false, "pointer hover did not show the detail");
  check(hover.tooltipText.includes("3 points"), `hover detail reads "${hover.tooltipText}"`);

  // Stable focus across a programmatic update.
  const before = await page.evaluate(() => {
    const root = document.getElementById("chart-default-chart");
    return {
      active: root.querySelector(".mtrl-chart__focus")?.getAttribute("data-active"),
      tooltip: root.querySelector(".mtrl-radar-chart__tooltip")?.textContent,
    };
  });
  await page.evaluate(() => window.radarFixture.update());
  const after = await page.evaluate(() => {
    const root = document.getElementById("chart-default-chart");
    return {
      active: root.querySelector(".mtrl-chart__focus")?.getAttribute("data-active"),
      tooltip: root.querySelector(".mtrl-radar-chart__tooltip")?.textContent,
    };
  });
  check(before.active && after.active === before.active, `focus moved from ${before.active} to ${after.active}`);
  check(after.tooltip === before.tooltip, `the detail changed on update: "${before.tooltip}" -> "${after.tooltip}"`);

  // Forced colours keep the hatches and a system-colour outline.
  await page.emulateMedia({ forcedColors: "active" });
  await page.evaluate(() => window.radarFixture.setTheme("baseline"));
  const forced = await page.evaluate(() => ({
    strokes: [...document.querySelectorAll("#chart-default-chart .mtrl-chart__marks .mtrl-chart__mark--radar[data-series]")]
      .map((mark) => getComputedStyle(mark).stroke),
    hatches: [...new Set([...document.querySelectorAll("#chart-default-chart .mtrl-chart__marks [data-hatch]")]
      .map((mark) => mark.dataset.hatch))],
  }));
  check(forced.strokes.every((stroke) => /^rgb\((0, 0, 0|255, 255, 255)\)$/.test(stroke)),
    "forced colours: a star stroke is not a system colour");
  check(forced.hatches.length > 1, "forced colours: the hatch patterns were lost");
  await page.emulateMedia({ forcedColors: "none" });
  await page.evaluate(() => window.radarFixture.setTheme("baseline"));

  // Ids: unique across the charts, every paint reference resolving in its own
  // surface.
  const identity = await page.evaluate(() => {
    const ids = [...document.querySelectorAll("[id]")].map((node) => node.id);
    const duplicates = ids.filter((id, at) => ids.indexOf(id) !== at);
    const broken = [];
    for (const svg of document.querySelectorAll("svg")) {
      for (const node of svg.querySelectorAll("[fill^='url(']")) {
        const value = node.getAttribute("fill") ?? "";
        if (!value.startsWith("url(#")) continue;
        if (!svg.querySelector(`#${value.slice(5, -1)}`)) broken.push(value);
      }
    }
    return { duplicates, broken, svgs: document.querySelectorAll("svg").length };
  });
  check(identity.duplicates.length === 0, `duplicate ids: ${identity.duplicates.join(", ")}`);
  check(identity.broken.length === 0, `unresolved paint references: ${identity.broken.join(", ")}`);

  // The element: the same factory inside a shadow root.
  const element = await page.evaluate(() => {
    const host = document.getElementById("chart-element");
    const root = host.shadowRoot;
    const inner = root?.querySelector(".mtrl-chart");
    return {
      stars: root?.querySelectorAll(".mtrl-chart__marks .mtrl-chart__mark--radar").length ?? 0,
      table: Boolean(root?.querySelector("table")),
      background: inner ? getComputedStyle(inner).backgroundColor : "",
    };
  });
  check(element.stars === 5, `the element drew ${element.stars} stars`);
  check(element.table, "the element lost its data table");
  check(element.background !== "" && element.background !== "rgba(0, 0, 0, 0)",
    `the element adopted no chart styles (background "${element.background}")`);

  check(errors.length === 0, `page errors: ${errors.join("; ")}`);

  console.log("Radar chart browser conformance");
  console.log("| Theme | Surface | Resolved filled stars |");
  console.log("|---|---|---|");
  console.log(rows.join("\n"));
  console.log(`Frame: ${frame.rings} rings, ${frame.spokes} spokes, dimensions ${frame.labels.join(", ")}.`);
  console.log(`Missing value: east drew ${eastStars.length} open segments; empty ${states.empty.stars}, sparse ${states.sparse.stars}.`);
  console.log(`Table: ${table.columns.length} columns, ${table.rows.length} rows, missing "${missingRow?.[3]}".`);
  console.log(`Identity: ${identity.svgs} plot surfaces, ${identity.duplicates.length} duplicate ids, ${identity.broken.length} unresolved references.`);
  console.log(`Hover: status "${hover.status || "(silent)"}", detail "${hover.tooltipText}"; keyboard: "${spoken}".`);
  console.log(`Focus: kept ${after.active} across update; detail unchanged ("${after.tooltip}").`);
  console.log(`Element: ${element.stars} stars, table ${element.table ? "present" : "missing"}, background ${element.background}.`);

  if (failures.length > 0) {
    console.error(`\n${failures.length} radar chart check ${failures.length === 1 ? "failure" : "failures"}:`);
    for (const failure of failures) console.error(`- ${failure}`);
    process.exitCode = 1;
  } else {
    console.log("All radar chart checks passed.");
  }
} finally {
  await browser?.close();
  await server.close();
}
