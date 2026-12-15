// The event calendar's browser conformance run.
//
// Checks the production fixture in Chromium: month grid semantics and
// keyboard movement, focus across updates, controlled navigation and view
// requests, chronological agenda, overlapping/multi-day/all-day/midnight
// events, DST missing and repeated local hours, explicit IANA zone, keyed
// activation, theme tokens, forced colours, reflow, element wrapper shadow
// styles and reconnect, cleanup and no live regions or page errors.
//
//   bun run build --production && node scripts/check-event-calendar.mjs
//
// Browser runs hold the server's browser lock; run it as
//   bash ~/repos/team-briefs/conformance-browser-lock.sh builder@material-addons-charts \
//     node scripts/check-event-calendar.mjs
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { chromium } from "playwright";
import { createServer } from "vite";

const DIST = "dist/components/event-calendar/index.mjs";
if (!existsSync(DIST)) {
  console.error(`check-event-calendar: ${DIST} is missing; run \`bun run build --production\` first.`);
  process.exit(2);
}

const server = await createServer({
  configFile: false,
  cacheDir: "node_modules/.vite-event-calendar",
  optimizeDeps: { entries: ["test/browser/event-calendar.html"] },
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

const BASE = "2026-12-15T12:00:00.000Z";
let browser;
try {
  await server.listen();
  const { port } = server.httpServer.address();
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.install({ time: new Date(BASE) });
  await page.goto(`http://127.0.0.1:${port}/test/browser/event-calendar.html`, { waitUntil: "load" });
  const ready = await page.evaluate(() => window.eventCalendarReady === true);
  check(ready, "the fixture did not become ready");
  await page.evaluate(() => window.eventCalendarFixture.reset());

  // ── Initial month grid ──────────────────────────────────────────
  const main = page.locator("#main-calendar");
  const heading = await main.locator("h2").textContent();
  check(heading === "December 2026", `the month heading reads "${heading}"`);
  const grid = await page.evaluate(() => {
    const root = document.getElementById("main-calendar");
    const gridEl = root.querySelector('[role="grid"]');
    const headingEl = root.querySelector("h2");
    const cells = [...root.querySelectorAll('[role="gridcell"]')];
    const dayButtons = [...root.querySelectorAll('[data-action="day"]')];
    const columnheaders = [...root.querySelectorAll('[role="columnheader"]')].map((node) => node.textContent);
    const live = root.querySelectorAll('[aria-live], [role="status"], [role="alert"]').length;
    return {
      role: root.getAttribute("role"),
      ariaLabel: root.getAttribute("aria-label"),
      view: root.getAttribute("data-view"),
      gridRole: gridEl?.getAttribute("role"),
      readonly: gridEl?.getAttribute("aria-readonly"),
      labelledby: gridEl?.getAttribute("aria-labelledby"),
      headingId: headingEl?.id,
      columnheaders,
      cellCount: cells.length,
      firstDate: cells[0]?.getAttribute("data-date"),
      lastDate: cells.at(-1)?.getAttribute("data-date"),
      roving: dayButtons.filter((button) => button.tabIndex === 0).length,
      dayTags: dayButtons.map((button) => button.tagName),
      live,
      navClasses: [...root.querySelectorAll('[data-action="previous"], [data-action="next"]')].map((node) => node.className),
      viewClasses: [...root.querySelectorAll('[data-action="view"]')].map((node) => node.className),
      viewPressed: [...root.querySelectorAll('[data-action="view"]')].map((node) => node.getAttribute("aria-pressed")),
      prevLabel: root.querySelector('[data-action="previous"]')?.getAttribute("aria-label"),
      nextLabel: root.querySelector('[data-action="next"]')?.getAttribute("aria-label"),
      todayTag: root.querySelector('[data-action="today"]')?.tagName,
      todayText: root.querySelector('[data-action="today"]')?.textContent,
    };
  });
  check(grid.role === "region" && grid.ariaLabel === "Community workshop schedule"
    && grid.view === "month", `the calendar root reads ${JSON.stringify({ role: grid.role, ariaLabel: grid.ariaLabel, view: grid.view })}`);
  check(grid.gridRole === "grid" && grid.readonly === "true"
    && grid.labelledby === grid.headingId && grid.headingId.length > 0,
  `the month grid semantics read ${JSON.stringify({ gridRole: grid.gridRole, readonly: grid.readonly, labelledby: grid.labelledby, headingId: grid.headingId })}`);
  check(grid.columnheaders.length === 7 && grid.columnheaders[0] === "Sun" && grid.columnheaders[6] === "Sat",
    `the weekday headers read ${JSON.stringify(grid.columnheaders)}`);
  check(grid.cellCount === 35 && grid.firstDate === "2026-11-29" && grid.lastDate === "2027-01-02",
    `the visible month cells read ${JSON.stringify({ cellCount: grid.cellCount, first: grid.firstDate, last: grid.lastDate })}`);
  check(grid.roving === 1 && grid.dayTags.every((tag) => tag === "BUTTON"),
    `the day roving tab or element reads ${JSON.stringify({ roving: grid.roving, tags: [...new Set(grid.dayTags)] })}`);
  check(grid.live === 0, `the calendar contains ${grid.live} live regions`);
  check(grid.navClasses.every((name) => name.includes("mtrl-icon-button"))
    && grid.viewClasses.every((name) => name.includes("mtrl-button"))
    && grid.todayTag === "BUTTON" && grid.todayText === "Today",
  `the toolbar does not use core buttons: ${JSON.stringify({ nav: grid.navClasses, views: grid.viewClasses, today: grid.todayTag })}`);
  check(grid.prevLabel === "Previous month" && grid.nextLabel === "Next month"
    && JSON.stringify(grid.viewPressed) === JSON.stringify(["true", "false"]),
  `the toolbar labels or pressed states read ${JSON.stringify({ prev: grid.prevLabel, next: grid.nextLabel, pressed: grid.viewPressed })}`);

  const cell = (date) => main.locator(`[role="gridcell"][data-date="${date}"]`);
  const allDayDays = await page.evaluate(() => {
    const root = document.getElementById("main-calendar");
    const desk = [...root.querySelectorAll('[data-event-id="desk"]')];
    return {
      days: desk.map((node) => node.closest('[role="gridcell"]')?.getAttribute("data-date")),
      kind: desk[0]?.getAttribute("data-event-kind"),
      start: desk[0]?.getAttribute("data-start"),
      end: desk[0]?.getAttribute("data-end"),
      label: desk[0]?.getAttribute("aria-label"),
    };
  });
  check(JSON.stringify(allDayDays.days) === JSON.stringify(["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17"])
    && allDayDays.kind === "all-day" && allDayDays.start === "2026-12-14" && allDayDays.end === "2026-12-18"
    && allDayDays.label?.includes("through Thursday, December 17, 2026"),
  `the multi-day all-day event reads ${JSON.stringify(allDayDays)}`);

  const overlap = await page.evaluate(() => {
    const root = document.getElementById("main-calendar");
    const keynote = root.querySelector('[data-event-id="keynote"]');
    const lab = root.querySelector('[data-event-id="lab"]');
    const rect = (node) => {
      const box = node?.getBoundingClientRect();
      return box ? { width: box.width, height: box.height, top: box.top, left: box.left } : null;
    };
    return {
      sameCell: keynote?.closest('[role="gridcell"]')?.getAttribute("data-date")
        === lab?.closest('[role="gridcell"]')?.getAttribute("data-date"),
      keynote: rect(keynote),
      lab: rect(lab),
      keynoteLabel: keynote?.getAttribute("aria-label"),
      labLabel: lab?.getAttribute("aria-label"),
    };
  });
  check(overlap.sameCell && overlap.keynote?.width > 0 && overlap.lab?.width > 0
    && overlap.keynoteLabel?.includes("9:00 AM") && overlap.labLabel?.includes("9:30 AM"),
  `the overlapping events read ${JSON.stringify(overlap)}`);

  const crossings = await page.evaluate(() => {
    const root = document.getElementById("main-calendar");
    const daysOf = (id) => [...root.querySelectorAll(`[data-event-id="${id}"]`)]
      .map((node) => node.closest('[role="gridcell"]')?.getAttribute("data-date"));
    const handoff = root.querySelector('[data-event-id="handoff"]');
    const midnight = root.querySelector('[data-event-id="endsMidnight"]');
    return {
      handoff: daysOf("handoff"),
      midnight: daysOf("endsMidnight"),
      handoffStart: handoff?.getAttribute("data-start"),
      handoffEnd: handoff?.getAttribute("data-end"),
      midnightEnd: midnight?.getAttribute("data-end"),
    };
  });
  check(JSON.stringify(crossings.handoff) === JSON.stringify(["2026-12-15", "2026-12-16"])
    && JSON.stringify(crossings.midnight) === JSON.stringify(["2026-12-16"])
    && crossings.handoffStart === "2026-12-15T23:30:00.000Z"
    && crossings.handoffEnd === "2026-12-16T00:30:00.000Z"
    && crossings.midnightEnd === "2026-12-17T00:00:00.000Z",
  `the midnight crossings read ${JSON.stringify(crossings)}`);

  const day15Label = await cell("2026-12-15").locator('[data-action="day"]').getAttribute("aria-label");
  const todayAttr = await cell("2026-12-15").locator('[data-action="day"]').getAttribute("aria-current");
  check(day15Label === "Tuesday, December 15, 2026, 4 events" && todayAttr === "date",
    `the anchor day reads ${JSON.stringify({ day15Label, todayAttr })}`);

  // ── Keyboard date grid and focus across updates ─────────────────
  await cell("2026-12-15").locator('[data-action="day"]').focus();
  await page.keyboard.press("ArrowRight");
  let active = await page.evaluate(() => document.activeElement?.getAttribute("data-date"));
  check(active === "2026-12-16", `ArrowRight focused ${active}`);
  await page.keyboard.press("ArrowDown");
  active = await page.evaluate(() => document.activeElement?.getAttribute("data-date"));
  check(active === "2026-12-23", `ArrowDown focused ${active}`);
  await page.keyboard.press("Home");
  active = await page.evaluate(() => document.activeElement?.getAttribute("data-date"));
  check(active === "2026-12-20", `Home focused ${active}`);
  await page.keyboard.press("End");
  active = await page.evaluate(() => document.activeElement?.getAttribute("data-date"));
  check(active === "2026-12-26", `End focused ${active}`);
  await page.keyboard.press("ArrowUp");
  active = await page.evaluate(() => document.activeElement?.getAttribute("data-date"));
  check(active === "2026-12-19", `ArrowUp focused ${active}`);
  await cell("2026-11-29").locator('[data-action="day"]').focus();
  await page.keyboard.press("ArrowLeft");
  active = await page.evaluate(() => document.activeElement?.getAttribute("data-date"));
  check(active === "2026-11-29", `grid edge ArrowLeft moved focus to ${active}`);

  await cell("2026-12-15").locator('[data-action="day"]').focus();
  await page.keyboard.press("Enter");
  const dateProposal = await page.evaluate(() => window.eventCalendarFixture.proposals().at(-1));
  check(dateProposal?.view === "agenda" && dateProposal?.date === "2026-12-15" && dateProposal?.reason === "date",
    `Enter on a day proposed ${JSON.stringify(dateProposal)}`);
  const afterDateHeading = await main.locator("h2").textContent();
  const afterDateFocus = await page.evaluate(() => document.activeElement?.getAttribute("data-focus-key"));
  check(afterDateHeading === "Dec 15 – 21, 2026" && afterDateFocus === "view:agenda",
    `controlled day activation reads heading "${afterDateHeading}" focus "${afterDateFocus}"`);

  await main.locator('[data-action="view"][data-view="month"]').click();
  check(await main.locator("h2").textContent() === "December 2026", "returning to month did not update the heading");
  await main.locator('[data-event-id="keynote"]').focus();
  const added = await page.evaluate(() => {
    const calendar = window.eventCalendarFixture.main();
    const data = calendar.getData();
    data.events.push({ id: "added", title: "Added event", start: "2026-12-15T12:00:00Z", end: "2026-12-15T13:00:00Z" });
    calendar.update({ data });
    const focused = document.activeElement?.getAttribute("data-focus-key");
    const afterAdd = document.getElementById("main-calendar").querySelector('[data-event-id="added"]') !== null;
    const kept = document.activeElement?.getAttribute("data-event-id");
    return { focused, afterAdd, kept };
  });
  check(added.focused === "event:keynote:month:2026-12-15" && added.afterAdd && added.kept === "keynote",
    `focus across data update reads ${JSON.stringify(added)}`);
  const fallbackFocus = await page.evaluate(() => {
    const calendar = window.eventCalendarFixture.main();
    const beforeId = document.activeElement?.getAttribute("data-event-id");
    const data = calendar.getData();
    data.events = data.events.filter((event) => event.id !== "keynote" && event.id !== "added");
    calendar.update({ data });
    return {
      beforeId,
      removedFocused: document.activeElement?.getAttribute("data-focus-key"),
      labStill: document.querySelector('#main-calendar [data-event-id="lab"]') !== null,
    };
  });
  check(fallbackFocus.beforeId === "keynote" && fallbackFocus.labStill && fallbackFocus.removedFocused === "view:month",
    `focus fallback after a focused target disappears reads ${JSON.stringify(fallbackFocus)}`);

  // ── Controlled navigation and agenda ────────────────────────────
  await page.evaluate(() => window.eventCalendarFixture.reset());
  await main.locator('[data-action="next"]').click();
  let proposal = await page.evaluate(() => window.eventCalendarFixture.proposals().at(-1));
  const nextProposal = proposal;
  check(proposal?.view === "month" && proposal?.date === "2027-01-15" && proposal?.reason === "next"
    && proposal?.start === "2026-12-27T00:00:00.000Z" && proposal?.end === "2027-02-07T00:00:00.000Z",
  `next month proposed ${JSON.stringify(proposal)}`);
  check(await main.locator("h2").textContent() === "January 2027", "accepting next did not show January 2027");
  await main.locator('[data-action="previous"]').click();
  check(await main.locator("h2").textContent() === "December 2026", "accepting previous did not return to December 2026");
  await main.locator('[data-action="today"]').click();
  proposal = await page.evaluate(() => window.eventCalendarFixture.proposals().at(-1));
  check(proposal?.view === "month" && proposal?.date === "2026-12-15" && proposal?.reason === "today",
    `today proposed ${JSON.stringify(proposal)}`);
  await main.locator('[data-action="view"][data-view="agenda"]').click();
  proposal = await page.evaluate(() => window.eventCalendarFixture.proposals().at(-1));
  check(proposal?.view === "agenda" && proposal?.date === "2026-12-15" && proposal?.reason === "view"
    && proposal?.start === "2026-12-15T00:00:00.000Z" && proposal?.end === "2026-12-22T00:00:00.000Z",
  `agenda view proposed ${JSON.stringify(proposal)}`);
  const agenda = await page.evaluate(() => {
    const root = document.getElementById("main-calendar");
    const groups = [...root.querySelectorAll(".mtrl-event-calendar__agenda-group")];
    return {
      heading: root.querySelector("h2")?.textContent,
      dates: groups.map((group) => group.getAttribute("data-date")),
      firstIds: [...(groups[0]?.querySelectorAll("[data-event-id]") ?? [])].map((node) => node.getAttribute("data-event-id")),
      secondIds: [...(groups[1]?.querySelectorAll("[data-event-id]") ?? [])].map((node) => node.getAttribute("data-event-id")),
      deskCount: root.querySelectorAll('[data-event-id="desk"]').length,
      handoffText: root.querySelector('[data-event-id="handoff"]')?.textContent,
      pressed: [...root.querySelectorAll('[data-action="view"]')].map((node) => node.getAttribute("aria-pressed")),
    };
  });
  check(agenda.heading === "Dec 15 – 21, 2026", `the agenda heading reads "${agenda.heading}"`);
  check(JSON.stringify(agenda.dates) === JSON.stringify(["2026-12-15", "2026-12-16"]),
    `the agenda groups read ${JSON.stringify(agenda.dates)}`);
  check(JSON.stringify(agenda.firstIds) === JSON.stringify(["desk", "keynote", "lab", "handoff"])
    && agenda.secondIds.includes("showcase") && agenda.secondIds.includes("endsMidnight"),
  `the agenda order reads ${JSON.stringify({ first: agenda.firstIds, second: agenda.secondIds })}`);
  check(agenda.deskCount === 1 && agenda.handoffText?.includes("Dec 15, 2026, 11:30 PM")
    && agenda.handoffText?.includes("Dec 16, 2026, 12:30 AM")
    && JSON.stringify(agenda.pressed) === JSON.stringify(["false", "true"]),
  `the agenda multi-day and pressed state reads ${JSON.stringify({ deskCount: agenda.deskCount, handoff: agenda.handoffText, pressed: agenda.pressed })}`);

  await main.locator('[data-event-id="keynote"]').click();
  let activation = await page.evaluate(() => window.eventCalendarFixture.activations().at(-1));
  check(activation?.id === "keynote" && activation?.source === "pointer"
    && activation?.event?.start === "2026-12-15T09:00:00.000Z"
    && await page.evaluate(() => window.eventCalendarFixture.statusText()) === "Selected event: Opening keynote",
  `pointer activation reads ${JSON.stringify(activation)}`);
  await main.locator('[data-action="view"][data-view="month"]').click();
  await main.locator('[data-event-id="lab"]').focus();
  await page.keyboard.press("Enter");
  activation = await page.evaluate(() => window.eventCalendarFixture.activations().at(-1));
  check(activation?.id === "lab" && activation?.source === "keyboard"
    && await page.evaluate(() => window.eventCalendarFixture.statusText()) === "Selected event: Hands-on lab",
  `keyboard activation reads ${JSON.stringify(activation)}`);

  // ── DST, repeated and missing local hours, midnight gap ─────────
  const dst = page.locator("#dst-calendar");
  const repeated = await page.evaluate(() => {
    const root = document.getElementById("dst-calendar");
    const first = root.querySelector('[data-event-id="first"]');
    const second = root.querySelector('[data-event-id="second"]');
    return {
      heading: root.querySelector("h2")?.textContent,
      firstLabel: first?.getAttribute("aria-label"),
      secondLabel: second?.getAttribute("aria-label"),
      firstStart: first?.getAttribute("data-start"),
      secondStart: second?.getAttribute("data-start"),
      firstText: first?.textContent,
      secondText: second?.textContent,
      sameCell: first?.closest('[role="gridcell"]')?.getAttribute("data-date") === second?.closest('[role="gridcell"]')?.getAttribute("data-date"),
      cell: first?.closest('[role="gridcell"]')?.getAttribute("data-date"),
    };
  });
  check(repeated.heading === "November 2026" && repeated.sameCell && repeated.cell === "2026-11-01"
    && repeated.firstLabel?.includes("1:30 AM EDT") && repeated.secondLabel?.includes("1:30 AM EST")
    && repeated.firstStart === "2026-11-01T05:30:00.000Z" && repeated.secondStart === "2026-11-01T06:30:00.000Z"
    && repeated.firstText?.includes("1:30 AM") && repeated.secondText?.includes("1:30 AM"),
  `the repeated fall hour reads ${JSON.stringify(repeated)}`);

  const spring = await page.evaluate(() => {
    const calendar = window.eventCalendarFixture.dst();
    calendar.setOptions({ date: "2026-03-08" });
    const root = calendar.element;
    const event = root.querySelector('[data-event-id="spring"]');
    const label = event?.getAttribute("aria-label");
    const text = event?.textContent;
    calendar.setOptions({ view: "agenda", agendaDays: 1 });
    const range = calendar.getRange();
    return {
      heading: root.querySelector("h2")?.textContent,
      label,
      text,
      agendaText: root.querySelector('[data-event-id="spring"]')?.textContent,
      start: range.start.toISOString(),
      end: range.end.toISOString(),
    };
  });
  check(spring.heading === "Mar 8, 2026" && spring.start === "2026-03-08T05:00:00.000Z"
    && spring.end === "2026-03-09T04:00:00.000Z"
    && spring.label?.includes("1:30 AM EST") && spring.label?.includes("3:30 AM EDT")
    && spring.agendaText?.includes("1:30 AM – 3:30 AM"),
  `the missing spring hour reads ${JSON.stringify(spring)}`);

  const midnightGap = await page.evaluate(() => {
    const calendar = window.eventCalendarFixture.dst();
    calendar.setOptions({ timeZone: "America/Santiago", date: "2026-09-06", view: "agenda", agendaDays: 1 });
    const range = calendar.getRange();
    return {
      zone: calendar.getOptions().timeZone,
      date: calendar.getOptions().date,
      start: range.start.toISOString(),
      end: range.end.toISOString(),
    };
  });
  check(midnightGap.zone === "America/Santiago" && midnightGap.date === "2026-09-06"
    && midnightGap.start === "2026-09-06T04:00:00.000Z"
    && midnightGap.end === "2026-09-07T03:00:00.000Z",
  `the midnight DST gap range reads ${JSON.stringify(midnightGap)}`);

  // ── Element wrapper: shadow styles, forwarding, focus, reconnect
  const elementState = await page.evaluate(() => {
    const host = window.eventCalendarFixture.element();
    const shadow = host.shadowRoot;
    const root = shadow?.querySelector(".mtrl-event-calendar");
    const next = shadow?.querySelector('[data-action="next"]');
    const heading = shadow?.querySelector("h2");
    const headers = [...(shadow?.querySelectorAll('[role="columnheader"]') ?? [])].map((node) => node.textContent);
    return {
      tag: host.tagName,
      display: getComputedStyle(host).display,
      hasRoot: Boolean(root),
      ariaLabel: root?.getAttribute("aria-label"),
      heading: heading?.textContent,
      firstHeader: headers[0],
      eventCount: shadow?.querySelectorAll("[data-event-id]").length,
      nextDisplay: next ? getComputedStyle(next).display : "",
      nextWidth: next?.getBoundingClientRect().width ?? 0,
      nextClass: next?.className ?? "",
    };
  });
  check(elementState.tag === "M-EVENT-CALENDAR" && elementState.display === "block" && elementState.hasRoot
    && elementState.ariaLabel === "Element schedule" && elementState.heading === "December 2026"
    && elementState.firstHeader === "Mon" && elementState.eventCount > 0,
  `the element shadow render reads ${JSON.stringify(elementState)}`);
  check(elementState.nextClass.includes("mtrl-icon-button") && /^(inline-)?flex$/.test(elementState.nextDisplay)
    && elementState.nextWidth > 0,
  `the element shadow core icon button style reads ${JSON.stringify({ display: elementState.nextDisplay, width: elementState.nextWidth, cls: elementState.nextClass })}`);

  const elementInteractions = await page.evaluate(() => {
    const host = window.eventCalendarFixture.element();
    const shadow = host.shadowRoot;
    shadow.querySelector('[data-action="next"]').click();
    const headingAfterNext = shadow.querySelector("h2")?.textContent;
    const proposal = window.eventCalendarFixture.elementProposals().at(-1);
    const day = shadow.querySelector('[data-action="day"][data-date="2027-01-15"]');
    day?.focus();
    const activeKey = shadow.activeElement?.getAttribute("data-focus-key") ?? document.activeElement?.getAttribute("data-focus-key");
    const calendar = host.component;
    const data = calendar.getData();
    data.events.push({ id: "extra", title: "Extra", start: "2027-01-15T15:00:00Z", end: "2027-01-15T16:00:00Z" });
    host.data = data;
    const activeAfter = shadow.activeElement?.getAttribute("data-focus-key") ?? document.activeElement?.getAttribute("data-focus-key");
    const eventButton = shadow.querySelector('[data-event-id="planning"]');
    eventButton?.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true, detail: 1 }));
    const activation = window.eventCalendarFixture.elementActivations().at(-1);
    return { headingAfterNext, proposal, activeKey, activeAfter, activationId: activation?.id, activationSource: activation?.source };
  });
  check(elementInteractions.headingAfterNext === "January 2027"
    && elementInteractions.proposal?.view === "month" && elementInteractions.proposal?.date === "2027-01-15"
    && elementInteractions.proposal?.reason === "next",
  `the element rangechange forwarding reads ${JSON.stringify(elementInteractions)}`);
  check(elementInteractions.activeKey === "day:2027-01-15" && elementInteractions.activeAfter === "day:2027-01-15",
    `the element focus across updates reads ${JSON.stringify({ before: elementInteractions.activeKey, after: elementInteractions.activeAfter })}`);
  check(elementInteractions.activationId === "planning" && elementInteractions.activationSource === "pointer",
    `the element eventactivate forwarding reads ${JSON.stringify(elementInteractions)}`);

  const reconnect = await page.evaluate(async () => {
    const host = window.eventCalendarFixture.element();
    const fixture = window.eventCalendarFixture;
    const saved = fixture.main().getData();
    const previousProposals = fixture.elementProposals().length;
    host.remove();
    await Promise.resolve();
    await Promise.resolve();
    const disconnected = !host.shadowRoot.querySelector(".mtrl-event-calendar");
    document.getElementById("fixture").append(host);
    await Promise.resolve();
    const rebuilt = host.shadowRoot.querySelector(".mtrl-event-calendar") !== null
      && host.shadowRoot.querySelector("h2")?.textContent === "December 2026";
    host.data = saved;
    await Promise.resolve();
    const hasEvents = host.shadowRoot.querySelector('[data-event-id="keynote"]') !== null;
    host.shadowRoot.querySelector('[data-action="next"]').click();
    const heading = host.shadowRoot.querySelector("h2")?.textContent;
    const proposals = fixture.elementProposals();
    return { disconnected, rebuilt, hasEvents, heading, advanced: proposals.length > previousProposals };
  });
  check(reconnect.disconnected && reconnect.rebuilt && reconnect.hasEvents && reconnect.heading === "January 2027" && reconnect.advanced,
    `the element reconnect reads ${JSON.stringify(reconnect)}`);

  // ── Factory destroy cleanup ─────────────────────────────────────
  const destroyed = await page.evaluate(() => {
    const calendar = window.eventCalendarFixture.cleanup();
    const element = calendar.element;
    const before = element.querySelectorAll('[data-action], [data-event-id]').length;
    calendar.destroy();
    const after = element.children.length;
    calendar.destroy();
    calendar.update({ data: { events: [] } });
    return { before, after, still: element.children.length };
  });
  check(destroyed.before > 0 && destroyed.after === 0 && destroyed.still === 0,
    `factory destroy cleanup reads ${JSON.stringify(destroyed)}`);

  // ── Reflow and themes / forced colours ──────────────────────────
  await page.setViewportSize({ width: 320, height: 700 });
  await page.evaluate(() => window.eventCalendarFixture.reset());
  const narrowMonth = await page.evaluate(() => {
    const root = document.getElementById("main-calendar");
    const rootEl = root;
    const rect = rootEl.getBoundingClientRect();
    const day = root.querySelector('[role="gridcell"]').getBoundingClientRect();
    const event = root.querySelector('[data-event-id="desk"]').getBoundingClientRect();
    return {
      viewport: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      rootLeft: rect.left,
      rootRight: rect.right,
      rootWidth: rect.width,
      rootScroll: rootEl.scrollWidth,
      rootClient: rootEl.clientWidth,
      dayWidth: day.width,
      eventWidth: event.width,
      overflowX: getComputedStyle(rootEl).overflowX,
    };
  });
  check(narrowMonth.scrollWidth <= 320 && narrowMonth.rootLeft >= 0 && narrowMonth.rootRight <= 320
    && narrowMonth.dayWidth > 0 && narrowMonth.eventWidth > 0
    && narrowMonth.rootScroll <= narrowMonth.rootClient + 1,
  `the narrow month reflow reads ${JSON.stringify(narrowMonth)}`);
  await main.locator('[data-action="view"][data-view="agenda"]').click();
  const narrowAgenda = await page.evaluate(() => {
    const root = document.getElementById("main-calendar");
    return {
      viewport: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      rootScroll: root.scrollWidth,
      rootClient: root.clientWidth,
      agendaEvents: root.querySelectorAll(".mtrl-event-calendar__event--agenda").length,
    };
  });
  check(narrowAgenda.scrollWidth <= 320 && narrowAgenda.agendaEvents > 0
    && narrowAgenda.rootScroll <= narrowAgenda.rootClient + 1,
  `the narrow agenda reflow reads ${JSON.stringify(narrowAgenda)}`);
  await page.setViewportSize({ width: 1000, height: 800 });
  await page.evaluate(() => window.eventCalendarFixture.main().setOptions({ view: "month", date: "2026-12-15" }));

  const themes = await page.evaluate(() => {
    const fixture = window.eventCalendarFixture;
    const root = () => document.getElementById("main-calendar");
    fixture.setTheme("baseline");
    const light = { color: getComputedStyle(root()).color, bg: getComputedStyle(root()).backgroundColor, token: getComputedStyle(document.documentElement).getPropertyValue("--mtrl-sys-color-primary").trim() };
    fixture.setTheme("baseline", undefined, "dark");
    const dark = { color: getComputedStyle(root()).color, bg: getComputedStyle(root()).backgroundColor };
    fixture.setTheme("highcontrast", "high");
    const high = { color: getComputedStyle(root()).color, bg: getComputedStyle(root()).backgroundColor };
    fixture.setTheme("baseline");
    return { light, dark, high };
  });
  check(themes.light.color !== themes.dark.color && themes.light.bg !== themes.dark.bg
    && /^rgb/.test(themes.high.color) && /^rgb/.test(themes.high.bg) && themes.light.token.length > 0,
  `the themes read ${JSON.stringify(themes)}`);

  await page.emulateMedia({ forcedColors: "active" });
  const forced = await page.evaluate(() => {
    window.eventCalendarFixture.setTheme("baseline");
    const root = document.getElementById("main-calendar");
    const event = root?.querySelector('[data-event-id="keynote"]');
    const day = root?.querySelector('[role="gridcell"] [data-action="day"]');
    if (!root || !event || !day) {
      return { missing: !root ? "root" : !event ? "event" : "day cell" };
    }
    return {
      missing: null,
      dayExists: true,
      eventExists: true,
      color: getComputedStyle(root).color,
      bg: getComputedStyle(root).backgroundColor,
      border: getComputedStyle(root).borderTopColor,
      eventColor: getComputedStyle(event).color,
      eventBorder: getComputedStyle(event).borderInlineStartColor,
      dayColor: getComputedStyle(day).color,
    };
  });
  check(forced.missing === null && forced.dayExists === true && forced.eventExists === true
    && /^rgb\((0, 0, 0|255, 255, 255)\)$/.test(forced.color) && /^rgb\((0, 0, 0|255, 255, 255)\)$/.test(forced.eventColor)
    && /^rgb\((0, 0, 0|255, 255, 255)\)$/.test(forced.dayColor) && forced.eventBorder !== "rgba(0, 0, 0, 0)",
  `forced colours read ${JSON.stringify(forced)}`);
  await page.emulateMedia({ forcedColors: "none" });
  await page.evaluate(() => window.eventCalendarFixture.setTheme("baseline"));

  const identity = await page.evaluate(() => {
    const ids = [...document.querySelectorAll("[id]")].map((node) => node.id);
    return ids.filter((id, at) => ids.indexOf(id) !== at);
  });
  check(identity.length === 0, `duplicate ids: ${identity.join(", ")}`);
  check(errors.length === 0, `page errors: ${errors.join("; ")}`);

  console.log("Event calendar browser conformance");
  console.log(`Month: "${heading}" with ${grid.cellCount} grid cells; all-day covers ${allDayDays.days.join(", ")}; overlapping events visible; handoff covers ${crossings.handoff.join(" / ")}.`);
  console.log(`Keyboard: arrows/Home/End moved focus; Enter proposed ${dateProposal?.view} at ${dateProposal?.date}; focus survived data updates and fell back to ${fallbackFocus.removedFocused}.`);
  console.log(`Controlled navigation: next ${nextProposal?.date}; agenda groups ${agenda.dates.join(" / ")}; activations ${activation?.id} (${activation?.source}) with caller status.`);
  console.log(`DST: repeated hour ${repeated.cell} EDITED/EST labels; spring range ${spring.start} to ${spring.end}; midnight gap ${midnightGap.start} to ${midnightGap.end}.`);
  console.log(`Element: shadow heading "${elementState.heading}", next to "${elementInteractions.headingAfterNext}", reconnect "${reconnect.heading}", destroy emptied ${destroyed.before} controls.`);
  console.log(`Reflow 320px: month scroll ${narrowMonth.scrollWidth}, agenda scroll ${narrowAgenda.scrollWidth}; forced colours ${forced.color}; page errors ${errors.length}.`);

  if (failures.length > 0) {
    console.error(`\n${failures.length} event calendar check ${failures.length === 1 ? "failure" : "failures"}:`);
    for (const failure of failures) console.error(`- ${failure}`);
    process.exitCode = 1;
  } else {
    console.log("All event calendar checks passed.");
  }
} finally {
  await browser?.close();
  await server.close();
}
