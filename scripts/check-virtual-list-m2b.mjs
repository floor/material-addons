// M2b virtual list browser conformance: action/control path, Search,
// Sortable, Transition and Carousel, in Chromium and WebKit.

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function checkActions(page, name, check) {
  const initial = await page.evaluate(() => {
    const host = document.getElementById("actions");
    const row = host.querySelector("[data-id='act-0']");
    const action = row?.querySelector(":scope > .mtrl-list__action");
    const control = row?.querySelector(".mtrl-list__control");
    const headline = row?.querySelector(".mtrl-list__headline");
    const supporting = row?.querySelector(".mtrl-list__supporting");
    const disabled = host.querySelector("[data-id='act-2'] .mtrl-list__action");
    const style = action && getComputedStyle(action);
    const controlStyle = control && getComputedStyle(control);
    return {
      actions: host.querySelectorAll(".mtrl-list__action").length,
      rows: host.querySelectorAll(".mtrl-list__item").length,
      interactive: row?.classList.contains("mtrl-list__item--interactive"),
      type: action?.type,
      labelledby: action?.getAttribute("aria-labelledby") === headline?.id,
      describedby: action?.getAttribute("aria-describedby") === supporting?.id,
      pressed: action?.getAttribute("aria-pressed"),
      disabled: disabled?.disabled,
      containsControl: action?.contains(control) ?? null,
      controlZ: controlStyle?.zIndex,
      actionPosition: style?.position,
      actionWidth: style?.width === style?.width ? true : false,
      borderless: action?.querySelector("span,svg,i") === null,
    };
  });
  check(initial.actions > 0 && initial.actions === initial.rows,
    `${name}: action path mounts one action per row ${JSON.stringify(initial)}`);
  check(initial.interactive && initial.type === "button" && initial.labelledby && initial.describedby
    && initial.pressed === null && initial.disabled === true && initial.containsControl === false
    && initial.controlZ === "1" && initial.actionPosition === "absolute" && initial.borderless,
  `${name}: action button anatomy reads ${JSON.stringify(initial)}`);

  await page.locator("#actions [data-id='act-0'] > .mtrl-list__action").click();
  await page.locator("#actions [data-id='act-0'] .mtrl-list__control").click();
  const activation = await page.evaluate(() => ({
    log: [...window.virtualListM2bFixture.actions.log],
    clicks: window.virtualListM2bFixture.actions.clicks(),
  }));
  check(activation.log.length === 1 && activation.log[0].id === "act-0" && activation.log[0].index === 0
    && activation.log[0].tag === "click" && activation.clicks === 1,
  `${name}: action and real control act independently ${JSON.stringify(activation)}`);

  // Disabled row action does not activate.
  await page.evaluate(() => document.querySelector("#actions [data-id='act-2'] .mtrl-list__action")?.click());
  const disabledLog = await page.evaluate(() => window.virtualListM2bFixture.actions.log.length);
  check(disabledLog === 1, `${name}: disabled row action fired ${disabledLog - 1} times`);

  // Focus parking and stable-ID restoration for a real control and the action.
  const parking = await page.evaluate(async () => {
    const fixture = window.virtualListM2bFixture.actions;
    const host = document.getElementById("actions");
    const viewport = host.querySelector(".mtrl-virtual-list-engine-viewport");
    const tick = () => new Promise((resolve) => setTimeout(resolve, 30));
    const result = {};
    let control = host.querySelector("[data-id='act-0'] .mtrl-list__control");
    control.focus();
    fixture.list.scrollToIndex(160, "start");
    await tick();
    result.controlParked = document.activeElement === viewport;
    result.controlGone = host.querySelector("[data-id='act-0']") === null;
    fixture.list.scrollToIndex(0, "start");
    await tick();
    control = host.querySelector("[data-id='act-0'] .mtrl-list__control");
    result.controlRestored = document.activeElement === control;

    const action = host.querySelector("[data-id='act-0'] > .mtrl-list__action");
    action.focus();
    fixture.list.scrollToIndex(160, "start");
    await tick();
    result.actionParked = document.activeElement === viewport;
    fixture.list.scrollToIndex(0, "start");
    await tick();
    const restoredAction = host.querySelector("[data-id='act-0'] > .mtrl-list__action");
    result.actionRestored = document.activeElement === restoredAction;

    // Focus moved away while parked is not stolen when the row returns.
    restoredAction.focus();
    fixture.list.scrollToIndex(160, "start");
    await tick();
    const outside = document.createElement("button");
    outside.textContent = "Outside";
    document.body.append(outside);
    outside.focus();
    fixture.list.scrollToIndex(0, "start");
    await tick();
    result.outsideKept = document.activeElement === outside;
    outside.remove();

    // Removing the focused row parks focus on the viewport, never restores a missing ID.
    const removedAction = host.querySelector("[data-id='act-0'] > .mtrl-list__action");
    removedAction.focus();
    fixture.list.removeItem("act-0");
    await tick();
    result.removedParked = document.activeElement === viewport;
    result.removedGone = host.querySelector("[data-id='act-0']") === null;
    return result;
  });
  check(parking.controlParked && parking.controlGone && parking.controlRestored
    && parking.actionParked && parking.actionRestored && parking.outsideKept
    && parking.removedParked && parking.removedGone,
  `${name}: action focus parking reads ${JSON.stringify(parking)}`);

  // The same parking and restoration in a shadow root.
  const shadowParking = await page.evaluate(async () => {
    const api = window.virtualListM2bApi;
    const host = document.createElement("div");
    host.style.cssText = "width:320px;height:224px";
    document.body.append(host);
    const shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = ".mtrl-virtual-list{position:relative;inline-size:100%;block-size:100%;overflow:clip}.mtrl-virtual-list-engine-viewport{inline-size:100%;block-size:100%}";
    const container = document.createElement("div");
    container.style.cssText = "width:320px;height:224px";
    shadow.append(style, container);
    const items = Array.from({ length: 120 }, (_, index) => {
      const control = document.createElement("button");
      control.type = "button";
      control.className = "mtrl-list__control";
      control.textContent = "Go";
      control.setAttribute("aria-label", `Shadow control ${index}`);
      return {
        id: `shadow-${index}`,
        headline: `Shadow ${index}`,
        trailing: { type: "control", content: control },
      };
    });
    const list = api.createVirtualList({ container, ariaLabel: "Shadow actions", items }, [api.materialActions({ onAction: () => {} })]);
    let control = null;
    for (let attempt = 0; attempt < 30 && !control; attempt++) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      control = container.querySelector("[data-id='shadow-0'] .mtrl-list__control");
    }
    if (!control) throw new Error(JSON.stringify({ rows: container.querySelectorAll(".mtrl-virtual-list-engine-item").length, total: list.total, html: container.innerHTML.slice(0, 400) }));
    const viewport = container.querySelector(".mtrl-virtual-list-engine-viewport");
    const tick = () => new Promise((resolve) => setTimeout(resolve, 30));
    control.focus();
    const initialFocused = shadow.activeElement === control;
    list.scrollToIndex(80, "start");
    await tick();
    const parked = shadow.activeElement === viewport;
    list.scrollToIndex(0, "start");
    await tick();
    control = container.querySelector("[data-id='shadow-0'] .mtrl-list__control");
    const restored = shadow.activeElement === control;
    list.destroy();
    host.remove();
    return { initialFocused, parked, restored };
  });
  check(shadowParking.initialFocused && shadowParking.parked && shadowParking.restored,
    `${name}: shadow action focus parking reads ${JSON.stringify(shadowParking)}`);
}

async function checkSearch(page, name, check) {
  const input = page.locator("#search-bar input");
  await input.click();
  await page.keyboard.type("Contact 1");
  await page.waitForFunction(() => window.virtualListM2bFixture.search.list.getQuery() === "Contact 1");
  const typed = await page.evaluate(() => {
    const fixture = window.virtualListM2bFixture.search;
    const input = document.querySelector("#search-bar input");
    const expected = fixture.items.filter((item) => JSON.stringify(item).toLowerCase().includes("contact 1")).length;
    const tokens = {};
    const probe = document.createElement("span");
    document.body.append(probe);
    for (const role of ["tertiary-container", "on-tertiary-container"]) {
      probe.style.color = `var(--mtrl-sys-color-${role})`;
      tokens[role] = getComputedStyle(probe).color;
    }
    probe.remove();
    const marks = [...document.querySelectorAll("#search mark.mtrl-virtual-list-engine-search-match")];
    const mark = marks[0];
    const style = mark && getComputedStyle(mark);
    return {
      value: input.value,
      caret: input.selectionStart,
      caretEnd: input.selectionEnd,
      focused: document.activeElement === input,
      total: fixture.list.total,
      expected,
      status: fixture.status.textContent,
      marks: marks.length,
      inText: marks.every((m) => m.closest(".mtrl-list__text") !== null),
      inControls: document.querySelectorAll("#search .mtrl-list__trailing mark, #search .mtrl-list__control mark").length,
      markText: mark?.textContent,
      background: style?.backgroundColor,
      color: style?.color,
      tokens,
    };
  });
  check(typed.value === "Contact 1" && typed.caret === typed.value.length && typed.caretEnd === typed.value.length
    && typed.focused,
  `${name}: search preserves input focus and caret ${JSON.stringify(typed)}`);
  check(typed.total === typed.expected && typed.status === `${typed.expected} results`,
    `${name}: search filter count reads ${JSON.stringify({ total: typed.total, expected: typed.expected, status: typed.status })}`);
  check(typed.marks > 0 && typed.inText && typed.inControls === 0 && typed.markText === "Contact 1"
    && typed.background === typed.tokens["tertiary-container"]
    && typed.color === typed.tokens["on-tertiary-container"],
  `${name}: search highlight reads ${JSON.stringify(typed)}`);

  // Recycled marks on scroll, then a query that matches supporting text.
  await input.fill("Contact");
  await page.waitForFunction(() => document.querySelector("#search .mtrl-list__headline mark"));
  await page.evaluate(() => window.virtualListM2bFixture.search.list.scrollToIndex(80, "start"));
  await page.waitForFunction(() => document.querySelector("#search [data-id='sr-80']"));
  const recycled = await page.evaluate(() => {
    const rows = [...document.querySelectorAll("#search .mtrl-virtual-list-engine-item")];
    return {
      count: rows.length,
      everyHeadlineMarked: rows.every((row) => row.querySelector(".mtrl-list__headline mark")?.textContent === "Contact"),
      stale: rows.some((row) => row.querySelectorAll("mark").length !== 1),
      controlMarks: document.querySelectorAll("#search .mtrl-list__trailing mark").length,
    };
  });
  check(recycled.count > 0 && recycled.everyHeadlineMarked && !recycled.stale && recycled.controlMarks === 0,
    `${name}: recycled search marks read ${JSON.stringify(recycled)}`);

  await input.fill("Team 2");
  await page.waitForFunction(() => window.virtualListM2bFixture.search.list.getQuery() === "Team 2");
  const supporting = await page.evaluate(() => {
    const fixture = window.virtualListM2bFixture.search;
    const expected = fixture.items.filter((item) => JSON.stringify(item).toLowerCase().includes("team 2")).length;
    const marks = [...document.querySelectorAll("#search mark.mtrl-virtual-list-engine-search-match")];
    return {
      total: fixture.list.total,
      expected,
      status: fixture.status.textContent,
      marks: marks.length,
      supportingMarks: marks.every((mark) => mark.closest(".mtrl-list__supporting") !== null && mark.textContent === "Team 2"),
      staleContact: [...document.querySelectorAll("#search mark")].some((mark) => mark.textContent.includes("Contact")),
    };
  });
  check(supporting.total === supporting.expected && supporting.status === `${supporting.expected} results`
    && supporting.marks > 0 && supporting.supportingMarks && !supporting.staleContact,
  `${name}: supporting-text search reads ${JSON.stringify(supporting)}`);

  // IME composition does not filter until compositionend.
  const composing = await page.evaluate(async () => {
    const input = document.querySelector("#search-bar input");
    const fixture = window.virtualListM2bFixture.search;
    const before = fixture.list.getQuery();
    const fire = (target, type) => target.dispatchEvent(new (type.startsWith("composition") ? CompositionEvent : Event)(type, { bubbles: true }));
    fire(input, "compositionstart");
    input.value = "Contact 3";
    fire(input, "input");
    await new Promise((resolve) => setTimeout(resolve, 20));
    const during = fixture.list.getQuery();
    fire(input, "compositionend");
    await new Promise((resolve) => setTimeout(resolve, 20));
    return { before, during, after: fixture.list.getQuery(), total: fixture.list.total };
  });
  check(composing.before === "Team 2" && composing.during === "Team 2"
    && composing.after === "Contact 3" && composing.total > 0,
  `${name}: search IME composition reads ${JSON.stringify(composing)}`);

  // Core Search clear button clears the list and keeps the caret in the field.
  await page.locator("#search-bar .mtrl-search__clear-button").click();
  await page.waitForFunction(() => window.virtualListM2bFixture.search.list.getQuery() === "");
  const cleared = await page.evaluate(() => {
    const fixture = window.virtualListM2bFixture.search;
    const input = document.querySelector("#search-bar input");
    return {
      total: fixture.list.total,
      status: fixture.status.textContent,
      value: input.value,
      focused: document.activeElement === input,
    };
  });
  check(cleared.total === 120 && cleared.status === "" && cleared.value === "" && cleared.focused,
    `${name}: search clear reads ${JSON.stringify(cleared)}`);

  // Navigate mode: setQuery, next/prev match, current mark.
  const navInput = page.locator("#search-nav-bar input");
  await navInput.fill("Contact 1");
  await page.waitForFunction(() => window.virtualListM2bFixture.nav.list.getMatches().length > 0);
  const navStart = await page.evaluate(() => {
    const fixture = window.virtualListM2bFixture.nav;
    return {
      query: fixture.list.getQuery(),
      matches: fixture.list.getMatches().length,
      status: document.querySelector(".mtrl-virtual-list__search-status:not(#search-status)")?.textContent ?? "",
      current: document.querySelectorAll("#search-nav mark.mtrl-virtual-list-engine-search-match--current").length,
    };
  });
  await page.evaluate(() => window.virtualListM2bFixture.nav.list.nextMatch());
  await page.waitForFunction(() => document.querySelector("#search-nav mark.mtrl-virtual-list-engine-search-match--current"));
  const navNext = await page.evaluate(() => ({
    current: document.querySelectorAll("#search-nav mark.mtrl-virtual-list-engine-search-match--current").length,
    index: [...document.querySelectorAll("#search-nav .mtrl-virtual-list-engine-item")].findIndex((row) => row.querySelector("mark.mtrl-virtual-list-engine-search-match--current")),
  }));
  await page.evaluate(() => window.virtualListM2bFixture.nav.list.prevMatch());
  const navPrev = await page.evaluate(() => document.querySelectorAll("#search-nav mark.mtrl-virtual-list-engine-search-match--current").length);
  check(navStart.query === "Contact 1" && navStart.matches > 0 && navStart.status.includes("results")
    && navNext.current > 0 && navPrev > 0,
  `${name}: navigate search reads ${JSON.stringify({ navStart, navNext, navPrev })}`);

  // Search + Groups: filter grouped rows, headers follow, clear restores.
  const groupInput = page.locator("#search-groups-bar input");
  await groupInput.fill("Volunteer 6");
  await page.waitForFunction(() => window.virtualListM2bFixture.searchGroups.list.getQuery() === "Volunteer 6");
  const grouped = await page.evaluate(() => {
    const fixture = window.virtualListM2bFixture.searchGroups;
    const expected = fixture.list.getMatches().length;
    const headers = [...document.querySelectorAll("#search-groups .mtrl-virtual-list-engine-group-header")]
      .map((header) => header.textContent.trim());
    const rows = [...document.querySelectorAll("#search-groups .mtrl-virtual-list-engine-item")]
      .filter((row) => row.querySelector(".mtrl-list__headline"));
    return {
      total: fixture.list.total,
      expected,
      headers,
      rows: rows.length,
      allMatch: rows.every((row) => row.querySelector(".mtrl-list__headline")?.textContent.includes("Volunteer 6")),
      marks: document.querySelectorAll("#search-groups .mtrl-list__headline mark").length,
    };
  });
  check(grouped.total === grouped.expected && grouped.total > 0 && grouped.allMatch
    && grouped.headers.includes("Volunteers") && !grouped.headers.includes("Workshops")
    && grouped.marks > 0,
  `${name}: Search + Groups filtered view reads ${JSON.stringify(grouped)}`);
  await page.locator("#search-groups-bar .mtrl-search__clear-button").click();
  await page.waitForFunction(() => window.virtualListM2bFixture.searchGroups.list.getQuery() === "");
  const groupRestored = await page.evaluate(() => ({
    total: window.virtualListM2bFixture.searchGroups.list.total,
    headers: [...document.querySelectorAll("#search-groups .mtrl-virtual-list-engine-group-header")]
      .map((header) => header.textContent.trim()),
  }));
  check(groupRestored.total === 100 && groupRestored.headers.includes("Workshops"),
    `${name}: Search + Groups restored top reads ${JSON.stringify(groupRestored)}`);
  await page.evaluate(() => window.virtualListM2bFixture.searchGroups.list.scrollToIndex(50, "start"));
  await page.waitForFunction(() => document.querySelector("#search-groups [data-id='grp-50']"));
  const groupRestoredBottom = await page.evaluate(() => ({
    headers: [...document.querySelectorAll("#search-groups .mtrl-virtual-list-engine-group-header")]
      .map((header) => header.textContent.trim()),
    rows: document.querySelectorAll("#search-groups [data-id^='grp-']").length,
  }));
  check(groupRestoredBottom.headers.includes("Volunteers") && groupRestoredBottom.rows > 0,
    `${name}: Search + Groups restored bottom reads ${JSON.stringify(groupRestoredBottom)}`);
}

async function dragBox(page, locator) {
  const box = await locator.boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box };
}

async function checkSortable(page, name, check) {
  const handle = page.locator("#sortable [data-id='sort-0'] .mtrl-virtual-list__sort-handle");
  const geometry = await page.evaluate(() => {
    const handle = document.querySelector("#sortable .mtrl-virtual-list__sort-handle");
    const svg = handle?.querySelector("svg");
    const box = handle?.getBoundingClientRect();
    const icon = svg?.getBoundingClientRect();
    return {
      box: box && { width: box.width, height: box.height },
      icon: icon && { width: icon.width, height: icon.height },
      title: handle?.title,
      hidden: handle?.getAttribute("aria-hidden"),
      roleDescription: document.querySelector("#sortable [data-id='sort-0']")?.getAttribute("aria-roledescription"),
    };
  });
  check(Math.round(geometry.box.width) === 48 && Math.round(geometry.box.height) === 48
    && Math.round(geometry.icon.width) === 24 && Math.round(geometry.icon.height) === 24
    && geometry.title === "Reorder Task 0" && geometry.hidden === "true"
    && geometry.roleDescription === "sortable item",
  `${name}: sort handle geometry reads ${JSON.stringify(geometry)}`);

  // Pointer drag: ghost is inert, unnamed, free of copied IDs, and themed.
  const start = await dragBox(page, handle);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x, start.y + 12, { steps: 4 });
  await page.waitForFunction(() => document.querySelector("#sortable .mtrl-virtual-list__sort-ghost"));
  const ghost = await page.evaluate(() => {
    const ghost = document.querySelector("#sortable .mtrl-virtual-list__sort-ghost");
    const source = document.querySelector("#sortable .mtrl-virtual-list-engine-item--drag-source");
    const style = getComputedStyle(ghost);
    const before = getComputedStyle(ghost, "::before");
    return {
      inert: ghost.hasAttribute("inert"),
      hidden: ghost.getAttribute("aria-hidden"),
      noId: !ghost.hasAttribute("id") && ghost.querySelectorAll("[id]").length === 0,
      noNames: !ghost.hasAttribute("aria-label") && !ghost.hasAttribute("aria-labelledby")
        && !ghost.hasAttribute("aria-describedby") && !ghost.hasAttribute("aria-roledescription")
        && ghost.querySelectorAll("[aria-label],[aria-labelledby],[aria-describedby]").length === 0,
      noIdentity: !ghost.hasAttribute("data-id") && !ghost.hasAttribute("data-index") && !ghost.hasAttribute("role"),
      rowClass: ghost.classList.contains("mtrl-list__item")
        && ghost.classList.contains("mtrl-list__item--two-line"),
      className: ghost.className,
      position: style.position,
      pointerEvents: style.pointerEvents,
      shadow: style.boxShadow,
      radius: style.borderTopLeftRadius,
      mediumToken: (() => {
        const probe = document.createElement("div");
        probe.style.borderTopLeftRadius = "var(--mtrl-sys-shape-corner-medium)";
        document.body.append(probe);
        const value = getComputedStyle(probe).borderTopLeftRadius;
        probe.remove();
        return value;
      })(),
      beforeOpacity: parseFloat(before.opacity),
      sourceHidden: source ? getComputedStyle(source).opacity : null,
      rootBound: Boolean(ghost.closest("#sortable .mtrl-virtual-list")),
    };
  });
  check(ghost.inert && ghost.hidden === "true" && ghost.noId && ghost.noNames && ghost.noIdentity
    && ghost.rowClass && ghost.position === "absolute" && ghost.pointerEvents === "none"
    && ghost.shadow !== "none" && ghost.radius === ghost.mediumToken
    && ghost.beforeOpacity > 0.1 && ghost.sourceHidden === "0" && ghost.rootBound,
  `${name}: sortable ghost reads ${JSON.stringify(ghost)}`);

  await page.mouse.move(start.x, start.y + 40, { steps: 6 });
  await page.waitForFunction(() => window.virtualListM2bFixture.sortable.log.some((entry) => entry.type === "move"));
  await page.mouse.up();
  await page.waitForFunction(() => window.virtualListM2bFixture.sortable.log.filter((entry) => entry.type === "end").length === 1);
  await page.waitForFunction(() => document.querySelector("#sortable .mtrl-virtual-list__sort-ghost") === null);
  const dropped = await page.evaluate(() => ({
    log: [...window.virtualListM2bFixture.sortable.log],
    order: window.virtualListM2bFixture.sortable.items().slice(0, 3).map((item) => item.id),
    ghost: Boolean(document.querySelector("#sortable .mtrl-virtual-list__sort-ghost")),
    source: document.querySelectorAll("#sortable .mtrl-virtual-list-engine-item--drag-source").length,
  }));
  check(dropped.log.filter((entry) => entry.type === "end").length === 1
    && dropped.order[0] === "sort-1" && dropped.order[1] === "sort-0"
    && !dropped.ghost && dropped.source === 0,
  `${name}: pointer sort persists once ${JSON.stringify(dropped)}`);

  // Pointer Escape cancels and keeps order.
  const beforeCancel = await page.evaluate(() => window.virtualListM2bFixture.sortable.items().map((item) => item.id));
  const handleAgain = page.locator("#sortable .mtrl-virtual-list__sort-handle").first();
  const box2 = await dragBox(page, handleAgain);
  await page.mouse.move(box2.x, box2.y);
  await page.mouse.down();
  await page.mouse.move(box2.x, box2.y + 40, { steps: 6 });
  await page.waitForFunction(() => document.querySelector("#sortable .mtrl-virtual-list__sort-ghost"));
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.querySelector("#sortable .mtrl-virtual-list__sort-ghost") === null);
  await page.mouse.up();
  const cancelled = await page.evaluate(() => ({
    order: window.virtualListM2bFixture.sortable.items().map((item) => item.id),
    cancels: window.virtualListM2bFixture.sortable.log.filter((entry) => entry.type === "cancel").length,
  }));
  check(JSON.stringify(cancelled.order) === JSON.stringify(beforeCancel) && cancelled.cancels >= 1,
    `${name}: pointer Escape keeps order ${JSON.stringify({ cancels: cancelled.cancels, before: beforeCancel.slice(0, 3), after: cancelled.order.slice(0, 3) })}`);

  // Touch pointer drag through the handle.
  const touchStart = await page.evaluate(async () => {
    const fixture = window.virtualListM2bFixture.sortable;
    const handle = document.querySelector("#sortable .mtrl-virtual-list__sort-handle");
    const box = handle.getBoundingClientRect();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    const proto = Element.prototype;
    const original = {
      set: proto.setPointerCapture,
      has: proto.hasPointerCapture,
      release: proto.releasePointerCapture,
    };
    proto.setPointerCapture = () => {};
    proto.hasPointerCapture = () => false;
    proto.releasePointerCapture = () => {};
    const fire = (target, type, cy) => target.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: 77, pointerType: "touch",
      isPrimary: true, button: 0, buttons: 1, clientX: x, clientY: cy,
    }));
    const ends = fixture.log.filter((entry) => entry.type === "end").length;
    fire(handle, "pointerdown", y);
    await new Promise((resolve) => setTimeout(resolve, 30));
    fire(document, "pointermove", y + 16);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const ghostDuring = Boolean(document.querySelector("#sortable .mtrl-virtual-list__sort-ghost"));
    fire(document, "pointermove", y + 80);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    fire(document, "pointerup", y + 80);
    const started = Date.now();
    while (Date.now() - started < 2500 && fixture.log.filter((entry) => entry.type === "end").length <= ends) {
      await new Promise((resolve) => setTimeout(resolve, 30));
    }
    proto.setPointerCapture = original.set;
    proto.hasPointerCapture = original.has;
    proto.releasePointerCapture = original.release;
    return {
      ghostDuring,
      ends: fixture.log.filter((entry) => entry.type === "end").length - ends,
      order: fixture.items().slice(0, 2).map((item) => item.id),
    };
  });
  check(touchStart.ghostDuring && touchStart.ends === 1,
    `${name}: touch sort drag reads ${JSON.stringify(touchStart)}`);

  // Keyboard grab, move, drop and Escape cancel.
  await page.locator("#sortable .mtrl-virtual-list-engine-content").focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Space");
  await page.waitForFunction(() => window.virtualListM2bFixture.sortable.list.isSorting());
  const grabbed = await page.evaluate(() => ({
    sorting: window.virtualListM2bFixture.sortable.list.isSorting(),
    grabbed: document.querySelectorAll("#sortable .mtrl-virtual-list-engine-item--kb-sorting").length,
    live: document.querySelector("#sortable .mtrl-virtual-list-engine-live")?.textContent ?? "",
    starts: window.virtualListM2bFixture.sortable.log.filter((entry) => entry.type === "start").length,
  }));
  await page.keyboard.press("ArrowDown");
  await page.waitForFunction(() => window.virtualListM2bFixture.sortable.log.filter((entry) => entry.type === "end").length > 0);
  await page.keyboard.press("Space");
  await page.waitForFunction(() => !window.virtualListM2bFixture.sortable.list.isSorting());
  const droppedKeyboard = await page.evaluate(() => ({
    order: window.virtualListM2bFixture.sortable.items().slice(0, 3).map((item) => item.id),
    ends: window.virtualListM2bFixture.sortable.log.filter((entry) => entry.type === "end").length,
  }));
  check(grabbed.sorting && grabbed.grabbed === 1 && grabbed.starts > 0 && droppedKeyboard.ends > 0,
    `${name}: keyboard sort grab/drop reads ${JSON.stringify({ grabbed, droppedKeyboard })}`);

  const beforeKeyboardCancel = await page.evaluate(() => window.virtualListM2bFixture.sortable.items().map((item) => item.id));
  const cancelsBefore = await page.evaluate(() => window.virtualListM2bFixture.sortable.log.filter((entry) => entry.type === "cancel").length);
  await page.keyboard.press("Space");
  await page.waitForFunction(() => window.virtualListM2bFixture.sortable.list.isSorting());
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Escape");
  await page.waitForFunction((count) => window.virtualListM2bFixture.sortable.log.filter((entry) => entry.type === "cancel").length > count, cancelsBefore);
  const keyboardCancel = await page.evaluate(() => ({
    order: window.virtualListM2bFixture.sortable.items().map((item) => item.id),
    sorting: window.virtualListM2bFixture.sortable.list.isSorting(),
  }));
  check(JSON.stringify(keyboardCancel.order) === JSON.stringify(beforeKeyboardCancel) && !keyboardCancel.sorting,
    `${name}: keyboard Escape keeps order ${JSON.stringify(keyboardCancel.order.slice(0, 3))}`);

  // Edge scroll while dragging near the bottom of the viewport.
  const edgeHandle = page.locator("#sortable .mtrl-virtual-list__sort-handle").first();
  const edgeBox = await dragBox(page, edgeHandle);
  const viewportBox = await page.locator("#sortable .mtrl-virtual-list-engine-viewport").boundingBox();
  const scrollBefore = await page.evaluate(() => window.virtualListM2bFixture.sortable.list.getScrollPosition());
  await page.mouse.move(edgeBox.x, edgeBox.y);
  await page.mouse.down();
  await page.mouse.move(edgeBox.x, edgeBox.y + 12, { steps: 3 });
  await page.mouse.move(edgeBox.x, viewportBox.y + viewportBox.height - 4, { steps: 8 });
  await wait(350);
  const scrollDuring = await page.evaluate(() => window.virtualListM2bFixture.sortable.list.getScrollPosition());
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await page.waitForFunction(() => document.querySelector("#sortable .mtrl-virtual-list__sort-ghost") === null);
  check(scrollDuring > scrollBefore + 1,
    `${name}: sortable edge scroll moved ${scrollBefore} -> ${scrollDuring}`);

  // Zoomed drag keeps the ghost under the pointer at the row's visual size.
  await page.evaluate(() => {
    document.querySelector("#sortable").closest("section").style.zoom = "1.25";
    window.virtualListM2bFixture.sortable.list.scrollToIndex(0, "start");
    window.__m2bPointer = { down: null, move: null };
    window.__m2bPointerHandler = (event) => {
      if (event.type === "pointerdown") window.__m2bPointer.down = { x: event.clientX, y: event.clientY };
      if (event.type === "pointermove") window.__m2bPointer.move = { x: event.clientX, y: event.clientY };
    };
    document.addEventListener("pointerdown", window.__m2bPointerHandler, true);
    document.addEventListener("pointermove", window.__m2bPointerHandler, true);
  });
  await wait(100);
  const zoomRow = await page.evaluate(() => {
    const handle = document.querySelector("#sortable .mtrl-virtual-list__sort-handle");
    const row = handle.closest(".mtrl-virtual-list-engine-item");
    const hr = handle.getBoundingClientRect();
    const rr = row.getBoundingClientRect();
    return { x: hr.left + hr.width / 2, y: hr.top + hr.height / 2, row: { left: rr.left, top: rr.top, width: rr.width, height: rr.height } };
  });
  await page.mouse.move(zoomRow.x, zoomRow.y);
  await page.mouse.down();
  await page.mouse.move(zoomRow.x, zoomRow.y + 12, { steps: 3 });
  await page.waitForFunction(() => document.querySelector("#sortable .mtrl-virtual-list__sort-ghost"));
  await page.mouse.move(zoomRow.x + 24, zoomRow.y + 24, { steps: 3 });
  await wait(50);
  const zoomResult = await page.evaluate(() => {
    const ghost = document.querySelector("#sortable .mtrl-virtual-list__sort-ghost");
    const rect = ghost.getBoundingClientRect();
    return {
      down: window.__m2bPointer.down,
      pointer: window.__m2bPointer.move,
      ghost: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
      style: { zoom: ghost.style.zoom, width: ghost.style.width, height: ghost.style.height },
    };
  });
  const zoomDown = zoomResult.down;
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await page.waitForFunction(() => document.querySelector("#sortable .mtrl-virtual-list__sort-ghost") === null);
  await page.evaluate(() => {
    document.querySelector("#sortable").closest("section").style.zoom = "";
    document.removeEventListener("pointerdown", window.__m2bPointerHandler, true);
    document.removeEventListener("pointermove", window.__m2bPointerHandler, true);
    window.virtualListM2bFixture.sortable.list.scrollToIndex(0, "start");
  });
  const offsetX = zoomDown.x - zoomRow.row.left;
  const offsetY = zoomDown.y - zoomRow.row.top;
  const expectedGhost = { left: zoomResult.pointer.x - offsetX, top: zoomResult.pointer.y - offsetY };
  check(Math.abs(zoomResult.ghost.left - expectedGhost.left) <= 2.5
    && Math.abs(zoomResult.ghost.top - expectedGhost.top) <= 2.5
    && Math.abs(zoomResult.ghost.width - zoomRow.row.width) <= 2.5
    && Math.abs(zoomResult.ghost.height - zoomRow.row.height) <= 2.5,
  `${name}: zoomed sort ghost reads ${JSON.stringify({ zoomRow, zoomResult, expectedGhost })}`);

  // Reduced motion removes shift and drop motion.
  await page.emulateMedia({ reducedMotion: "reduce" });
  try {
    await page.evaluate(() => window.virtualListM2bFixture.sortable.list.scrollToIndex(0, "start"));
    await wait(80);
    const reducedBox = await dragBox(page, page.locator("#sortable .mtrl-virtual-list__sort-handle").first());
    await page.mouse.move(reducedBox.x, reducedBox.y);
    await page.mouse.down();
    await page.mouse.move(reducedBox.x, reducedBox.y + 14, { steps: 3 });
    await page.waitForFunction(() => document.querySelector("#sortable .mtrl-virtual-list__sort-ghost"));
    await page.mouse.move(reducedBox.x, reducedBox.y + 70, { steps: 4 });
    await page.mouse.up();
    const reducedMotion = await page.evaluate(() => {
      const ghost = document.querySelector("#sortable .mtrl-virtual-list__sort-ghost");
      const row = document.querySelector("#sortable .mtrl-virtual-list-engine-item");
      return {
        ghost: ghost && { property: getComputedStyle(ghost).transitionProperty, duration: getComputedStyle(ghost).transitionDuration },
        row: row && { property: getComputedStyle(row).transitionProperty, duration: getComputedStyle(row).transitionDuration },
      };
    });
    await page.waitForFunction(() => document.querySelector("#sortable .mtrl-virtual-list__sort-ghost") === null);
    check(reducedMotion.ghost?.property === "none" && reducedMotion.row?.property === "none",
      `${name}: reduced-motion sortable motion reads ${JSON.stringify(reducedMotion)}`);
  } finally {
    await page.emulateMedia({ reducedMotion: "no-preference" });
  }
}

async function checkTransition(page, name, check) {
  // Removal during focus: exit copy is inert without IDs; focus moves adjacent.
  const during = await page.evaluate(async () => {
    const fixture = window.virtualListM2bFixture.transition;
    const host = document.getElementById("transition");
    const action = host.querySelector("[data-id='tr-1'] > .mtrl-list__action");
    action.focus();
    const before = fixture.log.filter((entry) => entry.type === "end").map((entry) => entry.id);
    fixture.list.removeItem("tr-1");
    const clone = host.querySelector(".mtrl-virtual-list-engine-item:not([data-index])");
    const cloneState = clone && {
      inert: clone.hasAttribute("inert"),
      hidden: clone.getAttribute("aria-hidden"),
      noId: !clone.hasAttribute("id") && !clone.hasAttribute("data-id") && clone.querySelectorAll("[id]").length === 0,
      noRole: !clone.hasAttribute("role"),
      noIndex: !clone.hasAttribute("data-index"),
      animations: clone.getAnimations ? clone.getAnimations().length : 0,
    };
    const started = Date.now();
    while (Date.now() - started < 1500 && fixture.log.filter((entry) => entry.type === "end").length === before.length) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    await new Promise((resolve) => setTimeout(resolve, 60));
    const focused = document.activeElement;
    return {
      cloneState,
      endEvents: fixture.log.filter((entry) => entry.type === "end" && entry.id === "tr-1").length,
      cloneAfter: host.querySelectorAll(".mtrl-virtual-list-engine-item:not([data-index])").length,
      focusedRow: focused?.closest(".mtrl-virtual-list-engine-item")?.getAttribute("data-id") ?? null,
      focusedAction: focused?.classList.contains("mtrl-list__action") ?? false,
      total: fixture.list.total,
      animations: host.getAnimations({ subtree: true }).length,
      remaining: [...host.querySelectorAll(".mtrl-virtual-list-engine-item")].map((row) => getComputedStyle(row).opacity),
    };
  });
  check(during.cloneState?.inert && during.cloneState.hidden === "true" && during.cloneState.noId
    && during.cloneState.noRole && during.cloneState.noIndex && during.cloneState.animations > 0,
  `${name}: transition exit copy reads ${JSON.stringify(during.cloneState)}`);
  check(during.endEvents === 1 && during.cloneAfter === 0 && during.focusedRow === "tr-2"
    && during.focusedAction && during.total === 11 && during.animations === 0
    && during.remaining.every((opacity) => opacity === "1"),
  `${name}: removal during focus reads ${JSON.stringify(during)}`);

  // Batch removal.
  const batch = await page.evaluate(async () => {
    const fixture = window.virtualListM2bFixture.transition;
    const host = document.getElementById("transition");
    fixture.list.removeItems(["tr-3", "tr-4"]);
    const clones = [...host.querySelectorAll(".mtrl-virtual-list-engine-item:not([data-index])")];
    const sanitized = clones.length === 2 && clones.every((clone) =>
      clone.hasAttribute("inert") && clone.getAttribute("aria-hidden") === "true"
      && !clone.hasAttribute("id") && clone.querySelectorAll("[id]").length === 0);
    const started = Date.now();
    while (Date.now() - started < 1500
      && !(fixture.log.some((entry) => entry.type === "end" && entry.id === "tr-3")
        && fixture.log.some((entry) => entry.type === "end" && entry.id === "tr-4"))) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    await new Promise((resolve) => setTimeout(resolve, 80));
    return {
      sanitized,
      ends: ["tr-3", "tr-4"].map((id) => fixture.log.filter((entry) => entry.type === "end" && entry.id === id).length),
      clonesAfter: host.querySelectorAll(".mtrl-virtual-list-engine-item:not([data-index])").length,
      total: fixture.list.total,
      animations: host.getAnimations({ subtree: true }).length,
    };
  });
  check(batch.sanitized && batch.ends.every((count) => count === 1) && batch.clonesAfter === 0
    && batch.total === 9 && batch.animations === 0,
  `${name}: batch removal reads ${JSON.stringify(batch)}`);

  // CSS transitions stay off during scrolling and settling.
  const cssOff = await page.evaluate(() => {
    const root = window.virtualListM2bFixture.transition.list.element;
    const row = document.querySelector("#transition .mtrl-virtual-list-engine-item");
    const read = (cls) => {
      root.classList.add(cls);
      const value = getComputedStyle(row).transitionProperty;
      root.classList.remove(cls);
      return value;
    };
    return { scrolling: read("mtrl-virtual-list-engine--scrolling"), settling: read("mtrl-virtual-list-engine--settling") };
  });
  check(cssOff.scrolling === "none" && cssOff.settling === "none",
    `${name}: scrolled/settling row transitions read ${JSON.stringify(cssOff)}`);

  // Reduced motion omits insert/remove animation entirely.
  await page.emulateMedia({ reducedMotion: "reduce" });
  try {
    const reduced = await page.evaluate(async () => {
      const api = window.virtualListM2bApi;
      const host = document.createElement("div");
      host.style.cssText = "width:320px;height:224px";
      document.body.append(host);
      const items = Array.from({ length: 5 }, (_, index) => ({ id: `rm-${index}`, headline: `Motion ${index}` }));
      const list = api.createVirtualList({ container: host, items, item: { height: 56 } }, [api.materialTransition()]);
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      list.removeItem("rm-1");
      const clones = host.querySelectorAll(".mtrl-virtual-list-engine-item:not([data-index])").length;
      const animations = host.getAnimations({ subtree: true }).length;
      const total = list.total;
      list.destroy();
      host.remove();
      return { clones, animations, total };
    });
    check(reduced.clones === 0 && reduced.animations === 0 && reduced.total === 4,
      `${name}: reduced-motion transition reads ${JSON.stringify(reduced)}`);
  } finally {
    await page.emulateMedia({ reducedMotion: "no-preference" });
  }
}

async function carouselMetrics(page, selector) {
  return page.evaluate((sel) => {
    const host = document.querySelector(sel);
    return [...host.querySelectorAll(".mtrl-virtual-list-engine-item")]
      .filter((row) => getComputedStyle(row).display !== "none")
      .map((row) => {
        const rect = row.getBoundingClientRect();
        const style = getComputedStyle(row);
        return {
          id: row.getAttribute("data-id"),
          index: Number(row.getAttribute("data-index")),
          left: rect.left,
          right: rect.right,
          width: rect.width,
          radius: style.borderTopLeftRadius,
          role: row.style.getPropertyValue("--vlist-carousel-role"),
          weight: parseFloat(row.style.getPropertyValue("--vlist-carousel-role-weight") || "0"),
          textOpacity: row.querySelector(".mtrl-list__text") ? parseFloat(getComputedStyle(row.querySelector(".mtrl-list__text")).opacity) : null,
          imageWidth: row.querySelector(".mtrl-list__leading--image img")?.getBoundingClientRect().width ?? null,
          imageFit: row.querySelector(".mtrl-list__leading--image img") ? getComputedStyle(row.querySelector(".mtrl-list__leading--image img")).objectFit : null,
        };
      });
  }, selector);
}

async function coreMetrics(page, selector) {
  return page.evaluate((sel) => {
    const host = document.querySelector(sel);
    return [...host.querySelectorAll(".mtrl-carousel__item")]
      .filter((item) => getComputedStyle(item).display !== "none" && item.getBoundingClientRect().width > 0)
      .map((item) => {
        const rect = item.getBoundingClientRect();
        const style = getComputedStyle(item);
        const content = item.querySelector(".mtrl-carousel__content");
        return {
          left: rect.left,
          right: rect.right,
          width: rect.width,
          radius: style.borderTopLeftRadius,
          opacity: content ? parseFloat(getComputedStyle(content).opacity) : null,
          image: item.querySelector(".mtrl-carousel__image") ? getComputedStyle(item.querySelector(".mtrl-carousel__image")).objectFit : null,
        };
      });
  }, selector);
}

async function checkCarousel(page, browser, name, url, check) {
  await page.waitForFunction(() => document.querySelectorAll("#carousel-virtual .mtrl-virtual-list-engine-item").length > 0
    && document.querySelectorAll("#carousel-core .mtrl-carousel__item").length > 0);
  await wait(250);
  const virtual = await carouselMetrics(page, "#carousel-virtual");
  const core = await coreMetrics(page, "#carousel-core");
  check(virtual.length >= 2 && core.length >= 2,
    `${name}: carousel windows mount ${virtual.length} virtual / ${core.length} core`);
  const tokens = await page.evaluate(() => {
    const probe = document.createElement("div");
    document.body.append(probe);
    probe.style.borderTopLeftRadius = "var(--mtrl-sys-shape-corner-extra-large)";
    const radius = getComputedStyle(probe).borderTopLeftRadius;
    probe.style.backgroundColor = "var(--mtrl-sys-color-surface-container)";
    const surface = getComputedStyle(probe).backgroundColor;
    probe.style.backgroundColor = "var(--mtrl-sys-color-secondary)";
    const secondary = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return { radius, surface, secondary };
  });
  const virtualFocal = virtual.reduce((best, row) => (row.width > best.width ? row : best), virtual[0]);
  const coreFocal = core.reduce((best, row) => (row.width > best.width ? row : best), core[0]);
  check(virtual.every((row) => row.radius === tokens.radius) && core.every((row) => row.radius === tokens.radius),
    `${name}: carousel corner tokens read ${JSON.stringify({ virtual: virtual.map((row) => row.radius), core: core.map((row) => row.radius), token: tokens.radius })}`);
  check(virtual.every((row) => row.imageFit === "cover") && core.every((row) => row.image === "cover"),
    `${name}: carousel media cropping reads ${JSON.stringify({ virtual: virtual.map((row) => row.imageFit), core: core.map((row) => row.image) })}`);
  const small = virtual.filter((row) => row.width < virtualFocal.width - 2);
  check(small.length > 0 && small.every((row) => row.imageWidth !== null && row.imageWidth > row.width - 1)
    && virtual.every((row) => row.textOpacity !== null && Math.abs(row.textOpacity - row.weight) <= 0.03),
  `${name}: carousel focal media and overlay weight read ${JSON.stringify({ focal: virtualFocal.width, small: small.map((row) => ({ width: row.width, image: row.imageWidth })) })}`);
  check(Math.abs(virtualFocal.width - coreFocal.width) <= 40 && virtualFocal.width > 140,
    `${name}: carousel focal width virtual ${virtualFocal.width} vs core ${coreFocal.width}`);
  check(virtual.some((row) => row.width < virtualFocal.width - 10) && core.some((row) => row.width < coreFocal.width - 10),
    `${name}: carousel sliver present virtual=${JSON.stringify(virtual.map((row) => Math.round(row.width)))} core=${JSON.stringify(core.map((row) => Math.round(row.width)))}`);

  // Activation through a lap and logical counts.
  const lap = await page.evaluate(async () => {
    const fixture = window.virtualListM2bFixture.carousel;
    const total = fixture.list.total;
    const seen = [];
    for (let step = 0; step < total + 1; step++) {
      fixture.list.goTo(step % total, { behavior: "auto" });
      seen.push(fixture.list.getCarouselState().index);
    }
    fixture.list.goTo(0, { behavior: "auto" });
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const slide = document.querySelector("#carousel-virtual .mtrl-virtual-list-engine-item[data-index='1']")
      ?? document.querySelectorAll("#carousel-virtual .mtrl-virtual-list-engine-item")[1];
    slide?.querySelector(".mtrl-list__action")?.click();
    await new Promise((resolve) => setTimeout(resolve, 60));
    return { total, seen, log: [...fixture.log], state: fixture.list.getCarouselState() };
  });
  check(lap.total === 8 && lap.seen.length === 9 && lap.seen[0] === 0 && lap.seen[7] === 7
    && lap.log.length > 0 && lap.log.every((entry) => entry.index >= 0 && entry.index < 8),
  `${name}: carousel lap and activation reads ${JSON.stringify(lap)}`);

  // Repeated taps advance by the count of taps.
  const repeated = await page.evaluate(async () => {
    const fixture = window.virtualListM2bFixture.carousel;
    fixture.list.goTo(0, { behavior: "auto" });
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const start = fixture.list.getCarouselState().index;
    window.virtualListM2bFixture.carousel.core.goTo(0);
    await new Promise((resolve) => setTimeout(resolve, 80));
    fixture.list.next();
    fixture.list.next();
    fixture.list.next();
    fixture.core.next();
    fixture.core.next();
    fixture.core.next();
    await new Promise((resolve) => setTimeout(resolve, 700));
    return { start, virtual: fixture.list.getCarouselState().index, core: fixture.core.getCurrentSlide() };
  });
  check(repeated.virtual === (repeated.start + 3) % 8 && repeated.core === 3,
    `${name}: repeated carousel taps read ${JSON.stringify(repeated)}`);

  // Wheel turns both carousels when enabled.
  const wheelVirtual = await page.locator("#carousel-virtual").boundingBox();
  const wheelCore = await page.locator("#carousel-core").boundingBox();
  const beforeWheel = await page.evaluate(() => ({
    virtual: window.virtualListM2bFixture.carousel.list.getCarouselState().index,
    core: window.virtualListM2bFixture.carousel.core.getCurrentSlide(),
  }));
  await page.mouse.move(wheelVirtual.x + wheelVirtual.width / 2, wheelVirtual.y + wheelVirtual.height / 2);
  await page.mouse.wheel(120, 0);
  await wait(700);
  const afterVirtualWheel = await page.evaluate(() => window.virtualListM2bFixture.carousel.list.getCarouselState().index);
  await page.mouse.move(wheelCore.x + wheelCore.width / 2, wheelCore.y + wheelCore.height / 2);
  await page.mouse.wheel(120, 0);
  await wait(700);
  const afterCoreWheel = await page.evaluate(() => window.virtualListM2bFixture.carousel.core.getCurrentSlide());
  check(afterVirtualWheel !== beforeWheel.virtual || afterCoreWheel !== beforeWheel.core,
    `${name}: carousel wheel reads ${JSON.stringify({ beforeWheel, afterVirtualWheel, afterCoreWheel })}`);

  // Resize keeps the current slide and updates keyline widths.
  const beforeResize = await page.evaluate(() => ({
    index: window.virtualListM2bFixture.carousel.list.getCarouselState().index,
    width: Math.max(0, ...[...document.querySelectorAll("#carousel-virtual .mtrl-virtual-list-engine-item")].map((row) => row.getBoundingClientRect().width)),
    coreWidth: Math.max(0, ...[...document.querySelectorAll("#carousel-core .mtrl-carousel__item")].map((row) => row.getBoundingClientRect().width)),
  }));
  await page.evaluate(() => {
    document.getElementById("carousel-virtual").style.width = "500px";
    document.getElementById("carousel-core").style.width = "500px";
  });
  await wait(400);
  const resized = await page.evaluate(() => ({
    index: window.virtualListM2bFixture.carousel.list.getCarouselState().index,
    width: Math.max(...[...document.querySelectorAll("#carousel-virtual .mtrl-virtual-list-engine-item")].map((row) => row.getBoundingClientRect().width)),
    coreWidth: Math.max(...[...document.querySelectorAll("#carousel-core .mtrl-carousel__item")].map((row) => row.getBoundingClientRect().width)),
  }));
  await page.evaluate(() => {
    document.getElementById("carousel-virtual").style.width = "";
    document.getElementById("carousel-core").style.width = "";
  });
  await wait(300);
  check(resized.index === beforeResize.index && resized.width > 0
    && resized.coreWidth > 0 && resized.width !== beforeResize.width
    && Math.abs(resized.width - resized.coreWidth) <= 24,
    `${name}: carousel resize reads ${JSON.stringify({ beforeResize, resized })}`);

  // Reduced motion: uniform sizing and instant navigation.
  await page.emulateMedia({ reducedMotion: "reduce" });
  try {
    const uniform = await page.evaluate(async () => {
      const fixture = window.virtualListM2bFixture.carousel;
      fixture.list.goTo(0, { behavior: "auto" });
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const widths = [...document.querySelectorAll("#carousel-virtual .mtrl-virtual-list-engine-item")]
        .filter((row) => getComputedStyle(row).display !== "none")
        .map((row) => Math.round(row.getBoundingClientRect().width));
      const before = fixture.list.getCarouselState().index;
      fixture.list.next();
      const after = fixture.list.getCarouselState().index;
      const coreWidths = [...document.querySelectorAll("#carousel-core .mtrl-carousel__item")]
        .filter((row) => getComputedStyle(row).display !== "none" && row.getBoundingClientRect().width > 0)
        .map((row) => Math.round(row.getBoundingClientRect().width));
      return { widths, coreWidths, before, after };
    });
    const maxV = Math.max(...uniform.widths);
    const maxC = Math.max(...uniform.coreWidths);
    check(maxV > 0 && maxC > 0 && Math.abs(maxV - maxC) <= 24
      && new Set(uniform.widths).size <= 2
      && uniform.after === (uniform.before + 1) % 8,
    `${name}: reduced-motion carousel reads ${JSON.stringify(uniform)}`);
  } finally {
    await page.emulateMedia({ reducedMotion: "no-preference" });
  }

  // Full-screen variant and unclipped focus ring.
  await page.keyboard.press("Tab");
  const full = await page.evaluate(async () => {
    const api = window.virtualListM2bApi;
    const host = document.createElement("div");
    host.style.cssText = "width:360px;height:200px";
    document.body.append(host);
    const items = Array.from({ length: 4 }, (_, index) => ({
      id: `full-${index}`,
      headline: `Full ${index}`,
      supportingText: `Slide ${index}`,
      leading: { type: "image", content: `<img src="${window.virtualListM2bFixture.carousel.svg("#0061A4", `Full ${index}`)}" alt="">` },
    }));
    const list = api.createVirtualList({
      container: host,
      ariaLabel: "Full carousel",
      items,
      orientation: "horizontal",
    }, [api.materialActions({ onAction: () => {} }), api.materialCarousel({ variant: "full" })]);
    let button = null;
    let row = null;
    for (let attempt = 0; attempt < 40; attempt++) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const rootRect = list.element.getBoundingClientRect();
      row = [...host.querySelectorAll(".mtrl-virtual-list-engine-item")]
        .find((candidate) => {
          const rect = candidate.getBoundingClientRect();
          return getComputedStyle(candidate).display !== "none" && rect.left >= rootRect.left + 4 && rect.right <= rootRect.right - 4;
        }) ?? null;
      button = row?.querySelector(".mtrl-list__action") ?? null;
      if (button && attempt > 4) break;
    }
    button?.focus();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const rootRect = list.element.getBoundingClientRect();
    const rowRect = row?.getBoundingClientRect();
    const style = row && getComputedStyle(row);
    const result = {
      variantClass: list.element.classList.contains("mtrl-virtual-list--carousel-full"),
      focused: document.activeElement === button,
      focusVisible: button?.matches(":focus-visible") ?? false,
      outlineWidth: style?.outlineWidth,
      outlineStyle: style?.outlineStyle,
      outlineOffset: style?.outlineOffset,
      outlineColor: style?.outlineColor,
      leftRoom: rowRect ? rowRect.left - rootRect.left : null,
      rightRoom: rowRect ? rootRect.right - rowRect.right : null,
      width: rowRect?.width ?? null,
      rootWidth: rootRect.width,
    };
    list.destroy();
    host.remove();
    return result;
  });
  const secondary = await page.evaluate(() => {
    const probe = document.createElement("div");
    probe.style.backgroundColor = "var(--mtrl-sys-color-secondary)";
    document.body.append(probe);
    const value = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return value;
  });
  check(full.variantClass && full.focused && full.outlineWidth === "3px" && full.outlineStyle === "solid"
    && full.outlineOffset === "2px" && full.outlineColor === secondary
    && full.leftRoom >= 5 && full.rightRoom >= 5,
  `${name}: full-screen carousel focus ring reads ${JSON.stringify(full)}`);
  await page.keyboard.press("Tab");
  const coreFullFocus = await page.evaluate(async () => {
    const api = window.virtualListM2bApi;
    const host = document.createElement("div");
    host.style.cssText = "width:360px;height:200px";
    document.body.append(host);
    const carousel = api.createCarousel({
      variant: "full-screen",
      ariaLabel: "Core full carousel",
      slides: Array.from({ length: 3 }, (_, index) => ({
        image: window.virtualListM2bFixture.carousel.svg("#0061A4", `Core full ${index}`),
        alt: `Core full ${index}`,
        title: `Core full ${index}`,
      })),
      cornerRadius: 28,
    });
    host.append(carousel.element);
    carousel.element.style.width = "100%";
    carousel.element.style.height = "100%";
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const item = host.querySelector(".mtrl-carousel__item");
    item?.focus();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const style = item && getComputedStyle(item);
    const result = style ? {
      focusVisible: item.matches(":focus-visible"),
      outlineWidth: style.outlineWidth,
      outlineStyle: style.outlineStyle,
      outlineOffset: style.outlineOffset,
      outlineColor: style.outlineColor,
      radius: style.borderTopLeftRadius,
    } : null;
    carousel.destroy();
    host.remove();
    return result;
  });
  check(coreFullFocus && coreFullFocus.outlineWidth === full.outlineWidth
    && coreFullFocus.outlineStyle === full.outlineStyle
    && coreFullFocus.outlineOffset === full.outlineOffset
    && coreFullFocus.outlineColor === full.outlineColor,
  `${name}: full-screen focus parity virtual=${JSON.stringify(full)} core=${JSON.stringify(coreFullFocus)}`);

  // Other presets construct and expose logical counts.
  const presets = await page.evaluate(async () => {
    const api = window.virtualListM2bApi;
    const out = {};
    for (const variant of ["hero", "hero-center", "uncontained"]) {
      const host = document.createElement("div");
      host.style.cssText = "width:360px;height:200px";
      document.body.append(host);
      const items = Array.from({ length: 6 }, (_, index) => ({
        id: `${variant}-${index}`,
        headline: `Preset ${variant} ${index}`,
        leading: { type: "image", content: `<img src="${window.virtualListM2bFixture.carousel.svg("#6750A4", `${variant} ${index}`)}" alt="">` },
      }));
      const list = api.createVirtualList({
        container: host,
        ariaLabel: `${variant} carousel`,
        items,
        orientation: "horizontal",
      }, [api.materialCarousel({ variant, item: { width: 180 } })]);
      for (let attempt = 0; attempt < 20; attempt++) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        if (host.querySelector(".mtrl-virtual-list-engine-item")) break;
      }
      const widths = [...host.querySelectorAll(".mtrl-virtual-list-engine-item")].map((row) => Math.round(row.getBoundingClientRect().width));
      out[variant] = { cls: list.element.classList.contains(`mtrl-virtual-list--carousel-${variant}`), total: list.total, widths };
      list.destroy();
      host.remove();
    }
    return out;
  });
  check(presets.hero.cls && presets["hero-center"].cls && presets.uncontained.cls
    && presets.hero.total === 6 && presets["hero-center"].total === 6 && presets.uncontained.total === 6
    && Object.values(presets).every((entry) => entry.widths.length > 0),
  `${name}: carousel presets read ${JSON.stringify(presets)}`);
}

async function checkThemeAndMedia(page, name, check) {
  // Light/dark token change across search highlight and carousel surface.
  const tokenValues = async (mode) => page.evaluate((nextMode) => {
    const root = document.documentElement;
    root.toggleAttribute("data-theme-mode", nextMode === "dark");
    if (nextMode === "dark") root.setAttribute("data-theme-mode", "dark");
    const probe = document.createElement("div");
    document.body.append(probe);
    const read = (prop, value) => {
      probe.style.cssText = "";
      probe.style.setProperty(prop, value);
      return getComputedStyle(probe)[prop === "background-color" ? "backgroundColor" : "color"];
    };
    const tokens = {
      markBg: read("background-color", "var(--mtrl-sys-color-tertiary-container)"),
      markColor: read("color", "var(--mtrl-sys-color-on-tertiary-container)"),
      surface: read("background-color", "var(--mtrl-sys-color-surface-container)"),
    };
    probe.remove();
    const input = document.querySelector("#search-bar input");
    if (input) {
      input.value = "Contact";
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
    return new Promise((resolve) => setTimeout(() => {
      const mark = document.querySelector("#search mark.mtrl-virtual-list-engine-search-match");
      const row = document.querySelector("#carousel-virtual .mtrl-virtual-list-engine-item");
      resolve({
        tokens,
        markBg: mark ? getComputedStyle(mark).backgroundColor : null,
        markColor: mark ? getComputedStyle(mark).color : null,
        surface: row ? getComputedStyle(row).backgroundColor : null,
      });
    }, 80));
  }, mode);
  const light = await tokenValues("light");
  const dark = await tokenValues("dark");
  check(light.markBg === light.tokens.markBg && light.markColor === light.tokens.markColor
    && light.surface === light.tokens.surface,
  `${name}: light theme tokens read ${JSON.stringify(light)}`);
  check(dark.markBg === dark.tokens.markBg && dark.markColor === dark.tokens.markColor
    && dark.surface === dark.tokens.surface && dark.tokens.surface !== light.tokens.surface,
  `${name}: dark theme tokens read ${JSON.stringify(dark)}`);
  await page.evaluate(() => {
    document.documentElement.removeAttribute("data-theme-mode");
    const input = document.querySelector("#search-bar input");
    const clear = document.querySelector("#search-bar .mtrl-search__clear-button");
    if (input?.value) clear?.click();
  });

  // Forced colours: system Highlight/Mark colours.
  await page.emulateMedia({ forcedColors: "active" });
  try {
    await page.keyboard.press("Tab");
    const forced = await page.evaluate(async () => {
      const probe = (styles) => {
        const el = document.createElement("div");
        el.style.cssText = styles;
        document.body.append(el);
        const cs = getComputedStyle(el);
        const value = { outline: cs.outlineColor, background: cs.backgroundColor, color: cs.color };
        el.remove();
        return value;
      };
      const expected = {
        highlight: probe("outline: 2px solid Highlight").outline,
        mark: probe("background-color: Mark; color: MarkText"),
        buttonText: probe("color: ButtonText").color,
      };
      const input = document.querySelector("#search-groups-bar input");
      input.value = "Workshop";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 80));
      const mark = document.querySelector("#search-groups mark");
      const markStyle = mark && getComputedStyle(mark);
      const fullHost = document.getElementById("carousel-virtual");
      const host = document.createElement("div");
      host.style.cssText = "width:360px;height:200px";
      document.body.append(host);
      const api = window.virtualListM2bApi;
      const items = Array.from({ length: 4 }, (_, index) => ({
        id: `fc-${index}`,
        headline: `Forced ${index}`,
        leading: { type: "image", content: `<img src="${window.virtualListM2bFixture.carousel.svg("#6750A4", `Forced ${index}`)}" alt="">` },
      }));
      const list = api.createVirtualList({
        container: host,
        ariaLabel: "Forced carousel",
        items,
        orientation: "horizontal",
      }, [api.materialActions({ onAction: () => {} }), api.materialCarousel({ variant: "full" })]);
      let row = null;
      let button = null;
      for (let attempt = 0; attempt < 40; attempt++) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        const rootRect = list.element.getBoundingClientRect();
        row = [...host.querySelectorAll(".mtrl-virtual-list-engine-item")]
          .find((candidate) => {
            const rect = candidate.getBoundingClientRect();
            return getComputedStyle(candidate).display !== "none" && rect.left >= rootRect.left + 4 && rect.right <= rootRect.right - 4;
          }) ?? null;
        button = row?.querySelector(".mtrl-list__action") ?? null;
        if (button && attempt > 4) break;
      }
      button?.focus();
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const rowComputed = row && getComputedStyle(row);
      const rowOutline = rowComputed ? { outline: rowComputed.outlineColor, width: rowComputed.outlineWidth } : null;
      const rowSurface = rowComputed?.backgroundColor;
      const handle = document.querySelector("#sortable .mtrl-virtual-list__sort-handle");
      handle?.focus();
      const handleStyle = handle && getComputedStyle(handle);
      const result = {
        expected,
        mark: markStyle && { background: markStyle.backgroundColor, color: markStyle.color },
        row: rowOutline,
        handle: handleStyle && { color: handleStyle.color },
        surface: rowSurface,
        background: fullHost && getComputedStyle(fullHost).backgroundColor,
      };
      list.destroy();
      host.remove();
      handle?.blur();
      return result;
    });
    check(forced.mark?.background === forced.expected.mark.background
      && forced.mark?.color === forced.expected.mark.color
      && forced.row?.outline === forced.expected.highlight
      && forced.row?.width === "3px"
      && forced.handle?.color === forced.expected.buttonText,
    `${name}: forced colours read ${JSON.stringify(forced)}`);
  } finally {
    await page.emulateMedia({ forcedColors: "none" });
    await page.evaluate(() => {
      const input = document.querySelector("#search-groups-bar input");
      if (input?.value) document.querySelector("#search-groups-bar .mtrl-search__clear-button")?.click();
    });
  }

  // Zoom keeps materials interactive and geometry scaled.
  const zoom = await page.evaluate(async () => {
    const host = document.getElementById("carousel-virtual");
    const maxWidth = () => Math.max(0, ...[...host.querySelectorAll(".mtrl-virtual-list-engine-item")].map((row) => row.getBoundingClientRect().width));
    const before = maxWidth();
    host.style.zoom = "1.5";
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const after = maxWidth();
    const button = host.querySelector(".mtrl-virtual-list-engine-item .mtrl-list__action");
    button?.click();
    host.style.zoom = "";
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return { before, after, log: window.virtualListM2bFixture.carousel.log.length };
  });
  check(zoom.after > zoom.before && zoom.log > 0,
    `${name}: zoom carousel reads ${JSON.stringify(zoom)}`);

  // Vertical RTL supported; horizontal RTL keeps vlist's explicit error.
  const rtl = await page.evaluate(() => {
    const api = window.virtualListM2bApi;
    const horizontal = document.createElement("div");
    horizontal.style.cssText = "width:360px;height:200px;direction:rtl";
    document.body.append(horizontal);
    let error = null;
    try {
      api.createVirtualList({
        container: horizontal,
        items: [{ id: "r0", headline: "RTL" }],
        orientation: "horizontal",
      }, [api.materialCarousel()]);
    } catch (caught) {
      error = caught instanceof Error ? caught.message : String(caught);
    }
    horizontal.remove();
    const vertical = document.createElement("div");
    vertical.style.cssText = "width:360px;height:224px;direction:rtl";
    document.body.append(vertical);
    const list = api.createVirtualList({
      container: vertical,
      ariaLabel: "Vertical RTL",
      items: Array.from({ length: 24 }, (_, index) => ({ id: `vrtl-${index}`, headline: `RTL ${index}` })),
    }, [api.materialActions({ onAction: () => {} }), api.materialSearch()]);
    const rows = [...vertical.querySelectorAll(".mtrl-virtual-list-engine-item")];
    const result = {
      error,
      dir: getComputedStyle(rows[0] ?? list.element).direction,
      rows: rows.length,
      actions: vertical.querySelectorAll(".mtrl-list__action").length,
    };
    list.destroy();
    vertical.remove();
    return result;
  });
  check(rtl.error?.includes("horizontal RTL lists are not supported")
    && rtl.dir === "rtl" && rtl.rows > 0 && rtl.actions > 0,
  `${name}: RTL reads ${JSON.stringify(rtl)}`);
}

async function checkRejected(page, name, check) {
  const results = await page.evaluate(() => {
    const api = window.virtualListM2bApi;
    const hostFor = () => {
      const host = document.createElement("div");
      host.style.cssText = "width:360px;height:224px";
      document.body.append(host);
      return host;
    };
    const run = (plugins) => {
      const host = hostFor();
      try {
        const list = api.createVirtualList({ container: host, items: [{ id: "x", headline: "X" }], orientation: "horizontal" }, plugins);
        list.destroy();
        return null;
      } catch (error) {
        return error instanceof Error ? error.message : String(error);
      } finally {
        host.remove();
      }
    };
    const items = [{ id: "x", headline: "X", department: "A" }];
    const makeData = () => api.data({ adapter: { read: async () => ({ items: [], total: 0 }) }, total: 0 });
    const makeGroups = () => api.groups({
      getGroupForIndex: () => "A",
      header: { height: 40, template: (title) => `<h3>${title}</h3>` },
    });
    const makeTree = () => api.tree({ getChildren: () => [] });
    return {
      carouselGroups: run([api.materialCarousel(), makeGroups()]),
      carouselAutosize: run([api.materialCarousel(), api.autosize()]),
      carouselSearch: run([api.materialCarousel(), api.materialSearch()]),
      carouselSortable: run([api.materialCarousel(), api.materialSortable()]),
      carouselPage: run([api.materialCarousel(), api.page()]),
      pageCarousel: run([api.page(), api.materialCarousel()]),
      carouselGrid: run([api.materialCarousel(), api.grid({ columns: 2 })]),
      carouselMasonry: run([api.materialCarousel(), api.masonry({ columns: 2 })]),
      carouselTable: run([api.materialCarousel(), api.table({ columns: [{ key: "headline", label: "Headline" }], rowHeight: 56 })]),
      carouselTree: run([api.materialCarousel(), makeTree()]),
      searchData: run([api.materialSearch(), makeData()]),
      searchTree: run([api.materialSearch(), makeTree()]),
      searchCarousel: run([api.materialSearch(), api.materialCarousel()]),
      sortableCarousel: run([api.materialSortable(), api.materialCarousel()]),
      sortableGrid: run([api.materialSortable(), api.grid({ columns: 2 })]),
      sortableMasonry: run([api.materialSortable(), api.masonry({ columns: 2 })]),
      sortableTable: run([api.materialSortable(), api.table({ columns: [{ key: "headline", label: "Headline" }], rowHeight: 56 })]),
      sortableTree: run([api.materialSortable(), makeTree()]),
      transitionGrid: run([api.materialTransition(), api.grid({ columns: 2 })]),
      transitionMasonry: run([api.materialTransition(), api.masonry({ columns: 2 })]),
      transitionTable: run([api.materialTransition(), api.table({ columns: [{ key: "headline", label: "Headline" }], rowHeight: 56 })]),
      actionSelection: run([api.materialActions(), api.selection()]),
      actionA11y: run([api.materialActions(), api.a11y()]),
      duplicateSearch: run([api.materialSearch(), api.materialSearch()]),
      duplicateSortable: run([api.materialSortable(), api.materialSortable()]),
      duplicateCarousel: run([api.materialCarousel(), api.materialCarousel()]),
      duplicateTransition: run([api.materialTransition(), api.materialTransition()]),
      duplicateActions: run([api.materialActions(), api.materialActions()]),
    };
  });
  const expected = {
    carouselGroups: 'conflicts with "groups"',
    carouselAutosize: 'conflicts with "autosize"',
    carouselSearch: 'conflicts with "carousel"',
    carouselSortable: 'conflicts with "carousel"',
    carouselPage: 'conflicts with "page"',
    pageCarousel: 'conflicts with "page"',
    carouselGrid: 'conflicts with "grid"',
    carouselMasonry: 'conflicts with "masonry"',
    carouselTable: 'conflicts with "table"',
    carouselTree: 'conflicts with "tree"',
    searchData: 'conflicts with "data"',
    searchTree: 'conflicts with "tree"',
    searchCarousel: 'conflicts with "carousel"',
    sortableCarousel: 'conflicts with "carousel"',
    sortableGrid: 'conflicts with "grid"',
    sortableMasonry: 'conflicts with "masonry"',
    sortableTable: 'conflicts with "table"',
    sortableTree: 'conflicts with "tree"',
    transitionGrid: 'conflicts with "grid"',
    transitionMasonry: 'conflicts with "masonry"',
    transitionTable: 'conflicts with "table"',
    actionSelection: 'conflicts with "selection"',
    actionA11y: 'conflicts with "a11y"',
    duplicateSearch: 'Duplicate plugin: search',
    duplicateSortable: 'Duplicate plugin: sortable',
    duplicateCarousel: 'Duplicate plugin: carousel',
    duplicateTransition: 'Duplicate plugin: transition',
    duplicateActions: 'Duplicate plugin: material-actions',
  };
  for (const [key, fragment] of Object.entries(expected)) {
    check(typeof results[key] === "string" && results[key].includes(fragment),
      `${name}: rejected ${key} reads ${JSON.stringify(results[key])}`);
  }
}

export async function checkVirtualListM2b(browser, name, url, axeSource, check) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1500 } });
  const errors = [];
  const consoleErrors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") consoleErrors.push(`${message.type()}: ${message.text()}`);
  });
  try {
    await page.goto(new URL("virtual-list-m2b.html", url).href);
    await page.waitForFunction(() => window.virtualListM2bReady === true, undefined, { timeout: 10000 });
    await checkActions(page, name, check);
    await checkSearch(page, name, check);
    await checkSortable(page, name, check);
    await checkTransition(page, name, check);
    await checkCarousel(page, browser, name, url, check);
    await checkThemeAndMedia(page, name, check);
    await checkRejected(page, name, check);
    await page.addScriptTag({ content: axeSource });
    const axeViolations = await page.evaluate(async () => {
      const results = await window.axe.run({
        exclude: [[".mtrl-search"], ["#carousel-core"]],
      }, { resultTypes: ["violations"] });
      return results.violations.map((violation) => ({
        id: violation.id,
        impact: violation.impact,
        targets: violation.nodes.map((node) => node.target),
      }));
    });
    check(axeViolations.length === 0, `${name}: M2b axe violations ${JSON.stringify(axeViolations)}`);
    check(errors.length === 0, `${name}: M2b page errors ${JSON.stringify(errors)}`);
    check(consoleErrors.length === 0, `${name}: M2b console errors/warnings ${JSON.stringify(consoleErrors)}`);
  } finally {
    await page.close();
  }
}
