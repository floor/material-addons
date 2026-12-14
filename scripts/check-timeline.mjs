// The timeline's browser conformance run.
//
// Renders the production fixture in test/browser/timeline.html and checks the
// component decisions at the platform level: the list is a native <ol> in
// chronological order with native <time> dates, equal timestamps keep the
// caller's order, invalid dates are dropped, locale-aware formatting and
// caller-provided content render, the empty state is an empty list, the list
// wraps without horizontal overflow, forced colours stay readable, updates
// emit nothing, and the element forwards everything.
//
//   bun run build --production && node scripts/check-timeline.mjs
//
// Browser runs hold the server's browser lock; run it as
//   bash ~/repos/team-briefs/conformance-browser-lock.sh builder@material-addons-charts \
//     node scripts/check-timeline.mjs
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { chromium } from "playwright";
import { createServer } from "vite";

const DIST = "dist/components/timeline/index.mjs";
if (!existsSync(DIST)) {
  console.error(`check-timeline: ${DIST} is missing; run \`bun run build --production\` first.`);
  process.exit(2);
}

const server = await createServer({
  configFile: false,
  cacheDir: "node_modules/.vite-timeline",
  optimizeDeps: { entries: ["test/browser/timeline.html"] },
  server: { host: "127.0.0.1", port: 0, hmr: false },
});

const failures = [];
const check = (condition, message) => {
  try {
    assert.ok(condition, message);
  } catch (error) {
    failures.push(error.message);
  }
};

const readTimeline = (rootId) => `(() => {
  const root = document.getElementById(${JSON.stringify(rootId)});
  const list = root.querySelector("ol");
  const items = [...root.querySelectorAll(".mtrl-timeline__item")].map((item) => {
    const time = item.querySelector("time");
    return {
      id: item.dataset.event,
      datetime: time?.getAttribute("datetime") ?? "",
      dateTime: time?.dateTime ?? "",
      text: time?.textContent ?? "",
      content: item.querySelector(".mtrl-timeline__content")?.textContent ?? "",
      strong: item.querySelector(".mtrl-timeline__content strong")?.textContent ?? "",
    };
  });
  return {
    tag: list?.tagName ?? "",
    label: list?.getAttribute("aria-label") ?? "",
    title: root.querySelector(".mtrl-timeline__title")?.textContent ?? "",
    summary: root.querySelector(".mtrl-timeline__summary")?.textContent ?? "",
    items,
  };
})()`;

let browser;
try {
  await server.listen();
  const { port } = server.httpServer.address();
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 720, height: 1600 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${port}/test/browser/timeline.html`);
  await page.waitForFunction(() => window.timelineReady === true);

  const populated = await page.evaluate(readTimeline("chart-populated-timeline"));
  check(populated.tag === "OL", `the list is <${populated.tag.toLowerCase()}>`);
  check(populated.label === "Timeline", `the list label reads "${populated.label}"`);
  check(populated.title === "Order history" && populated.summary === "Recent events.", "the title or summary is missing");
  check(populated.items.length === 5, `the list has ${populated.items.length} items`);
  check(populated.items.map((item) => item.id).join(",") === "same-a,same-b,created,packed,shipped",
    `the chronological order reads ${populated.items.map((item) => item.id).join(", ")}`);
  check(!populated.items.some((item) => item.id === "invalid"), "the invalid date rendered");
  check(populated.items.every((item) => item.datetime === item.dateTime),
    "a time element lost its machine-readable dateTime");

  const formatting = await page.evaluate((items) => {
    const format = {
      year: "numeric", month: "short", day: "numeric",
      hour: "2-digit", minute: "2-digit", timeZone: "UTC",
    };
    const formatter = new Intl.DateTimeFormat("en-US", format);
    return items.map((item) => ({ id: item.id, expected: formatter.format(new Date(item.datetime)), text: item.text }));
  }, populated.items);
  for (const entry of formatting) {
    check(entry.text === entry.expected, `${entry.id} renders "${entry.text}", expected "${entry.expected}"`);
  }
  check(populated.items.find((item) => item.id === "packed")?.strong === "Custom content",
    "caller-provided node content did not render");
  check(populated.items.find((item) => item.id === "shipped")?.content === "Order shipped",
    "caller-provided string content did not render");

  // Equal timestamps keep the caller's order; descending reverses chronology.
  const desc = await page.evaluate(readTimeline("chart-desc-timeline"));
  check(desc.items.map((item) => item.id).join(",") === "shipped,packed,created,same-a,same-b",
    `the descending order reads ${desc.items.map((item) => item.id).join(", ")}`);

  const empty = await page.evaluate(readTimeline("chart-empty-timeline"));
  check(empty.tag === "OL" && empty.items.length === 0, `the empty state has ${empty.items.length} items`);

  // Responsive wrapping: a narrow container must not scroll horizontally.
  const wrap = await page.evaluate(() => {
    const host = document.getElementById("chart-populated");
    const previous = host.style.width;
    host.style.width = "260px";
    const timeline = document.getElementById("chart-populated-timeline");
    const item = timeline.querySelector(".mtrl-timeline__item");
    const time = item.querySelector("time");
    const content = item.querySelector(".mtrl-timeline__content");
    const result = {
      scrollWidth: timeline.scrollWidth,
      clientWidth: timeline.clientWidth,
      wrapped: content.getBoundingClientRect().top > time.getBoundingClientRect().top,
    };
    host.style.width = previous;
    return result;
  });
  check(wrap.scrollWidth <= wrap.clientWidth + 1, `the narrow list overflows (${wrap.scrollWidth} > ${wrap.clientWidth})`);
  check(wrap.wrapped, "the date and content do not wrap in a narrow container");

  // Forced colours stay readable.
  await page.emulateMedia({ forcedColors: "active" });
  await page.evaluate(() => window.timelineFixture.setTheme("baseline"));
  const forced = await page.evaluate(() => {
    const root = document.getElementById("chart-populated-timeline");
    const list = root.querySelector("ol");
    const item = root.querySelector(".mtrl-timeline__item");
    return {
      colour: getComputedStyle(root).color,
      border: getComputedStyle(list).borderInlineStartColor,
      marker: getComputedStyle(item, "::before").backgroundColor,
    };
  });
  check(/^rgb\(0, 0, 0\)$/.test(forced.colour) || /^rgb\(255, 255, 255\)$/.test(forced.colour),
    `forced colours: the text reads "${forced.colour}"`);
  check(/^rgb\(0, 0, 0\)$/.test(forced.border), `forced colours: the rule reads "${forced.border}"`);
  check(/^rgb\(0, 0, 0\)$/.test(forced.marker), `forced colours: the marker reads "${forced.marker}"`);
  await page.emulateMedia({ forcedColors: "none" });
  await page.evaluate(() => window.timelineFixture.setTheme("baseline"));

  // A programmatic update emits nothing and re-renders the same ids.
  const before = await page.evaluate(() => ({
    events: window.timelineFixture.events.length,
    ids: [...document.querySelectorAll("#chart-populated-timeline .mtrl-timeline__item")].map((item) => item.dataset.event),
  }));
  await page.evaluate(() => window.timelineFixture.update());
  const after = await page.evaluate(() => ({
    events: window.timelineFixture.events.length,
    ids: [...document.querySelectorAll("#chart-populated-timeline .mtrl-timeline__item")].map((item) => item.dataset.event),
    element: [...document.querySelectorAll("#chart-element")]
      .flatMap((host) => [...(host.shadowRoot?.querySelectorAll(".mtrl-timeline__item") ?? [])])
      .map((item) => item.dataset.event),
  }));
  check(after.events === before.events, `a programmatic update emitted ${after.events - before.events} events`);
  check(after.ids.join(",") === before.ids.join(","), "the update changed the event ids or order");
  check(after.element.length === 5, `the element update left ${after.element.length} items`);

  // The element: the same factory inside a shadow root.
  const element = await page.evaluate(() => {
    const host = document.getElementById("chart-element");
    const root = host.shadowRoot;
    return {
      list: root?.querySelector(".mtrl-timeline__list")?.tagName ?? "",
      items: root?.querySelectorAll(".mtrl-timeline__item").length ?? 0,
      title: root?.querySelector(".mtrl-timeline__title")?.textContent ?? "",
      time: root?.querySelector(".mtrl-timeline__item time")?.getAttribute("datetime") ?? "",
    };
  });
  check(element.list === "OL" && element.items === 5, `the element list is ${element.list} with ${element.items} items`);
  check(element.title === "Element timeline", `the element title reads "${element.title}"`);
  check(element.time.endsWith("Z"), `the element time reads "${element.time}"`);

  const identity = await page.evaluate(() => {
    const ids = [...document.querySelectorAll("[id]")].map((node) => node.id);
    return ids.filter((id, at) => ids.indexOf(id) !== at);
  });
  check(identity.length === 0, `duplicate ids: ${identity.join(", ")}`);

  check(errors.length === 0, `page errors: ${errors.join("; ")}`);

  console.log("Timeline browser conformance");
  console.log(`List: <${populated.tag.toLowerCase()}> with ${populated.items.length} items, label "${populated.label}".`);
  console.log(`Order: ${populated.items.map((item) => item.id).join(" -> ")}.`);
  console.log(`Dates: ${populated.items.map((item) => item.text).join(" | ")}.`);
  console.log(`Descending: ${desc.items.map((item) => item.id).join(" -> ")}.`);
  console.log(`Empty: ${empty.items.length} items; narrow wrap ${wrap.scrollWidth}/${wrap.clientWidth}, wrapped ${wrap.wrapped}.`);
  console.log(`Forced colours: text ${forced.colour}, rule ${forced.border}, marker ${forced.marker}.`);
  console.log(`Updates: ${after.events - before.events} events, ids stable, element ${after.element.length} items.`);
  console.log(`Element: <${element.list.toLowerCase()}> ${element.items} items, title "${element.title}", time "${element.time}".`);

  if (failures.length > 0) {
    console.error(`\n${failures.length} timeline check ${failures.length === 1 ? "failure" : "failures"}:`);
    for (const failure of failures) console.error(`- ${failure}`);
    process.exitCode = 1;
  } else {
    console.log("All timeline checks passed.");
  }
} finally {
  await browser?.close();
  await server.close();
}
