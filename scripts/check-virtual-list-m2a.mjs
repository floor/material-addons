// M2a virtual list browser conformance: AutoSize, Data, Page, Snapshots and
// the Stage 1 lifecycle/recycling cases, in Chromium and WebKit.

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function checkAutosize(page, name, check) {
  await page.waitForFunction(() => {
    const fixture = window.virtualListFixture;
    return fixture && fixture.autosize && fixture.autosize.list.isMeasured(0) && fixture.autosize.list.isMeasured(6);
  }, undefined, { timeout: 5000 });
  await page.waitForFunction(() => {
    const image = window.virtualListFixture.autosize.image;
    return image.complete && image.naturalHeight > 0;
  }, undefined, { timeout: 5000 });
  const initial = await page.evaluate(() => {
    const list = document.getElementById("autosize");
    const all = [...list.querySelectorAll(".mtrl-virtual-list-engine-item")];
    const rect = (element) => {
      const box = element.getBoundingClientRect();
      return { x: box.x, y: box.y, width: box.width, height: box.height };
    };
    const byId = (id) => all.find((item) => item.getAttribute("data-id") === id);
    const media = byId("auto-video");
    const slot = media.querySelector(".mtrl-list__leading--video");
    const sorted = all.map((item) => ({
      id: item.getAttribute("data-id"),
      height: item.getBoundingClientRect().height,
      top: item.getBoundingClientRect().top,
      topAligned: item.classList.contains("mtrl-list__item--top-aligned"),
      inlineHeight: item.style.height,
    })).sort((a, b) => a.top - b.top);
    const gaps = sorted.slice(1).map((item, index) => item.top - (sorted[index].top + sorted[index].height));
    return {
      rows: sorted,
      media: {
        height: media.getBoundingClientRect().height,
        slotWidth: slot.getBoundingClientRect().width,
        slotHeight: slot.getBoundingClientRect().height,
        topAligned: media.classList.contains("mtrl-list__item--top-aligned"),
        threeLine: media.classList.contains("mtrl-list__item--three-line"),
      },
      gaps,
      measured: window.virtualListFixture.autosize.list.getMeasuredCount(),
    };
  });
  check(initial.media.slotWidth === 114 && initial.media.slotHeight === 64,
    `${name}: autosize three-line video slot reads ${JSON.stringify(initial.media)}`);
  check(initial.media.height >= 80 && initial.media.topAligned && initial.media.threeLine,
    `${name}: autosize media row reads ${JSON.stringify(initial.media)}`);
  check(initial.rows.length > 0 && initial.rows.every((item) => parseFloat(item.inlineHeight) > 0),
    `${name}: autosize rows keep measured inline heights ${JSON.stringify(initial.rows)}`);
  check(initial.gaps.every((gap) => Math.abs(gap - 2) <= 0.75),
    `${name}: autosize segmented gaps drifted ${JSON.stringify(initial.gaps)}`);
  check(initial.measured >= initial.rows.length,
    `${name}: autosize measured count ${initial.measured} < mounted ${initial.rows.length}`);

  await page.evaluate(() => window.virtualListFixture.autosize.list.scrollToIndex(6, "start"));
  await page.waitForFunction(() => {
    const image = document.querySelector("#autosize [data-id='auto-image']");
    const anchor = document.querySelector("#autosize [data-id='auto-6']");
    return image && anchor;
  }, undefined, { timeout: 5000 });
  const before = await page.evaluate(() => {
    const list = document.getElementById("autosize");
    const viewport = list.querySelector(".mtrl-virtual-list-engine-viewport");
    const row = list.querySelector("[data-id='auto-image']");
    const anchor = list.querySelector("[data-id='auto-6']");
    return {
      anchorTop: anchor.getBoundingClientRect().top - viewport.getBoundingClientRect().top,
      imageHeight: row.getBoundingClientRect().height,
    };
  });
  await page.evaluate(() => {
    const fixture = window.virtualListFixture.autosize;
    fixture.image.src = fixture.svgUrl(160);
  });
  await page.waitForFunction((previousHeight) => {
    const row = document.querySelector("#autosize [data-id='auto-image']");
    return row && row.getBoundingClientRect().height > previousHeight + 80
      && row.classList.contains("mtrl-list__item--top-aligned");
  }, before.imageHeight, { timeout: 5000 });
  const after = await page.evaluate(() => {
    const list = document.getElementById("autosize");
    const viewport = list.querySelector(".mtrl-virtual-list-engine-viewport");
    const row = list.querySelector("[data-id='auto-image']");
    const anchor = list.querySelector("[data-id='auto-6']");
    const rows = [...list.querySelectorAll(".mtrl-virtual-list-engine-item")]
      .map((item) => ({
        height: item.getBoundingClientRect().height,
        top: item.getBoundingClientRect().top,
      }))
      .sort((a, b) => a.top - b.top);
    const gaps = rows.slice(1).map((item, index) => item.top - (rows[index].top + rows[index].height));
    return {
      anchorTop: anchor.getBoundingClientRect().top - viewport.getBoundingClientRect().top,
      imageHeight: row.getBoundingClientRect().height,
      topAligned: row.classList.contains("mtrl-list__item--top-aligned"),
      gaps,
    };
  });
  check(Math.abs(after.anchorTop - before.anchorTop) <= 1.5,
    `${name}: autosize anchor moved ${before.anchorTop} -> ${after.anchorTop} on image load`);
  check(after.imageHeight > before.imageHeight + 80 && after.topAligned,
    `${name}: autosize image row after load reads ${JSON.stringify(after)}`);
  check(after.gaps.every((gap) => Math.abs(gap - 2) <= 0.75),
    `${name}: autosize gaps after image load drifted ${JSON.stringify(after.gaps)}`);

  await page.evaluate(() => window.virtualListFixture.autosize.list.scrollToIndex(0, "start"));
  await page.waitForFunction(() => document.querySelector("#autosize [data-id='auto-video']"), undefined, { timeout: 5000 });
  await page.evaluate(async () => {
    const host = document.getElementById("autosize");
    const fixture = window.virtualListFixture.autosize;
    host.style.setProperty("--mtrl-density", "-2");
    host.style.fontSize = "18px";
    host.style.width = "300px";
    fixture.list.remeasure();
  });
  await page.waitForFunction(() => {
    const row = document.querySelector("#autosize [data-id='auto-video']");
    return row && row.style.height && parseFloat(row.style.height) <= 84;
  }, undefined, { timeout: 5000 });
  const density = await page.evaluate(() => {
    const host = document.getElementById("autosize");
    const row = host.querySelector("[data-id='auto-video']");
    const rows = [...host.querySelectorAll(".mtrl-virtual-list-engine-item")].map((item) => ({
      height: item.getBoundingClientRect().height,
      top: item.getBoundingClientRect().top,
    })).sort((a, b) => a.top - b.top);
    const gaps = rows.slice(1).map((item, index) => item.top - (rows[index].top + rows[index].height));
    return {
      width: row.getBoundingClientRect().width,
      height: row.getBoundingClientRect().height,
      gaps,
    };
  });
  check(Math.abs(density.width - 300) <= 1, `${name}: autosize row width after resize reads ${density.width}`);
  check(density.height <= 84 && density.gaps.every((gap) => Math.abs(gap - 2) <= 0.75),
    `${name}: autosize density/resize geometry reads ${JSON.stringify(density)}`);
  await page.evaluate(() => {
    const host = document.getElementById("autosize");
    const fixture = window.virtualListFixture.autosize;
    host.style.removeProperty("--mtrl-density");
    host.style.fontSize = "";
    host.style.width = "";
    fixture.list.remeasure();
  });
  await page.waitForFunction(() => {
    const row = document.querySelector("#autosize [data-id='auto-video']");
    return row && row.style.height && parseFloat(row.style.height) > 84;
  }, undefined, { timeout: 5000 });

  const gaps = await page.evaluate(async () => {
    const api = window.virtualListApi;
    const host = document.createElement("div");
    host.style.cssText = "position:relative;width:360px;height:224px";
    document.body.append(host);
    const items = [0, 1, 2].map((index) => ({ id: `gap-${index}`, headline: `Gap ${index}` }));
    const run = async (value) => {
      host.style.setProperty("--mtrl-list-segmented-gap", value);
      const list = api.createVirtualList({
        container: host,
        ariaLabel: `gap ${value}`,
        variant: "segmented",
        item: { height: 56 },
        items,
      });
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const result = [...host.querySelectorAll(".mtrl-virtual-list-engine-item")]
        .map((row) => Math.round(parseFloat(row.style.transform.match(/translateY\(([-\d.]+)px\)/)[1])))
        .sort((a, b) => a - b);
      list.destroy();
      return result;
    };
    const rem = await run("0.5rem");
    const calc = await run("calc(6px + 0.375rem)");
    const zero = await run("0px");
    host.remove();
    return { rem, calc, zero };
  });
  check(gaps.rem.join() === "8,72,136",
    `${name}: CSS rem segmented gap reads ${JSON.stringify(gaps.rem)}`);
  check(gaps.calc.join() === "8,76,144",
    `${name}: CSS calc segmented gap reads ${JSON.stringify(gaps.calc)}`);
  check(gaps.zero.join() === "8,64,120",
    `${name}: CSS zero segmented gap reads ${JSON.stringify(gaps.zero)}`);
}

async function checkData(page, name, check) {
  const initial = await page.evaluate(() => {
    const fixture = window.virtualListFixture.data;
    const status = document.querySelector("#data .mtrl-virtual-list__status");
    return {
      requests: fixture.state.requests.map((request) => ({
        offset: request.offset,
        source: request.source,
        aborted: request.signal.aborted,
      })),
      status: {
        hidden: status.hidden,
        state: status.dataset.state,
        role: status.getAttribute("role"),
        text: status.querySelector(".mtrl-virtual-list__status-text")?.textContent,
        indicator: Boolean(status.querySelector(".mtrl-loading-indicator:not([hidden])")),
      },
      busy: fixture.list.element.getAttribute("aria-busy"),
    };
  });
  check(initial.requests.length === 1 && initial.requests[0].offset === 0 && initial.requests[0].source === "A",
    `${name}: data initial requests read ${JSON.stringify(initial.requests)}`);
  check(initial.status.hidden === false && initial.status.state === "loading"
    && initial.status.role === "status" && initial.status.text === "Loading items…"
    && initial.status.indicator === true && initial.busy === "true",
  `${name}: data loading status reads ${JSON.stringify(initial)}`);

  await page.evaluate(() => {
    const fixture = window.virtualListFixture.data;
    const request = fixture.state.requests.find((item) => item.offset === 0 && !item.settled);
    request.resolve({ items: fixture.items(request.source, request.offset, request.limit), total: 400 });
  });
  await page.waitForFunction(() => {
    const status = document.querySelector("#data .mtrl-virtual-list__status");
    const row = document.querySelector("#data [data-id='A-0'] .mtrl-list__headline");
    return status.hidden && row?.textContent === "A contact 0";
  }, undefined, { timeout: 5000 });
  const loaded = await page.evaluate(() => ({
    status: document.querySelector("#data .mtrl-virtual-list__status").hidden,
    busy: window.virtualListFixture.data.list.element.getAttribute("aria-busy"),
    rows: document.querySelectorAll("#data .mtrl-list__item").length,
  }));
  check(loaded.status === true && loaded.busy === null && loaded.rows > 0 && loaded.rows < 50,
    `${name}: data loaded state reads ${JSON.stringify(loaded)}`);

  await page.evaluate(() => window.virtualListFixture.data.list.scrollToIndex(300, "start"));
  await page.waitForFunction(() => document.querySelectorAll("#data .mtrl-virtual-list-engine-item--placeholder").length > 0,
    undefined, { timeout: 5000 });
  const placeholders = await page.evaluate(() => {
    const fixture = window.virtualListFixture.data;
    const rows = [...document.querySelectorAll("#data .mtrl-virtual-list-engine-item--placeholder")];
    return {
      count: rows.length,
      allInert: rows.every((row) => row.hasAttribute("inert")),
      allHidden: rows.every((row) => row.getAttribute("aria-hidden") === "true"),
      allDisabled: rows.every((row) => row.getAttribute("aria-disabled") === "true"),
      allPlaceholderClass: rows.every((row) => row.classList.contains("mtrl-list__item--placeholder")),
      noSlots: rows.every((row) => row.querySelector(".mtrl-list__leading") === null),
      masked: rows.every((row) => /^x+$/.test(row.querySelector(".mtrl-list__headline")?.textContent ?? "")),
      pending: fixture.state.requests.filter((request) => !request.settled && request.offset > 0).map((request) => request.offset),
    };
  });
  check(placeholders.count > 0 && placeholders.allInert && placeholders.allHidden
    && placeholders.allDisabled && placeholders.allPlaceholderClass && placeholders.noSlots && placeholders.masked
    && placeholders.pending.length > 0,
  `${name}: data placeholder rows read ${JSON.stringify(placeholders)}`);
  await page.evaluate(() => {
    const fixture = window.virtualListFixture.data;
    for (const request of fixture.state.requests) {
      if (!request.settled && request.offset > 0) {
        request.resolve({ items: fixture.items(request.source, request.offset, request.limit), total: 400 });
      }
    }
  });
  await page.waitForFunction(() => {
    const row = document.querySelector("#data [data-id='A-300']");
    return document.querySelectorAll("#data .mtrl-virtual-list-engine-item--placeholder").length === 0
      && row?.querySelector(".mtrl-list__headline")?.textContent === "A contact 300";
  }, undefined, { timeout: 5000 });
  const replaced = await page.evaluate(() => {
    const row = document.querySelector("#data [data-id='A-300']");
    return {
      inert: row.hasAttribute("inert"),
      hidden: row.getAttribute("aria-hidden"),
      disabled: row.getAttribute("aria-disabled"),
      placeholderClass: row.classList.contains("mtrl-list__item--placeholder"),
      leading: Boolean(row.querySelector(".mtrl-list__leading--icon")),
      supporting: row.querySelector(".mtrl-list__supporting")?.textContent ?? null,
    };
  });
  check(!replaced.inert && replaced.hidden === null && replaced.disabled === null
    && !replaced.placeholderClass && replaced.leading && replaced.supporting !== null,
  `${name}: data loaded replacement reads ${JSON.stringify(replaced)}`);

  await page.evaluate(() => window.virtualListFixture.data.list.scrollToIndex(150, "start"));
  await page.waitForFunction(() => {
    const fixture = window.virtualListFixture.data;
    return fixture.state.requests.some((request) => !request.settled && request.offset > 0);
  }, undefined, { timeout: 5000 });
  await page.evaluate(() => {
    const fixture = window.virtualListFixture.data;
    const request = fixture.state.requests.find((item) => !item.settled && item.offset > 0);
    request.reject(new Error("network down"));
  });
  await page.waitForFunction(() => {
    const status = document.querySelector("#data .mtrl-virtual-list__status");
    return !status.hidden && status.dataset.state === "error";
  }, undefined, { timeout: 5000 });
  const errorState = await page.evaluate(() => {
    const status = document.querySelector("#data .mtrl-virtual-list__status");
    return {
      role: status.getAttribute("role"),
      live: status.getAttribute("aria-live"),
      text: status.querySelector(".mtrl-virtual-list__status-text")?.textContent,
      retry: status.querySelector(".mtrl-virtual-list__status-retry:not([hidden])")?.textContent ?? null,
    };
  });
  check(errorState.role === "alert" && errorState.live === "assertive"
    && errorState.text === "Could not load items." && errorState.retry === "Retry",
  `${name}: data error status reads ${JSON.stringify(errorState)}`);
  await page.locator("#data .mtrl-virtual-list__status-retry").click();
  await page.waitForFunction(() => {
    const fixture = window.virtualListFixture.data;
    const status = document.querySelector("#data .mtrl-virtual-list__status");
    return !status.hidden && status.dataset.state === "loading"
      && fixture.state.requests.some((request) => !request.settled);
  }, undefined, { timeout: 5000 });
  await page.evaluate(() => {
    const fixture = window.virtualListFixture.data;
    for (const request of fixture.state.requests) {
      if (!request.settled) request.resolve({ items: fixture.items(request.source, request.offset, request.limit), total: 400 });
    }
  });
  await page.waitForFunction(() => {
    const status = document.querySelector("#data .mtrl-virtual-list__status");
    return status.hidden && document.querySelectorAll("#data .mtrl-virtual-list-engine-item--placeholder").length === 0;
  }, undefined, { timeout: 5000 });
  const retried = await page.evaluate(() => ({
    rows: document.querySelectorAll("#data .mtrl-list__item").length,
    status: document.querySelector("#data .mtrl-virtual-list__status").hidden,
  }));
  check(retried.rows > 0 && retried.status === true, `${name}: data retry state reads ${JSON.stringify(retried)}`);

  await page.evaluate(() => {
    const fixture = window.virtualListFixture.data;
    fixture.state.source = "old";
    fixture.list.reload();
  });
  await page.waitForFunction(() => {
    const fixture = window.virtualListFixture.data;
    return fixture.state.requests.some((request) => !request.settled && request.source === "old");
  }, undefined, { timeout: 5000 });
  await page.evaluate(() => {
    const fixture = window.virtualListFixture.data;
    window.__virtualListOldRequest = fixture.state.requests.find((request) => !request.settled && request.source === "old");
    fixture.state.source = "new";
    fixture.list.reload();
  });
  await page.waitForFunction(() => {
    const fixture = window.virtualListFixture.data;
    return window.__virtualListOldRequest.signal.aborted
      && fixture.state.requests.some((request) => !request.settled && request.source === "new");
  }, undefined, { timeout: 5000 });
  await page.evaluate(() => {
    const fixture = window.virtualListFixture.data;
    const request = fixture.state.requests.find((item) => !item.settled && item.source === "new");
    request.resolve({ items: fixture.items("new", request.offset, request.limit), total: 300 });
  });
  await page.waitForFunction(() => {
    const status = document.querySelector("#data .mtrl-virtual-list__status");
    return status.hidden && document.querySelector("#data [data-id='new-0'] .mtrl-list__headline")?.textContent === "new contact 0";
  }, undefined, { timeout: 5000 });
  const late = await page.evaluate(async () => {
    const fixture = window.virtualListFixture.data;
    const old = window.__virtualListOldRequest;
    old.resolve({ items: fixture.items("old", 0, 50), total: 400 });
    await new Promise((resolve) => setTimeout(resolve, 50));
    return {
      settled: old.settled,
      aborted: old.signal.aborted,
      oldRow: Boolean(document.querySelector("#data [data-id='old-0']")),
      newRow: document.querySelector("#data [data-id='new-0'] .mtrl-list__headline")?.textContent,
      abortedCount: fixture.state.aborted.length,
    };
  });
  check(late.settled && late.aborted && !late.oldRow && late.newRow === "new contact 0" && late.abortedCount >= 1,
    `${name}: late old source response reads ${JSON.stringify(late)}`);

  await page.evaluate(() => {
    const fixture = window.virtualListFixture.data;
    fixture.state.source = "empty";
    fixture.list.reload();
  });
  await page.waitForFunction(() => {
    const fixture = window.virtualListFixture.data;
    return fixture.state.requests.some((request) => !request.settled && request.source === "empty");
  }, undefined, { timeout: 5000 });
  await page.evaluate(() => {
    const fixture = window.virtualListFixture.data;
    const request = fixture.state.requests.find((item) => !item.settled && item.source === "empty");
    request.resolve({ items: [], total: 0 });
  });
  await page.waitForFunction(() => {
    const status = document.querySelector("#data .mtrl-virtual-list__status");
    return !status.hidden && status.dataset.state === "empty";
  }, undefined, { timeout: 5000 });
  const emptyState = await page.evaluate(() => {
    const status = document.querySelector("#data .mtrl-virtual-list__status");
    return {
      text: status.querySelector(".mtrl-virtual-list__status-text")?.textContent,
      role: status.getAttribute("role"),
      retry: Boolean(status.querySelector(".mtrl-virtual-list__status-retry:not([hidden])")),
    };
  });
  check(emptyState.text === "No items" && emptyState.role === "status" && !emptyState.retry,
    `${name}: data empty status reads ${JSON.stringify(emptyState)}`);
  await page.evaluate(() => {
    const fixture = window.virtualListFixture.data;
    fixture.state.source = "A";
    fixture.list.reload();
  });
  await page.waitForFunction(() => {
    const fixture = window.virtualListFixture.data;
    return fixture.state.requests.some((request) => !request.settled && request.source === "A");
  }, undefined, { timeout: 5000 });
  await page.evaluate(() => {
    const fixture = window.virtualListFixture.data;
    const request = fixture.state.requests.find((item) => !item.settled && item.source === "A");
    request.resolve({ items: fixture.items("A", request.offset, request.limit), total: 400 });
  });
  await page.waitForFunction(() => {
    const status = document.querySelector("#data .mtrl-virtual-list__status");
    return status.hidden && document.querySelector("#data [data-id='A-0'] .mtrl-list__headline")?.textContent === "A contact 0";
  }, undefined, { timeout: 5000 });

  // Data + AutoSize pair.
  await page.waitForFunction(() => {
    const fixture = window.virtualListFixture.dataAuto;
    return fixture && fixture.list.isMeasured(0) && document.querySelector("#data-autosize [data-id='G-0']");
  }, undefined, { timeout: 5000 });
  await page.evaluate(() => window.virtualListFixture.dataAuto.list.scrollToIndex(160, "start"));
  await page.waitForFunction(() => document.querySelectorAll("#data-autosize .mtrl-virtual-list-engine-item--placeholder").length > 0,
    undefined, { timeout: 5000 });
  const dataAutoPlaceholders = await page.evaluate(() => {
    const rows = [...document.querySelectorAll("#data-autosize .mtrl-virtual-list-engine-item--placeholder")];
    const all = [...document.querySelectorAll("#data-autosize .mtrl-virtual-list-engine-item")]
      .map((item) => ({
        height: item.getBoundingClientRect().height,
        top: item.getBoundingClientRect().top,
      }))
      .sort((a, b) => a.top - b.top);
    const gaps = all.slice(1).map((item, index) => item.top - (all[index].top + all[index].height));
    return {
      count: rows.length,
      allInert: rows.every((row) => row.hasAttribute("inert")),
      allMeasured: all.every((item) => item.height > 0),
      gaps,
      pending: window.virtualListFixture.dataAuto.state.requests.filter((request) => !request.settled).length,
    };
  });
  check(dataAutoPlaceholders.count > 0 && dataAutoPlaceholders.allInert && dataAutoPlaceholders.allMeasured
    && dataAutoPlaceholders.gaps.every((gap) => Math.abs(gap - 2) <= 0.75) && dataAutoPlaceholders.pending > 0,
  `${name}: data+autosize placeholders read ${JSON.stringify(dataAutoPlaceholders)}`);
  await page.evaluate(() => {
    const fixture = window.virtualListFixture.dataAuto;
    for (const request of fixture.state.requests) {
      if (!request.settled) request.resolve({ items: fixture.items("G", request.offset, request.limit), total: 220 });
    }
  });
  await page.waitForFunction(() => {
    const row = document.querySelector("#data-autosize [data-id='G-160']");
    return document.querySelectorAll("#data-autosize .mtrl-virtual-list-engine-item--placeholder").length === 0
      && row?.querySelector(".mtrl-list__headline")?.textContent === "G contact 160"
      && window.virtualListFixture.dataAuto.list.isMeasured(160);
  }, undefined, { timeout: 5000 });
  const dataAutoLoaded = await page.evaluate(() => {
    const row = document.querySelector("#data-autosize [data-id='G-160']");
    return {
      leading: Boolean(row.querySelector(".mtrl-list__leading--icon")),
      inert: row.hasAttribute("inert"),
      measured: window.virtualListFixture.dataAuto.list.isMeasured(160),
    };
  });
  check(dataAutoLoaded.leading && !dataAutoLoaded.inert && dataAutoLoaded.measured,
    `${name}: data+autosize loaded row reads ${JSON.stringify(dataAutoLoaded)}`);
}

async function checkDynamicCases(page, name, check) {
  const result = await page.evaluate(async () => {
    const api = window.virtualListApi;
    const failures = [];
    const expect = (condition, message) => { if (!condition) failures.push(message); };
    const raf = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const settle = (ms = 40) => new Promise((resolve) => setTimeout(resolve, ms));
    const mount = (height = 224, width = 360) => {
      const host = document.createElement("div");
      host.style.cssText = `position:relative;width:${width}px;height:${height}px`;
      host.style.display = "inline-block";
      document.body.append(host);
      return host;
    };
    const contacts = (count, prefix = "row") => Array.from({ length: count }, (_, index) => ({
      id: `${prefix}-${index}`,
      headline: `Contact ${index}`,
      supportingText: index % 2 === 1 ? `Team ${index}` : undefined,
      disabled: index === 1,
      department: index < count / 2 ? "A" : "B",
    }));
    const row = (host, id) => host.querySelector(`[data-id="${id}"]`);

    // Two lists.
    try {
      const first = mount();
      const second = mount();
      const a = api.createVirtualList({ container: first, ariaLabel: "first", items: contacts(5), item: { height: 56 } }, [api.selection({ mode: "single" })]);
      const b = api.createVirtualList({ container: second, ariaLabel: "second", items: contacts(5), item: { height: 56 } }, [api.selection({ mode: "single" })]);
      const ids = [...first.querySelectorAll("[role=option]"), ...second.querySelectorAll("[role=option]")].map((element) => element.id);
      expect(ids.length === 10 && new Set(ids).size === 10 && ids.every(Boolean), `two lists ids ${JSON.stringify(ids)}`);
      a.select("row-1");
      b.select("row-3");
      expect(a.getSelected().join() === "row-1" && b.getSelected().join() === "row-3", "two lists selection coupled");
      expect(row(first, "row-1")?.getAttribute("aria-selected") === "true" && row(first, "row-3")?.getAttribute("aria-selected") !== "true", "two lists aria selection");
      a.destroy();
      expect(first.children.length === 0 && row(second, "row-0")?.querySelector(".mtrl-list__headline")?.textContent === "Contact 0", "two lists teardown");
      b.destroy();
      first.remove();
      second.remove();
    } catch (error) { failures.push(`two lists: ${error.message}`); }

    // Empty-to-visible.
    try {
      const host = mount();
      const list = api.createVirtualList({ container: host, ariaLabel: "empty visible", variant: "segmented", item: { height: 56 }, items: [] });
      expect(host.querySelectorAll(".mtrl-virtual-list-engine-item").length === 0, "empty list mounted rows");
      expect(host.querySelector(".mtrl-virtual-list-engine-content")?.getAttribute("tabindex") === "0", "empty list tab stop");
      list.appendItems(contacts(3));
      await raf();
      expect(host.querySelectorAll(".mtrl-virtual-list-engine-item").length === 3, "empty-to-visible row count");
      expect(row(host, "row-0")?.dataset.segment === "first" && row(host, "row-1")?.dataset.segment === "middle" && row(host, "row-2")?.dataset.segment === "last", "empty-to-visible segments");
      expect(row(host, "row-1")?.style.transform === "translateY(66px)", `empty-to-visible transform ${row(host, "row-1")?.style.transform}`);
      list.setItems([]);
      await raf();
      expect(host.querySelectorAll(".mtrl-virtual-list-engine-item").length === 0, "visible-to-empty rows");
      list.setItems(contacts(1));
      await raf();
      expect(row(host, "row-0")?.dataset.segment === "only", "empty-to-visible single segment");
      list.destroy();
      host.remove();
    } catch (error) { failures.push(`empty-to-visible: ${error.message}`); }

    // Identical-object pool reuse.
    try {
      const shared = { id: "shared", headline: "Shared object", supportingText: "Returning" };
      const items = [shared, ...contacts(80)];
      const host = mount(224, 360);
      const list = api.createVirtualList({ container: host, ariaLabel: "pool reuse", item: { height: 72 }, items });
      expect(row(host, "shared")?.querySelector(".mtrl-list__headline")?.textContent === "Shared object", "pool reuse initial");
      list.scrollToIndex(60, "start");
      await raf();
      expect(row(host, "shared") === null, "pool reuse row did not leave");
      list.scrollToIndex(0, "start");
      await raf();
      const returned = row(host, "shared");
      expect(returned?.querySelector(".mtrl-list__headline")?.textContent === "Shared object"
        && returned?.querySelector(".mtrl-list__supporting")?.textContent === "Returning"
        && returned?.classList.contains("mtrl-list__item--two-line")
        && !returned?.hasAttribute("inert") && returned?.getAttribute("data-lines") === "2",
      `pool reuse returned row ${returned?.outerHTML}`);
      list.destroy();
      host.remove();
    } catch (error) { failures.push(`pool reuse: ${error.message}`); }

    // In-place swaps.
    try {
      const support = { id: "support", headline: "Support", supportingText: "Second line", disabled: true };
      const plain = { id: "plain", headline: "Plain" };
      const host = mount();
      const list = api.createVirtualList({ container: host, ariaLabel: "swaps", item: { height: 72 }, items: [support, plain] });
      expect(row(host, "support")?.style.transform === "translateY(8px)" && row(host, "plain")?.style.transform === "translateY(80px)", "swap initial transforms");
      list.setItems([plain, support]);
      await raf();
      const plainRow = row(host, "plain");
      const supportRow = row(host, "support");
      expect(plainRow?.style.transform === "translateY(8px)" && supportRow?.style.transform === "translateY(80px)", "swap transforms");
      expect(plainRow?.querySelector(".mtrl-list__headline")?.textContent === "Plain"
        && supportRow?.querySelector(".mtrl-list__headline")?.textContent === "Support"
        && supportRow?.querySelector(".mtrl-list__supporting")?.textContent === "Second line", "swap content");
      expect(supportRow?.classList.contains("mtrl-list__item--disabled") && supportRow?.getAttribute("aria-disabled") === "true"
        && !plainRow?.classList.contains("mtrl-list__item--disabled") && plainRow?.getAttribute("aria-disabled") === null
        && !plainRow?.classList.contains("mtrl-list__item--two-line"), "swap classes");
      list.destroy();
      host.remove();
    } catch (error) { failures.push(`in-place swaps: ${error.message}`); }

    // Recycled headings.
    try {
      const items = contacts(60);
      const host = mount();
      const list = api.createVirtualList({ container: host, ariaLabel: "recycled headings", variant: "segmented", item: { height: 56 }, items }, [
        api.groups({ getGroupForIndex: (_i, item) => item?.department ?? "A", header: { height: 40, template: (title) => { const h = document.createElement("h3"); h.textContent = title; return h; } } }),
        api.selection({ mode: "single" }),
      ]);
      for (const index of [35, 0, 58, 2, 35, 0]) {
        list.scrollToIndex(index, "start");
        await raf();
        const mounted = [...host.querySelectorAll("[data-id]")];
        for (const element of mounted) {
          const id = element.getAttribute("data-id");
          const isHeader = id.startsWith("__group_header_");
          expect(element.classList.contains("mtrl-virtual-list-engine-group-header") === isHeader, `recycled heading class ${id}`);
          if (isHeader) {
            expect(element.getAttribute("role") === "presentation" && !element.classList.contains("mtrl-list__item")
              && element.querySelector("h3")?.getAttribute("role") === "presentation"
              && /^(A|B)$/.test(element.querySelector("h3")?.textContent ?? ""), `recycled heading header ${id}`);
          } else {
            expect(element.classList.contains("mtrl-list__item") && element.getAttribute("role") === "option"
              && element.querySelector(".mtrl-list__headline")?.textContent === `Contact ${id.split("-")[1]}`, `recycled heading row ${id}`);
          }
        }
      }
      list.destroy();
      host.remove();
    } catch (error) { failures.push(`recycled headings: ${error.message}`); }

    // Teardown with pending data and AutoSize.
    try {
      const host = mount();
      let resolvePending;
      const adapter = { read: () => new Promise((resolve) => { resolvePending = resolve; }) };
      const list = api.createVirtualList({ container: host, ariaLabel: "teardown", item: { estimatedHeight: 72 } }, [api.autosize(), api.data({ adapter, total: 100 })]);
      await settle();
      expect(typeof resolvePending === "function", "teardown no pending request");
      list.destroy();
      expect(host.children.length === 0, "teardown root not removed");
      resolvePending({ items: contacts(20), total: 100 });
      await settle(80);
      expect(host.children.length === 0, "teardown late response painted");
      try { list.destroy(); } catch (error) { failures.push(`teardown second destroy: ${error.message}`); }
      host.remove();
    } catch (error) { failures.push(`teardown: ${error.message}`); }

    return failures;
  });
  check(result.length === 0, `${name}: dynamic M2a cases ${JSON.stringify(result)}`);
}

async function checkSnapshots(page, name, check) {
  const result = await page.evaluate(async () => {
    const api = window.virtualListApi;
    const failures = [];
    const expect = (condition, message) => { if (!condition) failures.push(message); };
    const raf = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const makeItems = (count = 60) => Array.from({ length: count }, (_, index) => ({
      id: `snap-${index}`, headline: `Snapshot ${index}`,
    }));
    const items = makeItems();
    const base = { dataset: "contacts", order: "name", filter: "all", revision: 1 };
    expect(api.virtualListSnapshotKey(base) === api.virtualListSnapshotKey({ ...base }), "snapshot key stable");
    expect(api.virtualListSnapshotKey(base) !== api.virtualListSnapshotKey({ ...base, dataset: "other" }), "snapshot key dataset");
    expect(api.virtualListSnapshotKey(base) !== api.virtualListSnapshotKey({ ...base, order: "recent" }), "snapshot key order");
    expect(api.virtualListSnapshotKey(base) !== api.virtualListSnapshotKey({ ...base, filter: "team" }), "snapshot key filter");
    expect(api.virtualListSnapshotKey(base) !== api.virtualListSnapshotKey({ ...base, revision: 2 }), "snapshot key revision");

    const first = document.createElement("div");
    first.style.cssText = "position:relative;width:360px;height:224px";
    document.body.append(first);
    let snapshot;
    try {
      const list = api.createVirtualList({ container: first, ariaLabel: "snapshot first", item: { height: 56 }, items }, [
        api.selection({ mode: "multiple" }),
        api.snapshots({ restorePosition: "anchor" }),
      ]);
      list.select("snap-2", "snap-5");
      list.scrollToIndex(20, "start");
      await raf();
      snapshot = list.getScrollSnapshot();
      expect(snapshot.total === 60 && snapshot.selectedIds?.join() === "snap-2,snap-5", `snapshot capture ${JSON.stringify(snapshot)}`);
      list.destroy();
    } finally { first.remove(); }

    const second = document.createElement("div");
    second.style.cssText = "position:relative;width:360px;height:224px";
    document.body.append(second);
    const outside = document.createElement("button");
    outside.textContent = "Outside control";
    document.body.append(outside);
    outside.focus();
    try {
      const list = api.createVirtualList({ container: second, ariaLabel: "snapshot second", item: { height: 72 }, items }, [
        api.selection({ mode: "multiple" }),
        api.snapshots({ restorePosition: "anchor" }),
      ]);
      let restoring = false;
      const original = list.restoreScroll.bind(list);
      list.restoreScroll = async (...args) => {
        restoring = list.element.classList.contains("mtrl-virtual-list--restoring");
        return original(...args);
      };
      list.setItems(items.filter((item) => item.id !== "snap-2"));
      const stale = { ...snapshot, selectedIds: ["snap-2", "missing", "snap-5"], focusedId: "missing" };
      await api.restoreVirtualListSnapshot(list, stale, { isValidId: (id) => list.getIndexById(id) >= 0 });
      expect(restoring, "snapshot restore did not suppress motion");
      expect(!list.element.classList.contains("mtrl-virtual-list--restoring"), "snapshot restoring class stuck");
      expect(list.getSelected().join() === "snap-5", `snapshot restored selection ${JSON.stringify(list.getSelected())}`);
      expect(document.activeElement === outside, `snapshot stole focus: ${document.activeElement?.tagName}`);
      expect(list.getScrollPosition() > 0, `snapshot did not restore scroll: ${list.getScrollPosition()}`);
      const after = list.getScrollSnapshot();
      expect(after.focusedId === undefined, `snapshot stale focus ${JSON.stringify(after)}`);
      list.destroy();
    } finally {
      outside.remove();
      second.remove();
    }
    return failures;
  });
  check(result.length === 0, `${name}: snapshot cases ${JSON.stringify(result)}`);
}

async function checkPageFixture(browser, name, url, axeSource, check) {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  const errors = [];
  const consoleErrors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") consoleErrors.push(`${message.type()}: ${message.text()}`);
  });
  try {
    await page.goto(new URL("virtual-list-page.html", url).href);
    await page.waitForFunction(() => window.virtualListPageReady === true);
    const initial = await page.evaluate(() => {
      const plain = window.virtualListPageFixture.plain.element;
      const grouped = window.virtualListPageFixture.grouped.element;
      const viewport = plain.querySelector(".mtrl-virtual-list-engine-viewport");
      return {
        plainPage: plain.classList.contains("mtrl-virtual-list-engine--page"),
        groupedPage: grouped.classList.contains("mtrl-virtual-list-engine--page"),
        grouped: grouped.classList.contains("mtrl-virtual-list-engine--grouped"),
        rootOverflow: getComputedStyle(plain).overflow,
        rootInlineHeight: plain.style.height,
        rootHeight: getComputedStyle(plain).height,
        viewportOverflowY: getComputedStyle(viewport).overflowY,
        viewportScrollHeight: viewport.scrollHeight,
        viewportClientHeight: viewport.clientHeight,
        docScrollHeight: document.scrollingElement.scrollHeight,
        innerHeight: innerHeight,
        pad: plain.style.getPropertyValue("--vlist-page-pad"),
      };
    });
    check(initial.plainPage && initial.groupedPage && initial.grouped,
      `${name}: page fixture classes read ${JSON.stringify(initial)}`);
    check(initial.viewportOverflowY === "visible" && initial.rootOverflow === "visible"
      && initial.rootInlineHeight === "auto"
      && initial.viewportScrollHeight <= initial.viewportClientHeight + 1
      && initial.docScrollHeight > initial.innerHeight,
    `${name}: page mode scrollport reads ${JSON.stringify(initial)}`);
    check(initial.pad === "64px", `${name}: page app-bar pad reads ${initial.pad}`);

    const wheelBefore = await page.evaluate(() => ({ y: scrollY, viewport: document.querySelector("#page-plain .mtrl-virtual-list-engine-viewport").scrollTop }));
    const box = await page.locator("#page-plain .mtrl-virtual-list-engine-viewport").boundingBox();
    await page.mouse.move(box.x + box.width / 2, Math.min(box.y + 100, 500));
    await page.mouse.wheel(0, 280);
    await wait(120);
    const wheelAfter = await page.evaluate(() => ({
      y: scrollY,
      viewport: document.querySelector("#page-plain .mtrl-virtual-list-engine-viewport").scrollTop,
    }));
    check(wheelAfter.y > wheelBefore.y && wheelAfter.viewport === 0,
      `${name}: page wheel trap reads ${JSON.stringify({ wheelBefore, wheelAfter })}`);

    await page.evaluate(() => {
      window.virtualListPageFixture.setAppBarHeight(120);
      window.virtualListPageFixture.plain.scrollToIndex(20, "start");
    });
    await wait(120);
    const inset = await page.evaluate(() => {
      const plain = window.virtualListPageFixture.plain;
      const row = document.querySelector("#page-plain [data-id='page-20']");
      return {
        pad: plain.element.style.getPropertyValue("--vlist-page-pad"),
        rowTop: row.getBoundingClientRect().top,
        barHeight: window.virtualListPageFixture.appBar.getBoundingClientRect().height,
        innerHeight,
      };
    });
    check(inset.pad === "120px" && inset.barHeight === 120 && inset.rowTop >= 119 && inset.rowTop <= inset.innerHeight - 16,
      `${name}: page live app-bar inset reads ${JSON.stringify(inset)}`);

    await page.locator("#page-plain .mtrl-virtual-list-engine-content").focus();
    await page.keyboard.press("End");
    await wait(160);
    const endState = await page.evaluate(() => {
      const plain = document.getElementById("page-plain");
      const content = plain.querySelector(".mtrl-virtual-list-engine-content");
      const active = content.getAttribute("aria-activedescendant");
      const target = active ? document.getElementById(active) : null;
      const rect = target?.getBoundingClientRect();
      return {
        active: target?.getAttribute("data-id") ?? null,
        rect: rect ? { top: rect.top, bottom: rect.bottom } : null,
        focus: document.activeElement === content,
        innerHeight,
      };
    });
    check(endState.active === "page-119" && endState.focus && endState.rect
      && endState.rect.top >= 119 && endState.rect.bottom <= endState.innerHeight - 7,
    `${name}: page keyboard End reveal reads ${JSON.stringify(endState)}`);

    await page.evaluate(() => window.virtualListPageFixture.grouped.scrollToIndex(45, "start"));
    await wait(160);
    const groupState = await page.evaluate(() => {
      const list = document.getElementById("page-groups");
      const sticky = list.querySelector(".mtrl-virtual-list-engine-sticky-header");
      const header = list.querySelector(".mtrl-virtual-list-engine-group-header");
      const option = list.querySelector("[role=option]");
      return {
        pad: window.virtualListPageFixture.grouped.element.style.getPropertyValue("--vlist-page-pad"),
        stickyTopStyle: sticky.style.top,
        stickyRectTop: sticky.getBoundingClientRect().top,
        stickyText: sticky.textContent,
        stickyHidden: sticky.getAttribute("aria-hidden"),
        headerRole: header?.getAttribute("role") ?? null,
        headingRole: header?.querySelector("h3")?.getAttribute("role") ?? null,
        optionRole: option?.getAttribute("role") ?? null,
        setsize: option?.getAttribute("aria-setsize") ?? null,
      };
    });
    check(groupState.pad === "120px" && groupState.stickyTopStyle === "120px"
      && Math.abs(groupState.stickyRectTop - 120) <= 2 && groupState.stickyText.includes("Volunteers")
      && groupState.stickyHidden === "true" && groupState.headerRole === "presentation"
      && groupState.headingRole === "presentation" && groupState.optionRole === "option"
      && groupState.setsize === "80",
    `${name}: page+groups sticky reads ${JSON.stringify(groupState)}`);

    await page.setViewportSize({ width: 420, height: 520 });
    await wait(160);
    await page.locator("#page-groups .mtrl-virtual-list-engine-content").focus();
    await page.keyboard.press("End");
    await wait(160);
    const resized = await page.evaluate(() => {
      const list = document.getElementById("page-groups");
      const sticky = list.querySelector(".mtrl-virtual-list-engine-sticky-header");
      const content = list.querySelector(".mtrl-virtual-list-engine-content");
      const active = content.getAttribute("aria-activedescendant");
      const target = active ? document.getElementById(active) : null;
      const rect = target?.getBoundingClientRect();
      return {
        innerHeight,
        pad: window.virtualListPageFixture.grouped.element.style.getPropertyValue("--vlist-page-pad"),
        stickyTop: sticky.style.top,
        active: target?.getAttribute("data-id") ?? null,
        rect: rect ? { top: rect.top, bottom: rect.bottom } : null,
      };
    });
    check(resized.pad === "120px" && resized.stickyTop === "120px"
      && resized.active === "grouped-79" && resized.rect
      && resized.rect.top >= 119 && resized.rect.bottom <= resized.innerHeight - 7,
    `${name}: page resize/keyboard reveal reads ${JSON.stringify(resized)}`);

    await page.addScriptTag({ content: axeSource });
    const axeViolations = await page.evaluate(async () => {
      const results = await window.axe.run(document, { resultTypes: ["violations"] });
      return results.violations.map((violation) => ({
        id: violation.id, impact: violation.impact, targets: violation.nodes.map((node) => node.target),
      }));
    });
    check(axeViolations.length === 0, `${name}: page fixture axe violations ${JSON.stringify(axeViolations)}`);
    check(errors.length === 0 && consoleErrors.length === 0,
      `${name}: page fixture errors ${JSON.stringify({ errors, consoleErrors })}`);
  } finally {
    await page.close();
  }
}

export async function checkVirtualListM2a(page, browser, name, url, axeSource, check) {
  const steps = [
    ["autosize", () => checkAutosize(page, name, check)],
    ["data", () => checkData(page, name, check)],
    ["snapshots", () => checkSnapshots(page, name, check)],
    ["dynamic", () => checkDynamicCases(page, name, check)],
    ["page", () => checkPageFixture(browser, name, url, axeSource, check)],
  ];
  for (const [label, run] of steps) {
    try {
      await run();
    } catch (error) {
      throw new Error(`M2a ${label}: ${error.message}`);
    }
  }
}
