// The shared chart core's browser conformance run.
//
// Renders the production fixture in test/browser/charts.html and checks the
// decisions the brief names: every series role slot reaches 3:1 against the
// plot surface and its adjacent mark in light, dark and high contrast, the
// pattern fallback keeps series distinct, the legend sample matches the mark,
// the native table is complete, and the point explorer is one tab stop that
// moves in data order.
//
//   bun run build --production && node scripts/check-charts.mjs
//
// Browser runs hold the server's browser lock; run it as
//   bash ~/repos/team-briefs/conformance-browser-lock.sh builder@material-addons-charts \
//     node scripts/check-charts.mjs
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { chromium } from "playwright";
import { createServer } from "vite";

const DIST = "dist/components/chart/index.mjs";
if (!existsSync(DIST)) {
  console.error(`check-charts: ${DIST} is missing; run \`bun run build --production\` first.`);
  process.exit(2);
}

const server = await createServer({
  configFile: false,
  cacheDir: "node_modules/.vite-charts",
  optimizeDeps: { entries: ["test/browser/charts.html"] },
  server: { host: "127.0.0.1", port: 0, hmr: false },
});

// An independent colour implementation: the fixture's own maths is not trusted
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

let browser;
try {
  await server.listen();
  const { port } = server.httpServer.address();
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 720, height: 900 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${port}/test/browser/charts.html`);
  await page.waitForFunction(() => window.chartReady === true);

  const rows = [];
  for (const entry of THEMES) {
    const data = await page.evaluate(
      ([theme, contrast, mode]) => window.chartFixture.setTheme(theme, contrast, mode),
      [entry.theme, entry.contrast, entry.mode],
    );
    const surface = data[0].surface;
    rows.push(`| ${entry.name} | ${hex(surface)} | ${data.map((series) => `${series.id} ${hex(series.fill)}`).join(", ")} |`);

    check(data.length === 6, `${entry.name}: expected six series, saw ${data.length}`);

    data.forEach((series, at) => {
      const fill = ratio(series.fill, surface);
      const stroke = ratio(series.stroke, surface);
      // The role colour itself, or the on-surface definition stroke when the
      // role misses the threshold.
      check(fill >= 3 || (series.definition && stroke >= 3),
        `${entry.name}: ${series.id} fill ${fill.toFixed(2)}:1 misses 3:1 and its definition stroke ${stroke.toFixed(2)}:1 does not carry it`);
      check(series.slot === at % 3 && series.cycle === Math.floor(at / 3),
        `${entry.name}: ${series.id} took slot ${series.slot} cycle ${series.cycle}`);
      check(series.definition === (fill < 3),
        `${entry.name}: ${series.id} definition flag ${series.definition} disagrees with its measured fill ${fill.toFixed(2)}:1`);
      // Adjacent marks: a stroke of the surface separates any two fills that
      // each clear 3:1 against it; otherwise the definition stroke has to
      // read against both marks it sits between.
      const neighbour = data[at + 1];
      if (neighbour) {
        const gapSeparates = fill >= 3 && ratio(neighbour.fill, surface) >= 3;
        const strokeSeparates = ratio(series.stroke, neighbour.fill) >= 3;
        check(gapSeparates || strokeSeparates,
          `${entry.name}: ${series.id} and ${neighbour.id} are not separated at 3:1`);
        check(
          series.slot !== neighbour.slot || series.hatch !== neighbour.hatch || series.dash !== neighbour.dash,
          `${entry.name}: ${series.id} and ${neighbour.id} share every cue`,
        );
      }
    });

    // The pattern fallback: six slots over two cycles all stay distinct.
    const keys = data.map((series) => `${series.slot}:${series.hatch}:${series.dash}:${series.marker}`);
    check(new Set(keys).size === keys.length, `${entry.name}: two series share slot, hatch, dash and marker`);
    check(data.map((series) => series.hatch).join(",") === "none,none,none,diagonal,diagonal,diagonal",
      `${entry.name}: hatch fallback is not the cycle pattern`);
    check(data.map((series) => series.dash).join(",") === "solid,solid,solid,6 3,6 3,6 3",
      `${entry.name}: line dash fallback is not the cycle pattern`);
    check(data.map((series) => series.marker).join(",") === "circle,circle,circle,square,square,square",
      `${entry.name}: marker fallback is not the cycle pattern`);

    // The legend sample matches the mark it names.
    const legend = await page.evaluate(() => [...document.querySelectorAll("#chart-legend [data-series]")].map((item) => ({
      id: item.dataset.series,
      hatch: item.querySelector("[data-hatch]")?.dataset.hatch,
    })));
    check(legend.length === 6, `${entry.name}: legend has ${legend.length} items`);
    for (const series of data) {
      const item = legend.find((entry) => entry.id === series.id);
      check(item?.hatch === series.hatch,
        `${entry.name}: legend sample for ${series.id} shows ${item?.hatch}, the mark uses ${series.hatch}`);
    }
  }

  // Forced colours: the system palette replaces every role, and the marks keep
  // an outline and their patterns.
  await page.emulateMedia({ forcedColors: "active" });
  const forced = await page.evaluate(() => {
    window.chartFixture.setTheme("baseline");
    const root = window.chartFixture.root();
    return {
      data: window.chartFixture.data(),
      focus: getComputedStyle(root.querySelector(".mtrl-chart__focus")).stroke,
      hatches: [...root.querySelectorAll(".mtrl-chart__marks [data-hatch]")].map((node) => node.dataset.hatch),
    };
  });
  check(forced.data.every((series) => /^rgb\((0, 0, 0|255, 255, 255)\)$/.test(series.stroke)),
    "forced colours: a definition stroke is not a system colour");
  check(new Set(forced.hatches).size > 1, "forced colours: the hatch patterns were lost");
  await page.emulateMedia({ forcedColors: "none" });

  await page.evaluate(() => window.chartFixture.setTheme("baseline"));

  // Two charts with matching series ids must still produce unique ids, and
  // every url(#…) reference must resolve to a definition in its own <svg>.
  const identity = await page.evaluate(() => {
    const ids = [...document.querySelectorAll("[id]")].map((node) => node.id);
    const duplicates = ids.filter((id, at) => ids.indexOf(id) !== at);
    const broken = [];
    for (const svg of document.querySelectorAll("svg")) {
      for (const node of svg.querySelectorAll("[fill^='url('], [stroke^='url(']")) {
        for (const attr of ["fill", "stroke"]) {
          const value = node.getAttribute(attr) ?? "";
          if (!value.startsWith("url(#")) continue;
          const target = svg.querySelector(`#${value.slice(5, -1)}`);
          if (!target) broken.push(`${node.getAttribute("data-series") ?? "?"} ${attr} -> ${value}`);
        }
      }
    }
    return {
      duplicates,
      broken,
      patterns: document.querySelectorAll("pattern").length,
      charts: document.querySelectorAll("figure.mtrl-chart").length,
    };
  });
  check(identity.charts === 2, `expected two charts, saw ${identity.charts}`);
  check(identity.duplicates.length === 0, `duplicate ids in the document: ${identity.duplicates.join(", ")}`);
  check(identity.broken.length === 0, `unresolved paint references: ${identity.broken.join("; ")}`);
  check(identity.patterns >= 6, `two charts should generate at least six patterns, saw ${identity.patterns}`);

  // The legend sample matches the mark it names: same hatch family and paint.
  const legends = await page.evaluate(() => [...document.querySelectorAll("figure.mtrl-chart")].map((root) => ({
    chart: root.id,
    entries: [...root.querySelectorAll(".mtrl-chart__legend [data-series]")].map((item) => {
      // The swatch itself, not a <pattern> inside its <defs>.
      const sample = item.querySelector("rect[data-paint]") ?? item.querySelector("path[data-marker], [data-dash]");
      return {
        id: item.dataset.series,
        hatch: sample?.dataset.hatch ?? null,
        paint: sample?.dataset.paint ?? null,
      };
    }),
    marks: [...root.querySelectorAll(".mtrl-chart__marks [data-series]")].map((mark) => ({
      id: mark.dataset.series, hatch: mark.dataset.hatch ?? null, paint: mark.dataset.paint ?? null,
    })),
  })));
  for (const chart of legends) {
    check(chart.entries.length === 6, `${chart.chart}: legend has ${chart.entries.length} items`);
    for (const entry of chart.entries) {
      const mark = chart.marks.find((item) => item.id === entry.id);
      check(entry.hatch === mark?.hatch,
        `${chart.chart}: legend ${entry.id} hatch ${entry.hatch} does not match the mark ${mark?.hatch}`);
      const samePaint = entry.paint === mark?.paint
        || (String(entry.paint).startsWith("url(#") && String(mark?.paint).startsWith("url(#"));
      check(samePaint, `${chart.chart}: legend ${entry.id} paint ${entry.paint} does not match the mark ${mark?.paint}`);
    }
  }

  // The text alternative.
  const table = await page.evaluate(() => {
    const node = window.chartFixture.table();
    return {
      caption: node.caption?.textContent ?? "",
      columns: [...node.tHead.rows[0].cells].map((cell) => `${cell.getAttribute("scope")}:${cell.textContent}`),
      rows: [...node.tBodies[0].rows].map((row) => [...row.cells].map((cell) => `${cell.getAttribute("scope") ?? "td"}:${cell.textContent}`)),
    };
  });
  check(/Revenue by region/.test(table.caption), "the table lost its caption");
  check(table.columns.length === 7 && table.columns[0] === "col:Quarter",
    `the table has the wrong header row: ${table.columns.join(", ")}`);
  check(table.rows.length === 4, `the table has ${table.rows.length} body rows`);
  check(table.rows[0][0] === "row:Q1 2026" && table.rows[0][1] === "td:12 M",
    `the first table row reads ${table.rows[0].join(" | ")}`);

  // Point navigation: one tab stop, data order along a series, series order
  // up and down, Home/End at the ends, and Escape dismissing the detail.
  const navigation = await page.evaluate(async () => {
    const root = document.querySelector("#chart");
    const explorer = window.chartFixture.explorer();
    const press = (key) => root.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    root.focus();
    const start = explorer.activeId;
    press("ArrowRight");
    const right = explorer.activeId;
    press("ArrowDown");
    const down = explorer.activeId;
    press("End");
    const end = explorer.activeId;
    press("Home");
    const home = explorer.activeId;
    press("Escape");
    const status = root.querySelector(".mtrl-chart__status").textContent;
    return {
      start, right, down, end, home, status,
      tabIndex: root.getAttribute("tabindex"),
      tabbables: (root.matches("[tabindex]:not([tabindex='-1'])") ? 1 : 0)
        + root.querySelectorAll("[tabindex]:not([tabindex='-1'])").length,
    };
  });
  check(navigation.tabIndex === "0", "the chart is not the single tab stop");
  check(navigation.tabbables === 1, `the chart exposes ${navigation.tabbables} tab stops`);
  check(navigation.start === "q1:north", `focus did not land on the first point: ${navigation.start}`);
  check(navigation.right === "q2:north", `ArrowRight moved to ${navigation.right}, not the next quarter of the same series`);
  check(navigation.down === "q2:south", `ArrowDown moved to ${navigation.down}, not the next series in the same quarter`);
  check(navigation.end === "q4:remote", `End moved to ${navigation.end}`);
  check(navigation.home === "q1:north", `Home moved to ${navigation.home}`);
  check(navigation.status === "", `Escape left the status reading "${navigation.status}"`);

  // Hover updates the marker and the detail but never speaks to the live
  // region; keyboard navigation announces. The navigation pass above ended on
  // the first point with the status cleared.
  await page.hover('#chart .mtrl-chart__marks [data-point="q3:east"]');
  const hover = await page.evaluate(() => ({
    status: window.chartFixture.root().querySelector(".mtrl-chart__status").textContent,
    takeaway: document.querySelector("#chart-takeaway").textContent,
    active: window.chartFixture.explorer().activeId,
  }));
  check(hover.status === "", `pointer hover announced "${hover.status}"`);
  check(hover.active === "q3:east", `hover selected ${hover.active}, not q3:east`);
  check(hover.takeaway.includes("17"), `hover detail reads "${hover.takeaway}", not the East Q3 value`);

  await page.keyboard.press("ArrowRight");
  const spoken = await page.evaluate(() => ({
    status: window.chartFixture.root().querySelector(".mtrl-chart__status").textContent,
    active: window.chartFixture.explorer().activeId,
  }));
  check(spoken.status !== "", "keyboard navigation did not announce the point");
  check(spoken.active === "q4:east", `keyboard moved to ${spoken.active}, not q4:east`);
  check(spoken.status.includes("East, Q4 2026, 26 M"),
    `keyboard announcement reads "${spoken.status}"`);

  check(errors.length === 0, `page errors: ${errors.join("; ")}`);

  console.log("Chart core browser conformance");
  console.log("| Theme | Surface | Resolved series fills |");
  console.log("|---|---|---|");
  console.log(rows.join("\n"));
  console.log(`Table: ${table.columns.length} columns, ${table.rows.length} rows.`);
  console.log(`Identity: ${identity.charts} charts, ${identity.patterns} patterns, ${identity.duplicates.length} duplicate ids, ${identity.broken.length} unresolved references.`);
  console.log(`Hover: status "${hover.status || "(silent)"}", detail "${hover.takeaway}"; keyboard: "${spoken.status}".`);
  console.log(`Navigation: ${navigation.start} -> ${navigation.right} -> ${navigation.down}; End ${navigation.end}; Home ${navigation.home}.`);

  if (failures.length > 0) {
    console.error(`\n${failures.length} chart check ${failures.length === 1 ? "failure" : "failures"}:`);
    for (const failure of failures) console.error(`- ${failure}`);
    process.exitCode = 1;
  } else {
    console.log("All chart checks passed.");
  }
} finally {
  await browser?.close();
  await server.close();
}
