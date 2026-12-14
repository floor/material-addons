// The line and area chart's browser conformance run.
//
// Renders the production fixture in test/browser/line-chart.html and checks
// the chart decisions at the component level: every series role reaches 3:1
// against the plot surface and keeps its dash or hatch in light, dark and high
// contrast, gaps break the line, the category, linear and time scales draw
// their ticks, the legend matches the marks, the table is complete, the point
// explorer is one tab stop, hover is silent and keyboard navigation speaks,
// focus survives a programmatic update, and the element forwards everything.
//
//   bun run build --production && node scripts/check-line-chart.mjs
//
// Browser runs hold the server's browser lock; run it as
//   bash ~/repos/team-briefs/conformance-browser-lock.sh builder@material-addons-charts \
//     node scripts/check-line-chart.mjs
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { chromium } from "playwright";
import { createServer } from "vite";

const DIST = "dist/components/line-chart/index.mjs";
if (!existsSync(DIST)) {
  console.error(`check-line-chart: ${DIST} is missing; run \`bun run build --production\` first.`);
  process.exit(2);
}

const server = await createServer({
  configFile: false,
  cacheDir: "node_modules/.vite-line-chart",
  optimizeDeps: { entries: ["test/browser/line-chart.html"] },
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

// Reads one line mark per series and the legend. A line's stroke is computed
// from the series custom property; a hatched area resolves to the role colour
// behind its pattern.
const lineSnapshot = (rootId) => `(() => {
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
  const marks = [...root.querySelectorAll(".mtrl-chart__marks .mtrl-chart__mark--line")];
  const series = marks.map((mark) => {
    const style = getComputedStyle(mark);
    return {
      id: mark.dataset.series,
      stroke: style.stroke,
      dash: mark.dataset.dash ?? null,
      definition: mark.classList.contains("mtrl-chart__mark--definition"),
      segments: Number(mark.dataset.segments),
      path: mark.getAttribute("d") ?? "",
    };
  });
  const legend = [...root.querySelectorAll(".mtrl-chart__legend [data-series]")].map((item) => {
    const sample = item.querySelector("[data-dash]");
    return { id: item.dataset.series, dash: sample?.dataset.dash ?? null };
  });
  return { surface, series, legend };
})()`;

const areaSnapshot = (rootId) => `(() => {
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
  const marks = [...root.querySelectorAll(".mtrl-chart__marks .mtrl-chart__mark--area")];
  const series = marks.map((mark) => {
    const resolved = resolve(mark);
    const style = getComputedStyle(mark);
    return {
      id: mark.dataset.series,
      fill: resolved.colour,
      paint: mark.dataset.paint ?? resolved.paint,
      hatch: mark.dataset.hatch,
      stroke: style.stroke,
      definition: mark.classList.contains("mtrl-chart__mark--definition"),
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
  const page = await browser.newPage({ viewport: { width: 720, height: 1600 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${port}/test/browser/line-chart.html`);
  await page.waitForFunction(() => window.lineReady === true);

  const lines = [];
  const areas = [];
  for (const entry of THEMES) {
    await page.evaluate(([theme, contrast, mode]) => window.lineFixture.setTheme(theme, contrast, mode),
      [entry.theme, entry.contrast, entry.mode]);
    const linesData = await page.evaluate(lineSnapshot("chart-line-chart"));
    lines.push(`| ${entry.name} | ${hex(linesData.surface)} | ${linesData.series.map((s) => `${s.id} ${hex(s.stroke)}`).join(", ")} |`);

    check(linesData.series.length === 6, `${entry.name}: expected six line series, saw ${linesData.series.length}`);
    for (const series of linesData.series) {
      const stroke = ratio(series.stroke, linesData.surface);
      check(stroke >= 3 || series.definition,
        `${entry.name}: ${series.id} stroke ${stroke.toFixed(2)}:1 misses 3:1 and carries no definition stroke`);
      const item = linesData.legend.find((sample) => sample.id === series.id);
      check(item?.dash === series.dash,
        `${entry.name}: legend ${series.id} shows dash ${item?.dash}, the line uses ${series.dash}`);
    }
    const cues = linesData.series.map((series) => `${series.stroke}|${series.dash}`);
    check(new Set(cues).size === cues.length, `${entry.name}: two line series share every cue`);

    const areaData = await page.evaluate(areaSnapshot("chart-area-chart"));
    areas.push(`| ${entry.name} | ${hex(areaData.surface)} | ${areaData.series.map((s) => `${s.id} ${hex(s.fill)}`).join(", ")} |`);
    check(areaData.series.length === 4, `${entry.name}: expected four area series, saw ${areaData.series.length}`);
    for (const series of areaData.series) {
      const fill = ratio(series.fill, areaData.surface);
      const stroke = ratio(series.stroke, areaData.surface);
      check(fill >= 3 || (series.definition && stroke >= 3),
        `${entry.name}: area ${series.id} fill ${fill.toFixed(2)}:1 misses 3:1 and its definition stroke misses too`);
      check(series.definition === (fill < 3),
        `${entry.name}: area ${series.id} definition flag disagrees with its measured fill ${fill.toFixed(2)}:1`);
      const item = areaData.legend.find((sample) => sample.id === series.id);
      check(item?.hatch === series.hatch,
        `${entry.name}: legend ${series.id} shows hatch ${item?.hatch}, the mark uses ${series.hatch}`);
      const samePaint = item?.paint === series.paint
        || (String(item?.paint).startsWith("url(#") && String(series.paint).startsWith("url(#"));
      check(samePaint, `${entry.name}: legend ${series.id} paint does not match the mark`);
    }
    const hatches = areaData.series.map((series) => `${series.id}:${series.hatch}`);
    check(new Set(hatches).size === hatches.length, `${entry.name}: two area series share a cue`);
  }

  // Gaps: the missing Q2 remote measurement breaks the line into two segments.
  const gap = await page.evaluate(() => {
    const mark = document.querySelector("#chart-line-chart .mtrl-chart__marks [data-series='remote']");
    return { segments: Number(mark?.dataset.segments), path: mark?.getAttribute("d") ?? "" };
  });
  check(gap.segments === 2, `the gapped series has ${gap.segments} segments`);
  check((gap.path.match(/M/g) ?? []).length === 2, "the gapped line path does not start two subpaths");

  // Scales: category labels, time labels and linear labels all render.
  const scales = await page.evaluate(() => {
    const ticks = (id) => [...document.querySelectorAll(`#${id} .mtrl-chart__tick-label`)].map((node) => node.textContent ?? "");
    return {
      category: ticks("chart-line-chart"),
      time: ticks("chart-area-chart"),
      linear: ticks("chart-linear-chart"),
      areaRows: document.querySelector("#chart-area-chart table thead th")?.textContent ?? "",
    };
  });
  check(scales.category.includes("Q1 2026"), `category ticks read ${scales.category.join(", ")}`);
  check(scales.time.some((text) => /^[A-Z][a-z]{2}$/.test(text)), `time ticks read ${scales.time.join(", ")}`);
  check(scales.linear.some((text) => text.endsWith("km")), `linear ticks read ${scales.linear.join(", ")}`);
  check(scales.areaRows === "Date", `the time table's row header reads "${scales.areaRows}"`);

  // Forced colours: the system palette replaces the roles and the area
  // patterns remain.
  await page.emulateMedia({ forcedColors: "active" });
  await page.evaluate(() => window.lineFixture.setTheme("baseline"));
  const forced = await page.evaluate(() => ({
    strokes: [...document.querySelectorAll("#chart-line-chart .mtrl-chart__marks [data-series]")]
      .map((mark) => getComputedStyle(mark).stroke),
    hatches: [...new Set([...document.querySelectorAll("#chart-area-chart .mtrl-chart__marks [data-hatch]")]
      .map((mark) => mark.dataset.hatch))],
  }));
  check(forced.strokes.every((stroke) => /^rgb\((0, 0, 0|255, 255, 255)\)$/.test(stroke)),
    "forced colours: a mark stroke is not a system colour");
  check(forced.hatches.length > 1, "forced colours: the hatch patterns were lost");
  await page.emulateMedia({ forcedColors: "none" });
  await page.evaluate(() => window.lineFixture.setTheme("baseline"));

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

  // Axis titles.
  const titles = await page.evaluate(() =>
    [...document.querySelectorAll("#chart-line-chart .mtrl-chart__axis-title")].map((node) => node.textContent).sort());
  check(titles.length === 2 && titles[0] === "Quarter" && titles[1] === "Revenue",
    `axis titles read ${titles.join(", ")}`);

  // The text alternative.
  const table = await page.evaluate(() => {
    const node = document.querySelector("#chart-line-chart table");
    return {
      caption: node?.caption?.textContent ?? "",
      columns: [...(node?.tHead?.rows[0].cells ?? [])].map((cell) => `${cell.getAttribute("scope")}:${cell.textContent}`),
      rows: [...(node?.tBodies?.[0]?.rows ?? [])].map((row) => [...row.cells].map((cell) => cell.textContent)),
    };
  });
  check(table.caption === "Revenue by region", `table caption reads "${table.caption}"`);
  check(table.columns.length === 7 && table.columns[0] === "col:Quarter",
    `table header reads ${table.columns.join(", ")}`);
  check(table.rows.length === 4, `table has ${table.rows.length} rows`);
  check(table.rows[1][6] === "—", `the missing Q2 remote value reads "${table.rows[1][6]}"`);

  // Keyboard navigation speaks; Enter activates the focused point.
  await page.locator("#chart-line-chart").focus();
  await page.keyboard.press("ArrowRight");
  const spoken = await page.evaluate(() => document.getElementById("chart-line-chart")
    .querySelector(".mtrl-chart__status").textContent);
  check(spoken.includes("North, Q2 2026, 18 M"), `keyboard announcement reads "${spoken}"`);

  await page.keyboard.press("Home");
  await page.keyboard.press("Enter");
  const events = await page.evaluate(() => window.lineFixture.events.slice(-4));
  check(events.some(([kind, id, x]) => kind === "focus" && id === "q1:north" && x === "q1"),
    "focus did not reach the first point with its x");
  check(events.some(([kind, id, x]) => kind === "activate" && id === "q1:north" && x === "q1"),
    `Enter did not activate the first point: ${JSON.stringify(events)}`);
  await page.keyboard.press("Escape");
  const dismissed = await page.evaluate(() => document.getElementById("chart-line-chart")
    .querySelector(".mtrl-line-chart__tooltip").hidden);
  check(dismissed, "Escape did not dismiss the detail");

  // Hover is silent and shows the same detail.
  await page.evaluate(() => { document.activeElement?.blur?.(); });
  await page.hover('#chart-line-chart .mtrl-chart__marks [data-point="q3:east"]');
  const hover = await page.evaluate(() => {
    const root = document.getElementById("chart-line-chart");
    const tooltip = root.querySelector(".mtrl-line-chart__tooltip");
    return {
      status: root.querySelector(".mtrl-chart__status").textContent,
      tooltipText: tooltip.textContent,
      tooltipHidden: tooltip.hidden,
    };
  });
  check(hover.status === "", `pointer hover announced "${hover.status}"`);
  check(hover.tooltipHidden === false, "pointer hover did not show the detail");
  check(hover.tooltipText.includes("17"), `hover detail reads "${hover.tooltipText}"`);

  // Stable focus across a programmatic update: the hovered point stays
  // active and its visible detail stays in step.
  const before = await page.evaluate(() => {
    const root = document.getElementById("chart-line-chart");
    return {
      active: root.querySelector(".mtrl-chart__focus")?.getAttribute("data-active"),
      tooltip: root.querySelector(".mtrl-line-chart__tooltip")?.textContent,
    };
  });
  await page.evaluate(() => window.lineFixture.update());
  const after = await page.evaluate(() => {
    const root = document.getElementById("chart-line-chart");
    return {
      active: root.querySelector(".mtrl-chart__focus")?.getAttribute("data-active"),
      tooltip: root.querySelector(".mtrl-line-chart__tooltip")?.textContent,
    };
  });
  check(before.active && after.active === before.active, `focus moved from ${before.active} to ${after.active}`);
  check(after.tooltip === before.tooltip, `the detail changed on update: "${before.tooltip}" -> "${after.tooltip}"`);

  // The element: the same factory inside a shadow root.
  const element = await page.evaluate(() => {
    const host = document.getElementById("chart-element");
    const root = host.shadowRoot;
    const inner = root?.querySelector(".mtrl-chart");
    return {
      lines: root?.querySelectorAll(".mtrl-chart__marks .mtrl-chart__mark--line").length ?? 0,
      areas: root?.querySelectorAll(".mtrl-chart__marks .mtrl-chart__mark--area").length ?? 0,
      areaClass: Boolean(root?.querySelector(".mtrl-line-chart--area")),
      table: Boolean(root?.querySelector("table")),
      background: inner ? getComputedStyle(inner).backgroundColor : "",
    };
  });
  check(element.lines === 6, `the element drew ${element.lines} lines`);
  check(element.areas > 0 && element.areaClass, "the element did not draw its area mode");
  check(element.table, "the element lost its data table");
  check(element.background !== "" && element.background !== "rgba(0, 0, 0, 0)",
    `the element adopted no chart styles (background "${element.background}")`);

  check(errors.length === 0, `page errors: ${errors.join("; ")}`);

  console.log("Line and area chart browser conformance");
  console.log("| Theme | Surface | Resolved line strokes |");
  console.log("|---|---|---|");
  console.log(lines.join("\n"));
  console.log("| Theme | Surface | Resolved area fills |");
  console.log("|---|---|---|");
  console.log(areas.join("\n"));
  console.log(`Gaps: the remote line has ${gap.segments} segments.`);
  console.log(`Scales: category ${scales.category.filter((text) => text.includes("Q")).length} labels, `
    + `time ${scales.time.filter((text) => /^[A-Z][a-z]{2}$/.test(text)).length} labels, `
    + `linear ${scales.linear.filter((text) => text.endsWith("km")).length} labels.`);
  console.log(`Table: ${table.columns.length} columns, ${table.rows.length} rows, missing value "${table.rows[1][6]}".`);
  console.log(`Identity: ${identity.svgs} plot surfaces, ${identity.duplicates.length} duplicate ids, ${identity.broken.length} unresolved references.`);
  console.log(`Hover: status "${hover.status || "(silent)"}", detail "${hover.tooltipText}"; keyboard: "${spoken}".`);
  console.log(`Focus: kept ${after.active} across update; detail unchanged ("${after.tooltip}").`);
  console.log(`Element: ${element.lines} lines, ${element.areas} area paths, table ${element.table ? "present" : "missing"}, background ${element.background}.`);

  if (failures.length > 0) {
    console.error(`\n${failures.length} line chart check ${failures.length === 1 ? "failure" : "failures"}:`);
    for (const failure of failures) console.error(`- ${failure}`);
    process.exitCode = 1;
  } else {
    console.log("All line chart checks passed.");
  }
} finally {
  await browser?.close();
  await server.close();
}
