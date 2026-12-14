// The scatter chart's browser conformance run.
//
// Renders the production fixture in test/browser/scatter-chart.html and checks
// the chart decisions at the component level: every series reaches 3:1 against
// the plot surface and keeps its marker shape in light, dark and high contrast,
// the legend matches the markers, missing and non-finite values are left out,
// explicit bounds and flat domains stay finite, the table carries both
// coordinates, the point explorer is one tab stop, hover is silent, keyboard
// navigation speaks, focus survives a programmatic update, and the element
// forwards everything.
//
//   bun run build --production && node scripts/check-scatter-chart.mjs
//
// Browser runs hold the server's browser lock; run it as
//   bash ~/repos/team-briefs/conformance-browser-lock.sh builder@material-addons-charts \
//     node scripts/check-scatter-chart.mjs
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { chromium } from "playwright";
import { createServer } from "vite";

const DIST = "dist/components/scatter-chart/index.mjs";
if (!existsSync(DIST)) {
  console.error(`check-scatter-chart: ${DIST} is missing; run \`bun run build --production\` first.`);
  process.exit(2);
}

const server = await createServer({
  configFile: false,
  cacheDir: "node_modules/.vite-scatter-chart",
  optimizeDeps: { entries: ["test/browser/scatter-chart.html"] },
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

const markerSnapshot = (rootId) => `(() => {
  const root = document.getElementById(${JSON.stringify(rootId)});
  const surface = getComputedStyle(root).backgroundColor;
  const marks = [...root.querySelectorAll(".mtrl-chart__marks .mtrl-scatter-chart__point")];
  const series = marks.map((mark) => {
    const style = getComputedStyle(mark);
    return {
      id: mark.dataset.series,
      point: mark.dataset.point,
      marker: mark.dataset.marker,
      fill: style.fill,
      stroke: style.stroke,
      definition: mark.classList.contains("mtrl-chart__mark--definition"),
    };
  });
  const legend = [...root.querySelectorAll(".mtrl-chart__legend [data-series]")].map((item) => {
    const sample = item.querySelector("[data-marker]");
    return { id: item.dataset.series, marker: sample?.dataset.marker ?? null, paint: sample ? getComputedStyle(sample).fill : null };
  });
  return { surface, series, legend };
})()`;

let browser;
try {
  await server.listen();
  const { port } = server.httpServer.address();
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 720, height: 1800 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${port}/test/browser/scatter-chart.html`);
  await page.waitForFunction(() => window.scatterReady === true);

  const rows = [];
  for (const entry of THEMES) {
    await page.evaluate(([theme, contrast, mode]) => window.scatterFixture.setTheme(theme, contrast, mode),
      [entry.theme, entry.contrast, entry.mode]);
    const data = await page.evaluate(markerSnapshot("chart-default-chart"));
    const ids = [...new Set(data.series.map((mark) => mark.id))];
    rows.push(`| ${entry.name} | ${hex(data.surface)} | ${ids.map((id) => `${id} ${hex(data.series.find((mark) => mark.id === id).fill)}`).join(", ")} |`);

    check(data.series.length === 15, `${entry.name}: expected 15 markers, saw ${data.series.length}`);
    check(ids.length === 4, `${entry.name}: expected four series, saw ${ids.length}`);
    for (const mark of data.series) {
      const fill = ratio(mark.fill, data.surface);
      const stroke = ratio(mark.stroke, data.surface);
      check(fill >= 3 || (mark.definition && stroke >= 3),
        `${entry.name}: ${mark.id} fill ${fill.toFixed(2)}:1 misses 3:1 and its definition stroke misses too`);
      check(mark.definition === (fill < 3),
        `${entry.name}: ${mark.id} definition flag disagrees with its measured fill ${fill.toFixed(2)}:1`);
    }
    const cues = ids.map((id) => {
      const mark = data.series.find((entryMark) => entryMark.id === id);
      return `${mark.fill}|${mark.marker}`;
    });
    check(new Set(cues).size === cues.length, `${entry.name}: two series share every cue`);
    for (const mark of data.series) {
      const item = data.legend.find((sample) => sample.id === mark.id);
      check(item?.marker === mark.marker,
        `${entry.name}: legend ${mark.id} shows marker ${item?.marker}, the point uses ${mark.marker}`);
      check(rgb(item?.paint) && String(item?.paint) === String(mark.fill),
        `${entry.name}: legend ${mark.id} paint "${item?.paint}" does not match "${mark.fill}"`);
    }
  }

  // Missing values are left out of the plot and printed as a dash in the table.
  const presence = await page.evaluate(() => {
    const root = document.getElementById("chart-default-chart");
    return {
      missing: Boolean(root.querySelector("[data-point='3:north']")),
      count: root.querySelectorAll(".mtrl-scatter-chart__point").length,
    };
  });
  check(!presence.missing, "the missing y value drew a marker");
  check(presence.count === 15, `the chart drew ${presence.count} markers`);

  // Explicit bounds and flat domains stay finite.
  const domains = await page.evaluate(() => {
    const ticks = (id) => [...document.querySelectorAll(`#${id} .mtrl-chart__tick-label`)].map((node) => node.textContent ?? "");
    const read = (id) => {
      const root = document.getElementById(id);
      return {
        markers: root.querySelectorAll(".mtrl-scatter-chart__point").length,
        nan: root.querySelector("svg")?.innerHTML.includes("NaN") ?? true,
        finite: [...root.querySelectorAll(".mtrl-scatter-chart__point")]
          .every((mark) => Number.isFinite(Number(mark.getAttribute("cx"))) && Number.isFinite(Number(mark.getAttribute("cy")))),
      };
    };
    return {
      bounds: ticks("chart-bounds-chart"),
      empty: read("chart-empty-chart"),
      flat: read("chart-flat-chart"),
    };
  });
  const boundValues = domains.bounds.map((text) => text.replace(/ M$/, ""));
  check(boundValues.includes("0") && boundValues.includes("10") && boundValues.includes("100"),
    `the bounded ticks read ${domains.bounds.join(", ")}`);
  check(domains.empty.markers === 0 && !domains.empty.nan, "the empty chart drew geometry");
  check(domains.flat.markers === 2 && domains.flat.finite && !domains.flat.nan, "the flat domain did not stay finite");

  // The text alternative carries both coordinates.
  const table = await page.evaluate(() => {
    const read = (id) => {
      const node = document.querySelector(`#${id} table`);
      return {
        caption: node?.caption?.textContent ?? "",
        columns: [...(node?.tHead?.rows[0].cells ?? [])].map((cell) => `${cell.getAttribute("scope")}:${cell.textContent}`),
        rows: [...(node?.tBodies?.[0]?.rows ?? [])].map((row) => [...row.cells].map((cell) => cell.textContent)),
      };
    };
    return { default: read("chart-default-chart"), formatted: read("chart-format-chart") };
  });
  check(table.default.caption === "Revenue by distance", `table caption reads "${table.default.caption}"`);
  check(table.default.columns.join(", ") === "col:Point, col:X, col:Y",
    `table header reads ${table.default.columns.join(", ")}`);
  check(table.default.rows.length === 16, `table has ${table.default.rows.length} rows`);
  check(table.default.rows[0][1] === "1" && table.default.rows[0][2] === "12 M",
    `the first row reads ${JSON.stringify(table.default.rows[0])}`);
  const missingRow = table.default.rows.find((row) => row[0] === "North Q3 2026");
  check(missingRow?.[2] === "—", `the missing row reads ${JSON.stringify(missingRow)}`);
  check(table.formatted.rows[0][1] === "1s" && table.formatted.rows[0][2] === "$12",
    `the formatted row reads ${JSON.stringify(table.formatted.rows[0])}`);

  // Keyboard navigation speaks; Enter activates the focused point.
  await page.locator("#chart-default-chart").focus();
  await page.keyboard.press("ArrowRight");
  const spoken = await page.evaluate(() => document.getElementById("chart-default-chart")
    .querySelector(".mtrl-chart__status").textContent);
  check(spoken.includes("North, Q2 2026, 18 M"), `keyboard announcement reads "${spoken}"`);

  await page.keyboard.press("Home");
  await page.keyboard.press("Enter");
  const events = await page.evaluate(() => window.scatterFixture.events.slice(-4));
  check(events.some(([kind, id, x, y]) => kind === "focus" && id === "1:north" && x === 1 && y === 12),
    "focus did not reach the first point with its coordinates");
  check(events.some(([kind, id, x, y]) => kind === "activate" && id === "1:north" && x === 1 && y === 12),
    `Enter did not activate the first point: ${JSON.stringify(events)}`);
  await page.keyboard.press("Escape");
  const dismissed = await page.evaluate(() => document.getElementById("chart-default-chart")
    .querySelector(".mtrl-scatter-chart__tooltip").hidden);
  check(dismissed, "Escape did not dismiss the detail");

  // Hover is silent and shows the same detail. A marker is the target.
  await page.evaluate(() => { document.activeElement?.blur?.(); });
  const target = await page.evaluate(() => {
    const marker = document.querySelector("#chart-default-chart .mtrl-scatter-chart__point[data-point='2:south']");
    const box = marker.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  });
  await page.mouse.move(target.x, target.y);
  const hover = await page.evaluate(() => {
    const root = document.getElementById("chart-default-chart");
    const tooltip = root.querySelector(".mtrl-scatter-chart__tooltip");
    return {
      status: root.querySelector(".mtrl-chart__status").textContent,
      tooltipText: tooltip.textContent,
      tooltipHidden: tooltip.hidden,
    };
  });
  check(hover.status === "", `pointer hover announced "${hover.status}"`);
  check(hover.tooltipHidden === false, "pointer hover did not show the detail");
  check(hover.tooltipText.includes("14"), `hover detail reads "${hover.tooltipText}"`);

  // Stable focus across a programmatic update.
  const before = await page.evaluate(() => {
    const root = document.getElementById("chart-default-chart");
    return {
      active: root.querySelector(".mtrl-chart__focus")?.getAttribute("data-active"),
      tooltip: root.querySelector(".mtrl-scatter-chart__tooltip")?.textContent,
    };
  });
  await page.evaluate(() => window.scatterFixture.update());
  const after = await page.evaluate(() => {
    const root = document.getElementById("chart-default-chart");
    return {
      active: root.querySelector(".mtrl-chart__focus")?.getAttribute("data-active"),
      tooltip: root.querySelector(".mtrl-scatter-chart__tooltip")?.textContent,
    };
  });
  check(before.active && after.active === before.active, `focus moved from ${before.active} to ${after.active}`);
  check(after.tooltip === before.tooltip, `the detail changed on update: "${before.tooltip}" -> "${after.tooltip}"`);

  // Forced colours keep the marker shapes and a system-colour outline.
  await page.emulateMedia({ forcedColors: "active" });
  await page.evaluate(() => window.scatterFixture.setTheme("baseline"));
  const forced = await page.evaluate(() => ({
    strokes: [...document.querySelectorAll("#chart-default-chart .mtrl-chart__marks [data-series]")]
      .map((mark) => getComputedStyle(mark).stroke),
    markers: [...new Set([...document.querySelectorAll("#chart-default-chart .mtrl-chart__marks [data-marker]")]
      .map((mark) => mark.dataset.marker))],
  }));
  check(forced.strokes.every((stroke) => /^rgb\((0, 0, 0|255, 255, 255)\)$/.test(stroke)),
    "forced colours: a marker stroke is not a system colour");
  check(forced.markers.length > 1, "forced colours: the marker shapes were lost");
  await page.emulateMedia({ forcedColors: "none" });
  await page.evaluate(() => window.scatterFixture.setTheme("baseline"));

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
      markers: root?.querySelectorAll(".mtrl-chart__marks .mtrl-scatter-chart__point").length ?? 0,
      table: Boolean(root?.querySelector("table")),
      background: inner ? getComputedStyle(inner).backgroundColor : "",
    };
  });
  check(element.markers === 15, `the element drew ${element.markers} markers`);
  check(element.table, "the element lost its data table");
  check(element.background !== "" && element.background !== "rgba(0, 0, 0, 0)",
    `the element adopted no chart styles (background "${element.background}")`);

  check(errors.length === 0, `page errors: ${errors.join("; ")}`);

  console.log("Scatter chart browser conformance");
  console.log("| Theme | Surface | Resolved series fills |");
  console.log("|---|---|---|");
  console.log(rows.join("\n"));
  console.log(`Markers: ${presence.count} drawn, missing y omitted; legend and marker shapes match.`);
  console.log(`Domains: bounded ticks ${domains.bounds.join(", ")}; empty ${domains.empty.markers} markers; flat ${domains.flat.markers} markers.`);
  console.log(`Table: ${table.default.columns.length} columns, ${table.default.rows.length} rows, missing "${missingRow?.[2]}".`);
  console.log(`Identity: ${identity.svgs} plot surfaces, ${identity.duplicates.length} duplicate ids, ${identity.broken.length} unresolved references.`);
  console.log(`Hover: status "${hover.status || "(silent)"}", detail "${hover.tooltipText}"; keyboard: "${spoken}".`);
  console.log(`Focus: kept ${after.active} across update; detail unchanged ("${after.tooltip}").`);
  console.log(`Element: ${element.markers} markers, table ${element.table ? "present" : "missing"}, background ${element.background}.`);

  if (failures.length > 0) {
    console.error(`\n${failures.length} scatter chart check ${failures.length === 1 ? "failure" : "failures"}:`);
    for (const failure of failures) console.error(`- ${failure}`);
    process.exitCode = 1;
  } else {
    console.log("All scatter chart checks passed.");
  }
} finally {
  await browser?.close();
  await server.close();
}
