// The bar chart's browser conformance run.
//
// Renders the production fixture in test/browser/bar-chart.html and checks the
// chart decisions at the component level: every series role slot reaches 3:1
// against the plot surface and its neighbours in light, dark and high
// contrast, the pattern fallback keeps series distinct, the legend matches the
// marks, the table is complete, the point explorer is one tab stop, hover is
// silent and keyboard navigation speaks.
//
//   bun run build --production && node scripts/check-bar-chart.mjs
//
// Browser runs hold the server's browser lock; run it as
//   bash ~/repos/team-briefs/conformance-browser-lock.sh builder@material-addons-charts \
//     node scripts/check-bar-chart.mjs
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { chromium } from "playwright";
import { createServer } from "vite";

const DIST = "dist/components/bar-chart/index.mjs";
if (!existsSync(DIST)) {
  console.error(`check-bar-chart: ${DIST} is missing; run \`bun run build --production\` first.`);
  process.exit(2);
}

const server = await createServer({
  configFile: false,
  cacheDir: "node_modules/.vite-bar-chart",
  optimizeDeps: { entries: ["test/browser/bar-chart.html"] },
  server: { host: "127.0.0.1", port: 0, hmr: false },
});

// An independent colour implementation: the page's own maths is not trusted
// to prove itself.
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

// Reads the first mark per series and the legend, resolving a hatched fill to
// the role colour behind its pattern.
const snapshot = (rootId) => `(() => {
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
  const marks = [...root.querySelectorAll(".mtrl-chart__marks [data-series]")];
  const seen = new Map();
  for (const mark of marks) if (!seen.has(mark.dataset.series)) seen.set(mark.dataset.series, mark);
  const series = [...seen.entries()].map(([id, mark]) => {
    const { colour } = resolve(mark);
    const style = getComputedStyle(mark);
    return {
      id,
      fill: colour,
      paint: mark.dataset.paint ?? null,
      stroke: style.stroke,
      definition: mark.classList.contains("mtrl-chart__mark--definition"),
      hatch: mark.dataset.hatch,
    };
  });
  const legend = [...root.querySelectorAll(".mtrl-chart__legend [data-series]")].map((item) => {
    const sample = item.querySelector("rect[data-paint]");
    return { id: item.dataset.series, hatch: sample?.dataset.hatch ?? null, paint: sample?.dataset.paint ?? null };
  });
  return { surface, series, legend, marks: marks.length };
})()`;

let browser;
try {
  await server.listen();
  const { port } = server.httpServer.address();
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 720, height: 1400 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${port}/test/browser/bar-chart.html`);
  await page.waitForFunction(() => window.barReady === true);

  const rows = [];
  for (const entry of THEMES) {
    await page.evaluate(([theme, contrast, mode]) => window.barFixture.setTheme(theme, contrast, mode),
      [entry.theme, entry.contrast, entry.mode]);
    const data = await page.evaluate(snapshot("chart-grouped-chart"));
    rows.push(`| ${entry.name} | ${hex(data.surface)} | ${data.series.map((s) => `${s.id} ${hex(s.fill)}`).join(", ")} |`);

    check(data.marks === 23, `${entry.name}: expected 23 drawn bars, saw ${data.marks}`);
    check(data.series.length === 6, `${entry.name}: expected six series, saw ${data.series.length}`);
    data.series.forEach((series, at) => {
      const fill = ratio(series.fill, data.surface);
      const stroke = ratio(series.stroke, data.surface);
      check(fill >= 3 || (series.definition && stroke >= 3),
        `${entry.name}: ${series.id} fill ${fill.toFixed(2)}:1 misses 3:1 and its definition stroke misses too`);
      check(series.definition === (fill < 3),
        `${entry.name}: ${series.id} definition flag disagrees with its measured fill ${fill.toFixed(2)}:1`);
      check(series.hatch === ["none", "none", "none", "diagonal", "diagonal", "diagonal"][at],
        `${entry.name}: ${series.id} hatch ${series.hatch} breaks the cycle`);
      const neighbour = data.series[at + 1];
      if (neighbour) {
        const gapSeparates = fill >= 3 && ratio(neighbour.fill, data.surface) >= 3;
        check(gapSeparates || ratio(series.stroke, neighbour.fill) >= 3,
          `${entry.name}: ${series.id} and ${neighbour.id} are not separated at 3:1`);
      }
    });
    const keys = data.series.map((series) => `${series.id}:${series.hatch}`);
    check(new Set(keys).size === keys.length, `${entry.name}: two series share a cue`);
    for (const series of data.series) {
      const item = data.legend.find((entry) => entry.id === series.id);
      check(item?.hatch === series.hatch,
        `${entry.name}: legend ${series.id} shows hatch ${item?.hatch}, the mark uses ${series.hatch}`);
      const samePaint = item?.paint === series.paint
        || (String(item?.paint).startsWith("url(#") && String(series.paint).startsWith("url(#"));
      check(samePaint, `${entry.name}: legend ${series.id} paint does not match the mark`);
    }
  }

  // Forced colours: the system palette replaces the roles and the marks keep
  // their outline and patterns.
  await page.emulateMedia({ forcedColors: "active" });
  await page.evaluate(() => window.barFixture.setTheme("baseline"));
  const forced = await page.evaluate(() => ({
    strokes: [...document.querySelectorAll("#chart-grouped-chart .mtrl-chart__marks [data-series]")]
      .map((mark) => getComputedStyle(mark).stroke),
    hatches: [...new Set([...document.querySelectorAll("#chart-grouped-chart .mtrl-chart__marks [data-hatch]")]
      .map((mark) => mark.dataset.hatch))],
  }));
  check(forced.strokes.every((stroke) => /^rgb\((0, 0, 0|255, 255, 255)\)$/.test(stroke)),
    "forced colours: a mark stroke is not a system colour");
  check(forced.hatches.length > 1, "forced colours: the hatch patterns were lost");
  await page.emulateMedia({ forcedColors: "none" });
  await page.evaluate(() => window.barFixture.setTheme("baseline"));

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

  // Shapes: stacked bars share a column; horizontal bars set their modifier.
  const shapes = await page.evaluate(() => {
    const xs = [...document.querySelectorAll("#chart-stacked-chart .mtrl-chart__marks [data-point^='q1:']")]
      .map((mark) => Number(mark.getAttribute("x")));
    const horizontal = document.getElementById("chart-horizontal-chart");
    const bar = horizontal.querySelector(".mtrl-chart__marks [data-series]");
    return {
      stackedSameColumn: new Set(xs).size === 1,
      horizontalClass: horizontal.classList.contains("mtrl-bar-chart--horizontal"),
      horizontalWidth: Number(bar?.getAttribute("width")),
    };
  });
  check(shapes.stackedSameColumn, "stacked: the q1 segments do not share a column");
  check(shapes.horizontalClass, "horizontal: the orientation modifier is missing");
  check(shapes.horizontalWidth > 0, "horizontal: the first bar has no width");

  // The text alternative.
  const table = await page.evaluate(() => {
    const node = document.querySelector("#chart-grouped-chart table");
    return {
      caption: node?.caption?.textContent ?? "",
      columns: [...(node?.tHead?.rows[0].cells ?? [])].map((cell) => `${cell.getAttribute("scope")}:${cell.textContent}`),
      rows: [...(node?.tBodies?.[0]?.rows ?? [])].map((row) => [...row.cells].map((cell) => cell.textContent)),
    };
  });
  check(table.caption === "Revenue by region", `table caption reads "${table.caption}"`);
  check(table.columns.length === 7 && table.columns[0] === "col:Category",
    `table header reads ${table.columns.join(", ")}`);
  check(table.rows.length === 4, `table has ${table.rows.length} rows`);
  check(table.rows[1][6] === "—", `the missing Q2 remote value reads "${table.rows[1][6]}"`);

  // Hover is silent and shows the detail; keyboard navigation speaks.
  await page.evaluate(() => { document.activeElement?.blur?.(); });
  await page.hover('#chart-grouped-chart .mtrl-chart__marks [data-point="q3:east"]');
  const hover = await page.evaluate(() => {
    const root = document.getElementById("chart-grouped-chart");
    const tooltip = root.querySelector(".mtrl-bar-chart__tooltip");
    return {
      status: root.querySelector(".mtrl-chart__status").textContent,
      tooltipText: tooltip.textContent,
      tooltipHidden: tooltip.hidden,
    };
  });
  check(hover.status === "", `pointer hover announced "${hover.status}"`);
  check(hover.tooltipHidden === false, "pointer hover did not show the detail");
  check(hover.tooltipText.includes("17"), `hover detail reads "${hover.tooltipText}"`);

  await page.locator("#chart-grouped-chart").focus();
  await page.keyboard.press("ArrowRight");
  const spoken = await page.evaluate(() => document.getElementById("chart-grouped-chart")
    .querySelector(".mtrl-chart__status").textContent);
  check(spoken.includes("East, Q4 2026, 26 M"), `keyboard announcement reads "${spoken}"`);

  await page.keyboard.press("Home");
  await page.keyboard.press("Enter");
  const events = await page.evaluate(() => window.barFixture.events.slice(-4));
  check(events.some(([kind, id]) => kind === "focus" && id === "q1:north"), "focus did not reach the first point");
  check(events.some(([kind, id]) => kind === "activate" && id === "q1:north"),
    `Enter did not activate the first point: ${JSON.stringify(events)}`);
  await page.keyboard.press("Escape");
  const dismissed = await page.evaluate(() => document.getElementById("chart-grouped-chart")
    .querySelector(".mtrl-bar-chart__tooltip").hidden);
  check(dismissed, "Escape did not dismiss the detail");

  // The element: the same factory inside a shadow root.
  const element = await page.evaluate(() => {
    const host = document.getElementById("chart-element");
    const root = host.shadowRoot;
    const inner = root?.querySelector(".mtrl-chart");
    return {
      marks: root?.querySelectorAll(".mtrl-chart__marks [data-series]").length ?? 0,
      table: Boolean(root?.querySelector("table")),
      background: inner ? getComputedStyle(inner).backgroundColor : "",
    };
  });
  check(element.marks === 23, `the element drew ${element.marks} bars`);
  check(element.table, "the element lost its data table");
  check(element.background !== "" && element.background !== "rgba(0, 0, 0, 0)",
    `the element adopted no chart styles (background "${element.background}")`);

  check(errors.length === 0, `page errors: ${errors.join("; ")}`);

  console.log("Bar chart browser conformance");
  console.log("| Theme | Surface | Resolved series fills |");
  console.log("|---|---|---|");
  console.log(rows.join("\n"));
  console.log(`Table: ${table.columns.length} columns, ${table.rows.length} rows, missing value "${table.rows[1][6]}".`);
  console.log(`Identity: ${identity.svgs} plot surfaces, ${identity.duplicates.length} duplicate ids, ${identity.broken.length} unresolved references.`);
  console.log(`Hover: status "${hover.status || "(silent)"}", detail "${hover.tooltipText}"; keyboard: "${spoken}".`);
  console.log(`Element: ${element.marks} bars, table ${element.table ? "present" : "missing"}, background ${element.background}.`);

  if (failures.length > 0) {
    console.error(`\n${failures.length} bar chart check ${failures.length === 1 ? "failure" : "failures"}:`);
    for (const failure of failures) console.error(`- ${failure}`);
    process.exitCode = 1;
  } else {
    console.log("All bar chart checks passed.");
  }
} finally {
  await browser?.close();
  await server.close();
}
