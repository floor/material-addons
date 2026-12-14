// The sparkline's browser conformance run.
//
// Renders the production fixture in test/browser/sparkline.html and checks the
// chart decisions at the component level: the line reaches 3:1 against the
// plot surface in light, dark and high contrast, a gap breaks the line, flat
// and zero domains stay finite and visible, the table and tooltip carry units
// and formats, the point explorer is one tab stop, hover is silent, keyboard
// navigation speaks, focus survives a programmatic update, and the element
// forwards everything.
//
//   bun run build --production && node scripts/check-sparkline.mjs
//
// Browser runs hold the server's browser lock; run it as
//   bash ~/repos/team-briefs/conformance-browser-lock.sh builder@material-addons-charts \
//     node scripts/check-sparkline.mjs
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { chromium } from "playwright";
import { createServer } from "vite";

const DIST = "dist/components/sparkline/index.mjs";
if (!existsSync(DIST)) {
  console.error(`check-sparkline: ${DIST} is missing; run \`bun run build --production\` first.`);
  process.exit(2);
}

const server = await createServer({
  configFile: false,
  cacheDir: "node_modules/.vite-sparkline",
  optimizeDeps: { entries: ["test/browser/sparkline.html"] },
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

const lineSnapshot = (rootId) => `(() => {
  const root = document.getElementById(${JSON.stringify(rootId)});
  const surface = getComputedStyle(root).backgroundColor;
  const mark = root.querySelector(".mtrl-chart__marks .mtrl-chart__mark--line");
  const style = mark ? getComputedStyle(mark) : null;
  return {
    surface,
    stroke: style?.stroke ?? "",
    dash: mark?.dataset.dash ?? null,
    definition: mark?.classList.contains("mtrl-chart__mark--definition") ?? false,
    segments: Number(mark?.dataset.segments ?? 0),
    path: mark?.getAttribute("d") ?? "",
  };
})()`;

let browser;
try {
  await server.listen();
  const { port } = server.httpServer.address();
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 720, height: 1400 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${port}/test/browser/sparkline.html`);
  await page.waitForFunction(() => window.sparklineReady === true);

  const rows = [];
  for (const entry of THEMES) {
    await page.evaluate(([theme, contrast, mode]) => window.sparklineFixture.setTheme(theme, contrast, mode),
      [entry.theme, entry.contrast, entry.mode]);
    const data = await page.evaluate(lineSnapshot("chart-line-chart"));
    rows.push(`| ${entry.name} | ${hex(data.surface)} | ${hex(data.stroke)} |`);
    const stroke = ratio(data.stroke, data.surface);
    check(stroke >= 3 || data.definition,
      `${entry.name}: line stroke ${stroke.toFixed(2)}:1 misses 3:1 and carries no definition stroke`);
    check(data.definition === (stroke < 3),
      `${entry.name}: definition flag disagrees with the measured stroke ${stroke.toFixed(2)}:1`);
  }

  // The gap breaks the line and only finite points get dots.
  const shape = await page.evaluate(() => {
    const root = document.getElementById("chart-line-chart");
    const mark = root.querySelector(".mtrl-chart__mark--line");
    return {
      segments: Number(mark?.dataset.segments),
      starts: (mark?.getAttribute("d") ?? "").match(/M/g)?.length ?? 0,
      dots: [...root.querySelectorAll(".mtrl-chart__dot")].map((dot) => dot.dataset.point),
      nan: (mark?.getAttribute("d") ?? "").includes("NaN"),
    };
  });
  check(shape.segments === 2 && shape.starts === 2, `the gapped line has ${shape.segments} segments / ${shape.starts} starts`);
  check(JSON.stringify(shape.dots) === JSON.stringify(["jan", "feb", "apr", "may", "jun"]),
    `dot ids read ${JSON.stringify(shape.dots)}`);
  check(!shape.nan, "the line path contains NaN");

  // Flat and zero domains stay finite and visible.
  const domains = await page.evaluate(() => {
    const read = (id) => {
      const root = document.getElementById(id);
      const mark = root.querySelector(".mtrl-chart__mark--line");
      const dots = [...root.querySelectorAll(".mtrl-chart__dot")];
      return {
        path: mark?.getAttribute("d") ?? "",
        dots: dots.length,
        ys: dots.map((dot) => Number(dot.getAttribute("cy"))),
      };
    };
    return { flat: read("chart-flat-chart"), zero: read("chart-zero-chart") };
  });
  check(domains.flat.path && !domains.flat.path.includes("NaN") && domains.flat.dots === 4,
    "the flat domain did not render finite geometry");
  check(domains.zero.path && !domains.zero.path.includes("NaN") && domains.zero.dots === 4,
    "the zero domain did not render finite geometry");
  check(new Set(domains.flat.ys).size === 1 && new Set(domains.zero.ys).size === 1,
    "flat or zero data drew points off one line");

  // The area mode fills under the line and keeps its contrast.
  const area = await page.evaluate(() => {
    const root = document.getElementById("chart-area-chart");
    const surface = getComputedStyle(root).backgroundColor;
    const marks = [...root.querySelectorAll(".mtrl-chart__mark--area")];
    return {
      surface,
      fills: marks.map((mark) => getComputedStyle(mark).fill),
      stroke: marks[0] ? getComputedStyle(marks[0]).stroke : "",
      definition: marks[0]?.classList.contains("mtrl-chart__mark--definition") ?? false,
    };
  });
  check(area.fills.length === 2, `the area mode drew ${area.fills.length} segments`);
  const fillRatio = area.fills[0] ? ratio(area.fills[0], area.surface) : 0;
  const areaStroke = area.stroke ? ratio(area.stroke, area.surface) : 0;
  check(fillRatio >= 3 || (area.definition && areaStroke >= 3),
    `the area fill ${fillRatio.toFixed(2)}:1 misses 3:1 and its definition stroke misses too`);

  // The text alternative: units on one chart, a formatter on the other.
  const table = await page.evaluate(() => {
    const read = (id) => {
      const node = document.querySelector(`#${id} table`);
      return {
        caption: node?.caption?.textContent ?? "",
        columns: [...(node?.tHead?.rows[0].cells ?? [])].map((cell) => `${cell.getAttribute("scope")}:${cell.textContent}`),
        rows: [...(node?.tBodies?.[0]?.rows ?? [])].map((row) => [...row.cells].map((cell) => cell.textContent)),
      };
    };
    return { line: read("chart-line-chart"), area: read("chart-area-chart") };
  });
  check(table.line.caption === "Revenue trend", `table caption reads "${table.line.caption}"`);
  check(table.line.columns.length === 2 && table.line.columns[0] === "col:Point" && table.line.columns[1] === "col:Value",
    `table header reads ${table.line.columns.join(", ")}`);
  check(table.line.rows.length === 6, `table has ${table.line.rows.length} rows`);
  check(table.line.rows[0][1] === "4 M", `the first cell reads "${table.line.rows[0][1]}"`);
  check(table.line.rows[2][1] === "—", `the missing cell reads "${table.line.rows[2][1]}"`);
  check(table.area.rows[0][1] === "$4", `the formatter cell reads "${table.area.rows[0][1]}"`);

  // Keyboard navigation speaks; Enter activates the focused point.
  await page.locator("#chart-line-chart").focus();
  await page.keyboard.press("ArrowRight");
  const spoken = await page.evaluate(() => document.getElementById("chart-line-chart")
    .querySelector(".mtrl-chart__status").textContent);
  check(spoken.includes("Feb, 9 M"), `keyboard announcement reads "${spoken}"`);

  await page.keyboard.press("Home");
  await page.keyboard.press("Enter");
  const events = await page.evaluate(() => window.sparklineFixture.events.slice(-4));
  check(events.some(([kind, id]) => kind === "focus" && id === "jan"), "focus did not reach the first point");
  check(events.some(([kind, id]) => kind === "activate" && id === "jan"),
    `Enter did not activate the first point: ${JSON.stringify(events)}`);
  await page.keyboard.press("Escape");
  const dismissed = await page.evaluate(() => document.getElementById("chart-line-chart")
    .querySelector(".mtrl-sparkline__tooltip").hidden);
  check(dismissed, "Escape did not dismiss the detail");

  // Hover is silent and shows the same detail. A dot's centre is the target.
  await page.evaluate(() => { document.activeElement?.blur?.(); });
  const target = await page.evaluate(() => {
    const dot = document.querySelector("#chart-line-chart .mtrl-chart__dot[data-point='may']");
    const box = dot.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  });
  await page.mouse.move(target.x, target.y);
  const hover = await page.evaluate(() => {
    const root = document.getElementById("chart-line-chart");
    const tooltip = root.querySelector(".mtrl-sparkline__tooltip");
    return {
      status: root.querySelector(".mtrl-chart__status").textContent,
      tooltipText: tooltip.textContent,
      tooltipHidden: tooltip.hidden,
    };
  });
  check(hover.status === "", `pointer hover announced "${hover.status}"`);
  check(hover.tooltipHidden === false, "pointer hover did not show the detail");
  check(hover.tooltipText.includes("7"), `hover detail reads "${hover.tooltipText}"`);

  // Stable focus across a programmatic update.
  const before = await page.evaluate(() => {
    const root = document.getElementById("chart-line-chart");
    return {
      active: root.querySelector(".mtrl-chart__focus")?.getAttribute("data-active"),
      tooltip: root.querySelector(".mtrl-sparkline__tooltip")?.textContent,
    };
  });
  await page.evaluate(() => window.sparklineFixture.update());
  const after = await page.evaluate(() => {
    const root = document.getElementById("chart-line-chart");
    return {
      active: root.querySelector(".mtrl-chart__focus")?.getAttribute("data-active"),
      tooltip: root.querySelector(".mtrl-sparkline__tooltip")?.textContent,
    };
  });
  check(before.active && after.active === before.active, `focus moved from ${before.active} to ${after.active}`);
  check(after.tooltip === before.tooltip, `the detail changed on update: "${before.tooltip}" -> "${after.tooltip}"`);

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

  // Forced colours keep a system-colour stroke.
  await page.emulateMedia({ forcedColors: "active" });
  await page.evaluate(() => window.sparklineFixture.setTheme("baseline"));
  const forced = await page.evaluate(() => ({
    strokes: [...document.querySelectorAll("#chart-line-chart .mtrl-chart__marks [data-series]")]
      .map((mark) => getComputedStyle(mark).stroke),
    area: [...document.querySelectorAll("#chart-area-chart .mtrl-chart__marks [data-series]")]
      .map((mark) => getComputedStyle(mark).stroke),
  }));
  check([...forced.strokes, ...forced.area].every((stroke) => /^rgb\((0, 0, 0|255, 255, 255)\)$/.test(stroke)),
    "forced colours: a mark stroke is not a system colour");
  await page.emulateMedia({ forcedColors: "none" });
  await page.evaluate(() => window.sparklineFixture.setTheme("baseline"));

  // The element: the same factory inside a shadow root.
  const element = await page.evaluate(() => {
    const host = document.getElementById("chart-element");
    const root = host.shadowRoot;
    const inner = root?.querySelector(".mtrl-chart");
    return {
      dots: root?.querySelectorAll(".mtrl-chart__marks .mtrl-chart__dot").length ?? 0,
      area: root?.querySelectorAll(".mtrl-chart__marks .mtrl-chart__mark--area").length ?? 0,
      table: Boolean(root?.querySelector("table")),
      background: inner ? getComputedStyle(inner).backgroundColor : "",
    };
  });
  check(element.dots === 5, `the element drew ${element.dots} dots`);
  check(element.area > 0, "the element lost its area mode");
  check(element.table, "the element lost its data table");
  check(element.background !== "" && element.background !== "rgba(0, 0, 0, 0)",
    `the element adopted no chart styles (background "${element.background}")`);

  check(errors.length === 0, `page errors: ${errors.join("; ")}`);

  console.log("Sparkline browser conformance");
  console.log("| Theme | Surface | Resolved line stroke |");
  console.log("|---|---|---|");
  console.log(rows.join("\n"));
  console.log(`Gap: ${shape.segments} segments, ${shape.dots.length} dots (${shape.dots.join(", ")}).`);
  console.log(`Domains: flat ${domains.flat.dots} dots, zero ${domains.zero.dots} dots, all finite.`);
  console.log(`Area: ${area.fills.length} segments, fill ${fillRatio.toFixed(2)}:1.`);
  console.log(`Table: ${table.line.columns.length} columns, ${table.line.rows.length} rows, first "${table.line.rows[0][1]}", missing "${table.line.rows[2][1]}".`);
  console.log(`Identity: ${identity.svgs} plot surfaces, ${identity.duplicates.length} duplicate ids, ${identity.broken.length} unresolved references.`);
  console.log(`Hover: status "${hover.status || "(silent)"}", detail "${hover.tooltipText}"; keyboard: "${spoken}".`);
  console.log(`Focus: kept ${after.active} across update; detail unchanged ("${after.tooltip}").`);
  console.log(`Element: ${element.dots} dots, ${element.area} area paths, table ${element.table ? "present" : "missing"}, background ${element.background}.`);

  if (failures.length > 0) {
    console.error(`\n${failures.length} sparkline check ${failures.length === 1 ? "failure" : "failures"}:`);
    for (const failure of failures) console.error(`- ${failure}`);
    process.exitCode = 1;
  } else {
    console.log("All sparkline checks passed.");
  }
} finally {
  await browser?.close();
  await server.close();
}
