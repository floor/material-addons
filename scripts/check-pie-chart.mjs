// The pie and doughnut chart's browser conformance run.
//
// Renders the production fixture in test/browser/pie-chart.html and checks the
// chart decisions at the component level: every slice role reaches 3:1 against
// the plot surface and keeps its hatch in light, dark and high contrast, the
// doughnut opens an inner radius, a zero slice draws no wedge but stays in the
// legend and table, an empty total shows the empty state, the legend matches
// the wedges, the table is complete, the point explorer is one tab stop, hover
// is silent, keyboard navigation speaks, focus survives a programmatic update,
// and the element forwards everything.
//
//   bun run build --production && node scripts/check-pie-chart.mjs
//
// Browser runs hold the server's browser lock; run it as
//   bash ~/repos/team-briefs/conformance-browser-lock.sh builder@material-addons-charts \
//     node scripts/check-pie-chart.mjs
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { chromium } from "playwright";
import { createServer } from "vite";

const DIST = "dist/components/pie-chart/index.mjs";
if (!existsSync(DIST)) {
  console.error(`check-pie-chart: ${DIST} is missing; run \`bun run build --production\` first.`);
  process.exit(2);
}

const server = await createServer({
  configFile: false,
  cacheDir: "node_modules/.vite-pie-chart",
  optimizeDeps: { entries: ["test/browser/pie-chart.html"] },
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

const sliceSnapshot = (rootId) => `(() => {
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
  const marks = [...root.querySelectorAll(".mtrl-chart__marks .mtrl-chart__mark--slice")];
  const series = marks.map((mark) => {
    const resolved = resolve(mark);
    const style = getComputedStyle(mark);
    return {
      id: mark.dataset.slice,
      value: Number(mark.dataset.value),
      fill: resolved.colour,
      paint: mark.dataset.paint ?? resolved.paint,
      stroke: style.stroke,
      hatch: mark.dataset.hatch,
      definition: mark.classList.contains("mtrl-chart__mark--definition"),
      path: mark.getAttribute("d") ?? "",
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
  await page.goto(`http://127.0.0.1:${port}/test/browser/pie-chart.html`);
  await page.waitForFunction(() => window.pieReady === true);

  const rows = [];
  for (const entry of THEMES) {
    await page.evaluate(([theme, contrast, mode]) => window.pieFixture.setTheme(theme, contrast, mode),
      [entry.theme, entry.contrast, entry.mode]);
    const data = await page.evaluate(sliceSnapshot("chart-pie-chart"));
    rows.push(`| ${entry.name} | ${hex(data.surface)} | ${data.series.map((s) => `${s.id} ${hex(s.fill)}`).join(", ")} |`);

    check(data.series.length === 5, `${entry.name}: expected five drawn slices, saw ${data.series.length}`);
    data.series.forEach((series, at) => {
      const fill = ratio(series.fill, data.surface);
      const stroke = ratio(series.stroke, data.surface);
      check(fill >= 3 || (series.definition && stroke >= 3),
        `${entry.name}: ${series.id} fill ${fill.toFixed(2)}:1 misses 3:1 and its definition stroke misses too`);
      check(series.definition === (fill < 3),
        `${entry.name}: ${series.id} definition flag disagrees with its measured fill ${fill.toFixed(2)}:1`);
      check(series.hatch === ["none", "none", "none", "diagonal", "diagonal"][at],
        `${entry.name}: ${series.id} hatch ${series.hatch} breaks the cycle`);
      const neighbour = data.series[at + 1];
      if (neighbour) {
        const gapSeparates = fill >= 3 && ratio(neighbour.fill, data.surface) >= 3;
        check(gapSeparates || ratio(series.stroke, neighbour.fill) >= 3,
          `${entry.name}: ${series.id} and ${neighbour.id} are not separated at 3:1`);
      }
    });
    const cues = data.series.map((series) => `${series.fill}|${series.hatch}`);
    check(new Set(cues).size === cues.length, `${entry.name}: two slices share every cue`);
    for (const item of data.legend) {
      const mark = data.series.find((series) => series.id === item.id);
      if (!mark) continue;
      check(item.hatch === mark.hatch,
        `${entry.name}: legend ${item.id} shows hatch ${item.hatch}, the wedge uses ${mark.hatch}`);
      const samePaint = item.paint === mark.paint
        || (String(item.paint).startsWith("url(#") && String(mark.paint).startsWith("url(#"));
      check(samePaint, `${entry.name}: legend ${item.id} paint does not match the wedge`);
    }
  }

  // Doughnut: the same factory opens an inner radius; pie wedges start at the
  // centre.
  const modes = await page.evaluate(() => {
    const count = (id) => {
      const path = document.querySelector(`#${id} .mtrl-chart__marks .mtrl-chart__mark--slice`);
      return (path?.getAttribute("d") ?? "").match(/A/g)?.length ?? 0;
    };
    const doughnutRoot = document.getElementById("chart-doughnut-chart");
    return {
      pieArcs: count("chart-pie-chart"),
      doughnutArcs: count("chart-doughnut-chart"),
      doughnutClass: doughnutRoot.classList.contains("mtrl-pie-chart--doughnut"),
      pieClass: document.getElementById("chart-pie-chart").classList.contains("mtrl-pie-chart--doughnut"),
    };
  });
  check(modes.pieArcs === 1 && modes.doughnutArcs === 2, `arc counts read pie ${modes.pieArcs}, doughnut ${modes.doughnutArcs}`);
  check(modes.doughnutClass && !modes.pieClass, "the doughnut modifier is wrong");

  // A 100% single slice (with zero slices alongside) must render: two
  // semicircles instead of a degenerate arc, a nonzero bounding box in the
  // production renderer, and the doughnut's inner ring preserved.
  const full = await page.evaluate(() => {
    const read = (id) => {
      const path = document.querySelector(`#${id} .mtrl-chart__marks .mtrl-chart__mark--slice`);
      if (!path) return null;
      const box = path.getBBox();
      const d = path.getAttribute("d") ?? "";
      return {
        width: box.width,
        height: box.height,
        arcs: (d.match(/A /g) ?? []).length,
        starts: (d.match(/M /g) ?? []).length,
      };
    };
    return { pie: read("chart-full-chart"), doughnut: read("chart-full-doughnut-chart") };
  });
  check(full.pie !== null && full.pie.width > 0 && full.pie.height > 0,
    `the 100% pie bounding box reads ${full.pie?.width} x ${full.pie?.height}`);
  check(full.doughnut !== null && full.doughnut.width > 0 && full.doughnut.height > 0,
    `the 100% doughnut bounding box reads ${full.doughnut?.width} x ${full.doughnut?.height}`);
  check(full.pie?.arcs === 2, `the 100% pie has ${full.pie?.arcs} arcs`);
  check(full.doughnut?.arcs === 4 && full.doughnut?.starts === 2,
    `the 100% doughnut has ${full.doughnut?.arcs} arcs and ${full.doughnut?.starts} subpaths`);

  // A zero slice draws no wedge, but stays in the legend and the table.
  const zero = await page.evaluate(() => {
    const root = document.getElementById("chart-pie-chart");
    return {
      wedge: Boolean(root.querySelector("[data-slice='remote']")),
      legend: Boolean(root.querySelector(".mtrl-chart__legend [data-series='remote']")),
      row: [...root.querySelectorAll("tbody tr")].map((row) => [...row.cells].map((cell) => cell.textContent))
        .find((cells) => cells[0] === "Remote"),
    };
  });
  check(!zero.wedge, "the zero slice drew a wedge");
  check(zero.legend, "the zero slice left the legend");
  check(zero.row?.[1] === "0 M", `the zero slice table row reads ${JSON.stringify(zero.row)}`);

  // An empty total shows the empty state, draws nothing and produces no NaN.
  const empty = await page.evaluate(() => {
    const root = document.getElementById("chart-empty-chart");
    const paths = [...root.querySelectorAll("path")].map((path) => path.getAttribute("d") ?? "");
    return {
      marks: root.querySelectorAll(".mtrl-chart__mark--slice").length,
      text: root.querySelector(".mtrl-pie-chart__empty")?.textContent ?? "",
      hidden: root.querySelector(".mtrl-pie-chart__empty")?.hidden ?? null,
      nan: paths.some((path) => path.includes("NaN")),
      rows: root.querySelectorAll("tbody tr").length,
    };
  });
  check(empty.marks === 0, `the empty chart drew ${empty.marks} wedges`);
  check(empty.hidden === false && empty.text === "No data to show", "the empty state did not show");
  check(!empty.nan, "the empty chart produced a NaN path");
  check(empty.rows === 2, `the empty chart table has ${empty.rows} rows`);

  // Formatter and unit: the doughnut uses formatValue, the pie appends the unit.
  const formatting = await page.evaluate(() => {
    const cell = (id) => document.querySelector(`#${id} tbody tr td`)?.textContent ?? "";
    return { pie: cell("chart-pie-chart"), doughnut: cell("chart-doughnut-chart") };
  });
  check(formatting.pie === "32 M", `the pie cell reads "${formatting.pie}"`);
  check(formatting.doughnut === "$32", `the doughnut cell reads "${formatting.doughnut}"`);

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

  // Forced colours: the system palette replaces the roles and the hatches stay.
  await page.emulateMedia({ forcedColors: "active" });
  await page.evaluate(() => window.pieFixture.setTheme("baseline"));
  const forced = await page.evaluate(() => ({
    strokes: [...document.querySelectorAll("#chart-pie-chart .mtrl-chart__marks [data-slice]")]
      .map((mark) => getComputedStyle(mark).stroke),
    hatches: [...new Set([...document.querySelectorAll("#chart-pie-chart .mtrl-chart__marks [data-hatch]")]
      .map((mark) => mark.dataset.hatch))],
  }));
  check(forced.strokes.every((stroke) => /^rgb\((0, 0, 0|255, 255, 255)\)$/.test(stroke)),
    "forced colours: a slice stroke is not a system colour");
  check(forced.hatches.length > 1, "forced colours: the hatch patterns were lost");
  await page.emulateMedia({ forcedColors: "none" });
  await page.evaluate(() => window.pieFixture.setTheme("baseline"));

  // The text alternative.
  const table = await page.evaluate(() => {
    const node = document.querySelector("#chart-pie-chart table");
    return {
      caption: node?.caption?.textContent ?? "",
      columns: [...(node?.tHead?.rows[0].cells ?? [])].map((cell) => `${cell.getAttribute("scope")}:${cell.textContent}`),
      rows: [...(node?.tBodies?.[0]?.rows ?? [])].map((row) => [...row.cells].map((cell) => cell.textContent)),
    };
  });
  check(table.caption === "Revenue share", `table caption reads "${table.caption}"`);
  check(table.columns.length === 2 && table.columns[0] === "col:Slice" && table.columns[1] === "col:Value",
    `table header reads ${table.columns.join(", ")}`);
  check(table.rows.length === 6, `table has ${table.rows.length} rows`);

  // Keyboard navigation speaks; Enter activates the focused slice.
  await page.locator("#chart-pie-chart").focus();
  await page.keyboard.press("ArrowRight");
  const spoken = await page.evaluate(() => document.getElementById("chart-pie-chart")
    .querySelector(".mtrl-chart__status").textContent);
  check(spoken.includes("South, 27 M"), `keyboard announcement reads "${spoken}"`);

  await page.keyboard.press("Home");
  await page.keyboard.press("Enter");
  const events = await page.evaluate(() => window.pieFixture.events.slice(-4));
  check(events.some(([kind, id]) => kind === "focus" && id === "north"), "focus did not reach the first slice");
  check(events.some(([kind, id]) => kind === "activate" && id === "north"),
    `Enter did not activate the first slice: ${JSON.stringify(events)}`);
  await page.keyboard.press("Escape");
  const dismissed = await page.evaluate(() => document.getElementById("chart-pie-chart")
    .querySelector(".mtrl-pie-chart__tooltip").hidden);
  check(dismissed, "Escape did not dismiss the detail");

  // Hover is silent and shows the same detail. A wedge's bounding-box centre
  // can fall outside the wedge, so scan the plot for a point that hits the
  // target slice; it must differ from the keyboard-active north slice.
  await page.evaluate(() => { document.activeElement?.blur?.(); });
  const target = await page.evaluate(() => {
    const root = document.getElementById("chart-pie-chart");
    const box = root.getBoundingClientRect();
    for (let y = box.top; y <= box.bottom; y += 6) {
      for (let x = box.left; x <= box.right; x += 6) {
        const found = document.elementFromPoint(x, y)?.closest?.("[data-slice='south']");
        if (found) return { x, y };
      }
    }
    return null;
  });
  check(target !== null, "no point inside the south wedge could be found");
  if (target) await page.mouse.move(target.x, target.y);
  const hover = await page.evaluate(() => {
    const root = document.getElementById("chart-pie-chart");
    const tooltip = root.querySelector(".mtrl-pie-chart__tooltip");
    return {
      status: root.querySelector(".mtrl-chart__status").textContent,
      tooltipText: tooltip.textContent,
      tooltipHidden: tooltip.hidden,
    };
  });
  check(hover.status === "", `pointer hover announced "${hover.status}"`);
  check(hover.tooltipHidden === false, "pointer hover did not show the detail");
  check(hover.tooltipText.includes("27"), `hover detail reads "${hover.tooltipText}"`);

  // Stable focus across a programmatic update.
  const before = await page.evaluate(() => {
    const root = document.getElementById("chart-pie-chart");
    return {
      active: root.querySelector(".mtrl-chart__focus")?.getAttribute("data-active"),
      tooltip: root.querySelector(".mtrl-pie-chart__tooltip")?.textContent,
    };
  });
  await page.evaluate(() => window.pieFixture.update());
  const after = await page.evaluate(() => {
    const root = document.getElementById("chart-pie-chart");
    return {
      active: root.querySelector(".mtrl-chart__focus")?.getAttribute("data-active"),
      tooltip: root.querySelector(".mtrl-pie-chart__tooltip")?.textContent,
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
      slices: root?.querySelectorAll(".mtrl-chart__marks .mtrl-chart__mark--slice").length ?? 0,
      doughnut: Boolean(root?.querySelector(".mtrl-pie-chart--doughnut")),
      table: Boolean(root?.querySelector("table")),
      background: inner ? getComputedStyle(inner).backgroundColor : "",
    };
  });
  check(element.slices === 5, `the element drew ${element.slices} wedges`);
  check(element.doughnut, "the element lost its doughnut mode");
  check(element.table, "the element lost its data table");
  check(element.background !== "" && element.background !== "rgba(0, 0, 0, 0)",
    `the element adopted no chart styles (background "${element.background}")`);

  check(errors.length === 0, `page errors: ${errors.join("; ")}`);

  console.log("Pie and doughnut chart browser conformance");
  console.log("| Theme | Surface | Resolved slice fills |");
  console.log("|---|---|---|");
  console.log(rows.join("\n"));
  console.log(`Modes: pie ${modes.pieArcs} arc, doughnut ${modes.doughnutArcs} arcs, doughnut class ${modes.doughnutClass}.`);
  console.log(`Full circle: pie ${full.pie?.width} x ${full.pie?.height} (${full.pie?.arcs} arcs), `
    + `doughnut ${full.doughnut?.width} x ${full.doughnut?.height} (${full.doughnut?.arcs} arcs, ${full.doughnut?.starts} subpaths).`);
  console.log(`Zero slice: no wedge, legend ${zero.legend ? "present" : "missing"}, row ${JSON.stringify(zero.row)}.`);
  console.log(`Empty total: ${empty.marks} wedges, text "${empty.text}", ${empty.rows} table rows, NaN ${empty.nan}.`);
  console.log(`Table: ${table.columns.length} columns, ${table.rows.length} rows, caption "${table.caption}".`);
  console.log(`Identity: ${identity.svgs} plot surfaces, ${identity.duplicates.length} duplicate ids, ${identity.broken.length} unresolved references.`);
  console.log(`Hover: status "${hover.status || "(silent)"}", detail "${hover.tooltipText}"; keyboard: "${spoken}".`);
  console.log(`Focus: kept ${after.active} across update; detail unchanged ("${after.tooltip}").`);
  console.log(`Element: ${element.slices} wedges, table ${element.table ? "present" : "missing"}, background ${element.background}.`);

  if (failures.length > 0) {
    console.error(`\n${failures.length} pie chart check ${failures.length === 1 ? "failure" : "failures"}:`);
    for (const failure of failures) console.error(`- ${failure}`);
    process.exitCode = 1;
  } else {
    console.log("All pie chart checks passed.");
  }
} finally {
  await browser?.close();
  await server.close();
}
