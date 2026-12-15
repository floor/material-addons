// src/components/event-calendar/event-calendar.ts

/**
 * The event calendar: a read-only month grid and a chronological agenda over
 * caller-provided keyed events. The calendar is controlled: navigation, view
 * switches and activating a month day are proposals emitted as `rangechange`;
 * only `update`/`setOptions` commits a view or date. Activating an event emits
 * `eventactivate` with its stable id. Timed events use inclusive start and
 * exclusive end instants; all-day events use inclusive start and exclusive end
 * `YYYY-MM-DD` date keys. All display math uses the explicit IANA time zone
 * (UTC by default) and platform Intl formatting.
 */

import { createBase, pipe, withElement, withLifecycle } from "material/core/compose";
import { createButton, type ButtonComponent } from "material/components/button";
import { createIconButton, type IconButtonComponent } from "material/components/icon-button";
import {
  allDayCoversDay,
  buildPlan,
  createSettings,
  eventsInRange,
  getElementConfig,
  navigationTarget,
  normalizeData,
  proposedOptions,
  publicEvent,
  resolveOptions,
  snapshotData,
  snapshotOptions,
  timedOverlapsDay,
  type CalendarPlan,
  type EventCalendarSettings,
  type NormalizedAllDayEvent,
  type NormalizedEvent,
  type NormalizedTimedEvent,
  type ResolvedEventCalendarOptions,
} from "./config";
import { EVENT_CALENDAR_EVENTS } from "./constants";
import {
  addDaysKey,
  createFormatting,
  localDateKey,
  monthKey,
  startOfDayInZone,
  type CalendarFormatting,
} from "./time";
import type {
  EventCalendarComponent,
  EventCalendarConfig,
  EventCalendarData,
  EventCalendarEventActivateEvent,
  EventCalendarEvents,
  EventCalendarNavigationReason,
  EventCalendarOptions,
  EventCalendarRangeChangeEvent,
  EventCalendarView,
  EventCalendarVisibleRange,
} from "./types";

export type { EventCalendarComponent };

interface EventCalendarHost {
  element: HTMLElement;
}

interface EventCalendarCore {
  update: (next: { data?: EventCalendarData; options?: EventCalendarOptions }) => void;
  setData: (data: EventCalendarData) => void;
  setOptions: (options: EventCalendarOptions) => void;
  getData: () => EventCalendarData;
  getOptions: () => EventCalendarOptions;
  getRange: () => EventCalendarVisibleRange;
  on: <K extends keyof EventCalendarEvents>(event: K, handler: EventCalendarEvents[K]) => void;
  off: <K extends keyof EventCalendarEvents>(event: K, handler: EventCalendarEvents[K]) => void;
  destroy: () => void;
}

const CHEVRON_LEFT =
  '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M15.4 7.4 14 6l-6 6 6 6 1.4-1.4L10.8 12z"/></svg>';
const CHEVRON_RIGHT =
  '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8.6 16.6 10 18l6-6-6-6-1.4 1.4L13.2 12z"/></svg>';

let instances = 0;

interface FocusTarget {
  key: string;
}

const eventStartAttribute = (event: NormalizedEvent): string =>
  event.kind === "all-day" ? event.startKey : new Date(event.startMs).toISOString();
const eventEndAttribute = (event: NormalizedEvent): string =>
  event.kind === "all-day" ? event.endKey : new Date(event.endMs).toISOString();

const eventAriaLabel = (event: NormalizedEvent, formatting: CalendarFormatting): string => {
  if (event.kind === "all-day") {
    const lastDay = addDaysKey(event.endKey, -1);
    const when = event.startKey === lastDay
      ? formatting.formatDateLong(event.startKey)
      : `${formatting.formatDateLong(event.startKey)} through ${formatting.formatDateLong(lastDay)}`;
    return `${event.title}, all day, ${when}`;
  }
  return `${event.title}, ${formatting.formatInstantLong(event.startMs)} to ${formatting.formatInstantLong(event.endMs)}`;
};

const withEventCalendarCore =
  (settings: EventCalendarSettings, config: EventCalendarConfig) =>
  (component: EventCalendarHost): EventCalendarHost & { eventCalendar: EventCalendarCore } => {
    const root = component.element;
    const doc = root.ownerDocument;
    let current = settings;
    let events = normalizeData(config.data);
    let destroyed = false;
    let rovingDate = current.options.date;
    let lastPlan: CalendarPlan = buildPlan(current.options);

    const rangeHandlers = new Set<EventCalendarEvents["rangechange"]>();
    const activateHandlers = new Set<EventCalendarEvents["eventactivate"]>();
    if (config.onRangeChange) rangeHandlers.add(config.onRangeChange);
    if (config.on?.rangechange) rangeHandlers.add(config.on.rangechange);
    if (config.onEventActivate) activateHandlers.add(config.onEventActivate);
    if (config.on?.eventactivate) activateHandlers.add(config.on.eventactivate);

    const instanceId = ++instances;
    const headingId = `mtrl-event-calendar-${instanceId}-heading`;

    const previousButton: IconButtonComponent = createIconButton({
      ariaLabel: "Previous month",
      icon: CHEVRON_LEFT,
      variant: "standard",
      size: "s",
      tooltip: false,
      class: "mtrl-event-calendar__nav-button",
    });
    const nextButton: IconButtonComponent = createIconButton({
      ariaLabel: "Next month",
      icon: CHEVRON_RIGHT,
      variant: "standard",
      size: "s",
      tooltip: false,
      class: "mtrl-event-calendar__nav-button",
    });
    const todayButton: ButtonComponent = createButton({
      text: "Today",
      variant: "text",
      size: "s",
      class: "mtrl-event-calendar__today-button",
    });
    const makeViewButton = (view: EventCalendarView, text: string): ButtonComponent =>
      createButton({
        text,
        variant: "tonal",
        size: "s",
        toggle: true,
        toggleOnClick: false,
        selected: false,
        class: "mtrl-event-calendar__view-button",
      });
    const viewButtons: Record<EventCalendarView, ButtonComponent> = {
      month: makeViewButton("month", "Month"),
      agenda: makeViewButton("agenda", "Agenda"),
    };
    const coreButtons = [previousButton, nextButton, todayButton, viewButtons.month, viewButtons.agenda];

    const setButtonAction = (
      button: ButtonComponent | IconButtonComponent,
      action: string,
      focusKey: string,
    ): void => {
      button.element.setAttribute("data-action", action);
      button.element.setAttribute("data-focus-key", focusKey);
    };
    setButtonAction(previousButton, "previous", "nav:previous");
    setButtonAction(nextButton, "next", "nav:next");
    setButtonAction(todayButton, "today", "nav:today");
    for (const view of Object.keys(viewButtons) as EventCalendarView[]) {
      const button = viewButtons[view];
      setButtonAction(button, "view", `view:${view}`);
      button.element.setAttribute("data-view", view);
    }

    const toolbar = doc.createElement("div");
    toolbar.className = "mtrl-event-calendar__toolbar";

    const heading = doc.createElement("h2");
    heading.className = "mtrl-event-calendar__heading";
    heading.id = headingId;

    const navigation = doc.createElement("div");
    navigation.className = "mtrl-event-calendar__nav";
    navigation.append(previousButton.element, todayButton.element, nextButton.element);

    const views = doc.createElement("div");
    views.className = "mtrl-event-calendar__views";
    views.setAttribute("role", "group");
    views.setAttribute("aria-label", "Calendar view");
    views.append(viewButtons.month.element, viewButtons.agenda.element);

    toolbar.append(heading, navigation, views);

    const body = doc.createElement("div");
    body.className = "mtrl-event-calendar__body";

    root.setAttribute("role", "region");
    root.append(toolbar, body);

    const emitRange = (
      proposed: ResolvedEventCalendarOptions,
      reason: EventCalendarNavigationReason,
    ): void => {
      if (destroyed) return;
      const plan = buildPlan(proposed);
      const detail: EventCalendarRangeChangeEvent = {
        view: proposed.view,
        date: proposed.date,
        start: new Date(plan.startMs),
        end: new Date(plan.endMs),
        reason,
      };
      for (const handler of [...rangeHandlers]) {
        if (destroyed) return;
        handler(detail);
      }
    };

    const requestNavigation = (reason: "previous" | "next" | "today" | "date", dateOverride?: string): void => {
      if (destroyed) return;
      const target = navigationTarget(current.options, reason, dateOverride);
      emitRange(proposedOptions(current.options, target), reason);
    };

    const requestView = (view: EventCalendarView): void => {
      if (destroyed) return;
      emitRange(proposedOptions(current.options, { view }), "view");
    };

    const activateEvent = (id: string, source: "pointer" | "keyboard"): void => {
      if (destroyed) return;
      const found = events.find((event) => event.id === id);
      if (!found) return;
      const detail: EventCalendarEventActivateEvent = { id: found.id, event: publicEvent(found), source };
      for (const handler of [...activateHandlers]) {
        if (destroyed) return;
        handler(detail);
      }
    };

    const findControl = (target: EventTarget | null): HTMLElement | null => {
      const node = target as { closest?: (selector: string) => HTMLElement | null } | null;
      if (!node || typeof node.closest !== "function") return null;
      const control = node.closest("[data-action]");
      return control && root.contains(control) ? control : null;
    };

    const onClick = (event: Event): void => {
      if (destroyed) return;
      const control = findControl(event.target);
      if (!control) return;
      const action = control.getAttribute("data-action");
      if (action === "previous" || action === "next" || action === "today") {
        requestNavigation(action);
        return;
      }
      if (action === "view") {
        const view = control.getAttribute("data-view");
        if (view === "month" || view === "agenda") requestView(view);
        return;
      }
      if (action === "day") {
        const date = control.getAttribute("data-date");
        if (date) requestNavigation("date", date);
        return;
      }
      if (action === "event") {
        const id = control.getAttribute("data-event-id");
        if (!id) return;
        const detail = (event as MouseEvent).detail;
        activateEvent(id, detail === 0 ? "keyboard" : "pointer");
      }
    };

    const focusDay = (dateKey: string): void => {
      const buttons = Array.from(body.querySelectorAll<HTMLElement>('[data-action="day"]'));
      let target: HTMLElement | null = null;
      for (const button of buttons) {
        const isTarget = button.getAttribute("data-date") === dateKey;
        button.tabIndex = isTarget ? 0 : -1;
        if (isTarget) target = button;
      }
      if (target) target.focus({ preventScroll: false });
    };

    const onKeyDown = (event: KeyboardEvent): void => {
      if (destroyed || event.defaultPrevented) return;
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const control = findControl(event.target);
      if (!control || control.getAttribute("data-action") !== "day") return;
      const date = control.getAttribute("data-date");
      if (!date) return;
      const keys = lastPlan.gridKeys;
      if (keys.length === 0) return;
      let nextDate: string | null = null;
      if (event.key === "ArrowLeft") nextDate = addDaysKey(date, -1);
      else if (event.key === "ArrowRight") nextDate = addDaysKey(date, 1);
      else if (event.key === "ArrowUp") nextDate = addDaysKey(date, -7);
      else if (event.key === "ArrowDown") nextDate = addDaysKey(date, 7);
      else if (event.key === "Home" || event.key === "End") {
        const index = keys.indexOf(date);
        if (index < 0) return;
        const rowStart = Math.floor(index / 7) * 7;
        nextDate = keys[rowStart + (event.key === "End" ? 6 : 0)];
      } else {
        return;
      }
      if (!nextDate || !keys.includes(nextDate)) return;
      event.preventDefault();
      rovingDate = nextDate;
      focusDay(nextDate);
    };

    root.addEventListener("click", onClick);
    root.addEventListener("keydown", onKeyDown as EventListener);

    const captureFocus = (): FocusTarget | null => {
      const scope = root.getRootNode() as Document | ShadowRoot;
      const active = (scope && "activeElement" in scope ? scope.activeElement : null) as HTMLElement | null;
      if (!active || !root.contains(active)) return null;
      const key = active.getAttribute("data-focus-key");
      return key ? { key } : null;
    };

    const restoreFocus = (target: FocusTarget | null): void => {
      if (!target) return;
      const nodes = Array.from(root.querySelectorAll<HTMLElement>("[data-focus-key]"));
      const exact = nodes.find((node) => node.getAttribute("data-focus-key") === target.key);
      if (exact) {
        exact.focus({ preventScroll: true });
        return;
      }
      // A focused day or event can disappear after a controlled update; keep
      // keyboard focus in the calendar on the active view control.
      const fallbackKey = `view:${current.options.view}`;
      const fallback = nodes.find((node) => node.getAttribute("data-focus-key") === fallbackKey);
      if (fallback) fallback.focus({ preventScroll: true });
    };

    const makeEventButton = (
      event: NormalizedEvent,
      occurrenceKey: string,
      variant: "month" | "agenda",
      formatting: CalendarFormatting,
      segmentStartMs?: number,
    ): HTMLButtonElement => {
      const button = doc.createElement("button");
      button.type = "button";
      button.className = `mtrl-event-calendar__event mtrl-event-calendar__event--${variant} mtrl-event-calendar__event--${event.kind}`;
      button.setAttribute("data-action", "event");
      button.setAttribute("data-event-id", event.id);
      button.setAttribute("data-event-kind", event.kind);
      button.setAttribute("data-start", eventStartAttribute(event));
      button.setAttribute("data-end", eventEndAttribute(event));
      button.setAttribute("data-focus-key", occurrenceKey);
      button.setAttribute("aria-label", eventAriaLabel(event, formatting));

      if (variant === "month") {
        if (event.kind === "timed") {
          const time = doc.createElement("span");
          time.className = "mtrl-event-calendar__event-time";
          time.textContent = formatting.formatTime(segmentStartMs ?? event.startMs);
          button.append(time);
        }
        const title = doc.createElement("span");
        title.className = "mtrl-event-calendar__event-title";
        title.textContent = event.title;
        button.append(title);
        return button;
      }

      const timeLine = doc.createElement("span");
      timeLine.className = "mtrl-event-calendar__event-time";
      if (event.kind === "all-day") {
        const time = doc.createElement("time");
        time.dateTime = event.startKey;
        time.textContent = "All day";
        timeLine.append(time);
        const lastDay = addDaysKey(event.endKey, -1);
        if (lastDay !== event.startKey) {
          const suffix = doc.createElement("span");
          suffix.textContent = ` · ${formatting.formatShortRangeDates(event.startKey, lastDay)}`;
          timeLine.append(suffix);
        }
      } else {
        const startTime = doc.createElement("time");
        startTime.dateTime = new Date(event.startMs).toISOString();
        const endTime = doc.createElement("time");
        endTime.dateTime = new Date(event.endMs).toISOString();
        const startDay = localDateKey(event.startMs, formatting.timeZone);
        const endDay = localDateKey(event.endMs, formatting.timeZone);
        if (startDay === endDay) {
          startTime.textContent = formatting.formatTime(event.startMs);
          endTime.textContent = formatting.formatTime(event.endMs);
        } else {
          startTime.textContent = `${formatting.formatDateShort(startDay)}, ${formatting.formatTime(event.startMs)}`;
          endTime.textContent = `${formatting.formatDateShort(endDay)}, ${formatting.formatTime(event.endMs)}`;
        }
        timeLine.append(startTime, doc.createTextNode(" – "), endTime);
      }
      const title = doc.createElement("span");
      title.className = "mtrl-event-calendar__event-title";
      title.textContent = event.title;
      button.append(timeLine, title);
      if (event.description !== undefined) {
        const description = doc.createElement("span");
        description.className = "mtrl-event-calendar__event-description";
        description.textContent = event.description;
        button.append(description);
      }
      return button;
    };

    const renderMonth = (plan: CalendarPlan, formatting: CalendarFormatting): HTMLElement => {
      const options = plan.options;
      const timeZone = options.timeZone;
      const todayKey = localDateKey(Date.now(), timeZone);
      const anchorMonth = monthKey(options.date);
      const keys = plan.gridKeys;
      if (!keys.includes(rovingDate)) {
        rovingDate = keys.includes(options.date) ? options.date : keys[0];
      }

      const month = doc.createElement("div");
      month.className = "mtrl-event-calendar__month";
      month.setAttribute("role", "grid");
      month.setAttribute("aria-labelledby", headingId);
      month.setAttribute("aria-readonly", "true");

      const weekdays = doc.createElement("div");
      weekdays.className = "mtrl-event-calendar__weekdays";
      weekdays.setAttribute("role", "row");
      for (let column = 0; column < 7; column += 1) {
        const cell = doc.createElement("div");
        cell.className = "mtrl-event-calendar__weekday";
        cell.setAttribute("role", "columnheader");
        cell.textContent = formatting.formatWeekdayShort(addDaysKey(keys[0], column));
        weekdays.append(cell);
      }
      month.append(weekdays);

      const rows = keys.length / 7;
      for (let rowIndex = 0; rowIndex < rows; rowIndex += 1) {
        const row = doc.createElement("div");
        row.className = "mtrl-event-calendar__week";
        row.setAttribute("role", "row");
        for (let column = 0; column < 7; column += 1) {
          const dayKey = keys[rowIndex * 7 + column];
          const dayStart = startOfDayInZone(dayKey, timeZone);
          const dayEnd = startOfDayInZone(addDaysKey(dayKey, 1), timeZone);
          const allDayItems = events
            .filter((event): event is NormalizedAllDayEvent => event.kind === "all-day" && allDayCoversDay(event, dayKey))
            .sort((left, right) =>
              left.startKey === right.startKey ? left.order - right.order : left.startKey < right.startKey ? -1 : 1);
          const timedItems = events
            .filter((event): event is NormalizedTimedEvent =>
              event.kind === "timed" && timedOverlapsDay(event, dayKey, timeZone))
            .map((event) => ({
              event,
              clippedStart: Math.max(event.startMs, dayStart),
              clippedEnd: Math.min(event.endMs, dayEnd),
            }))
            .sort((left, right) => {
              const delta = left.clippedStart - right.clippedStart;
              if (delta !== 0) return delta;
              const endDelta = left.clippedEnd - right.clippedEnd;
              if (endDelta !== 0) return endDelta;
              return left.event.order - right.event.order;
            });

          const cell = doc.createElement("div");
          cell.className = "mtrl-event-calendar__day";
          cell.setAttribute("role", "gridcell");
          cell.setAttribute("data-date", dayKey);
          if (monthKey(dayKey) !== anchorMonth) cell.classList.add("mtrl-event-calendar__day--outside");
          if (dayKey === todayKey) cell.classList.add("mtrl-event-calendar__day--today");

          const count = allDayItems.length + timedItems.length;
          const dayButton = doc.createElement("button");
          dayButton.type = "button";
          dayButton.className = "mtrl-event-calendar__day-button";
          dayButton.setAttribute("data-action", "day");
          dayButton.setAttribute("data-date", dayKey);
          dayButton.setAttribute("data-focus-key", `day:${dayKey}`);
          dayButton.tabIndex = dayKey === rovingDate ? 0 : -1;
          dayButton.setAttribute(
            "aria-label",
            `${formatting.formatDateLong(dayKey)}, ${count} ${count === 1 ? "event" : "events"}`,
          );
          if (dayKey === todayKey) dayButton.setAttribute("aria-current", "date");
          const dayNumber = doc.createElement("span");
          dayNumber.className = "mtrl-event-calendar__day-number";
          dayNumber.textContent = formatting.formatDayNumber(dayKey);
          dayButton.append(dayNumber);
          cell.append(dayButton);

          if (count > 0) {
            const list = doc.createElement("div");
            list.className = "mtrl-event-calendar__events";
            for (const event of allDayItems) {
              list.append(makeEventButton(event, `event:${event.id}:month:${dayKey}`, "month", formatting));
            }
            for (const item of timedItems) {
              list.append(makeEventButton(
                item.event,
                `event:${item.event.id}:month:${dayKey}`,
                "month",
                formatting,
                item.clippedStart,
              ));
            }
            cell.append(list);
          }
          row.append(cell);
        }
        month.append(row);
      }
      return month;
    };

    const renderAgenda = (plan: CalendarPlan, formatting: CalendarFormatting): HTMLElement => {
      const agenda = doc.createElement("div");
      agenda.className = "mtrl-event-calendar__agenda";
      const visible = eventsInRange(events, plan);
      if (visible.length === 0) {
        const empty = doc.createElement("p");
        empty.className = "mtrl-event-calendar__empty";
        empty.textContent = "No events in this range.";
        agenda.append(empty);
        return agenda;
      }
      const entries = visible
        .map((event) => {
          if (event.kind === "timed") {
            const effectiveStart = event.startMs < plan.startMs ? plan.startMs : event.startMs;
            return {
              event,
              groupKey: localDateKey(effectiveStart, plan.options.timeZone),
              kindOrder: 1,
              sortStart: effectiveStart,
              order: event.order,
            };
          }
          const startKey = event.startKey < plan.startKey ? plan.startKey : event.startKey;
          return {
            event,
            groupKey: startKey,
            kindOrder: 0,
            sortStart: startOfDayInZone(startKey, plan.options.timeZone),
            order: event.order,
          };
        })
        .sort((left, right) => {
          if (left.groupKey !== right.groupKey) return left.groupKey < right.groupKey ? -1 : 1;
          if (left.kindOrder !== right.kindOrder) return left.kindOrder - right.kindOrder;
          if (left.sortStart !== right.sortStart) return left.sortStart - right.sortStart;
          return left.order - right.order;
        });

      const groups: Array<{ key: string; items: typeof entries }> = [];
      for (const entry of entries) {
        const last = groups[groups.length - 1];
        if (last && last.key === entry.groupKey) last.items.push(entry);
        else groups.push({ key: entry.groupKey, items: [entry] });
      }

      const list = doc.createElement("ol");
      list.className = "mtrl-event-calendar__agenda-list";
      for (const group of groups) {
        const item = doc.createElement("li");
        item.className = "mtrl-event-calendar__agenda-group";
        item.setAttribute("data-date", group.key);
        const dateHeading = doc.createElement("h3");
        dateHeading.className = "mtrl-event-calendar__agenda-date";
        const time = doc.createElement("time");
        time.dateTime = group.key;
        time.textContent = formatting.formatDateLong(group.key);
        dateHeading.append(time);
        const dayEvents = doc.createElement("ul");
        dayEvents.className = "mtrl-event-calendar__agenda-events";
        for (const entry of group.items) {
          const dayEvent = doc.createElement("li");
          dayEvent.className = "mtrl-event-calendar__agenda-item";
          dayEvent.append(makeEventButton(entry.event, `event:${entry.event.id}:agenda`, "agenda", formatting));
          dayEvents.append(dayEvent);
        }
        item.append(dateHeading, dayEvents);
        list.append(item);
      }
      agenda.append(list);
      return agenda;
    };

    const render = (focus?: FocusTarget | null): void => {
      if (destroyed) return;
      const options = current.options;
      const plan = buildPlan(options);
      const formatting = createFormatting(options.locale, options.timeZone);
      lastPlan = plan;

      root.setAttribute("aria-label", options.ariaLabel);
      root.setAttribute("data-view", options.view);
      heading.textContent = plan.heading;
      const stepLabel = options.view === "month" ? "month" : `${options.agendaDays} days`;
      previousButton.element.setAttribute("aria-label", `Previous ${stepLabel}`);
      nextButton.element.setAttribute("aria-label", `Next ${stepLabel}`);
      viewButtons.month.setSelected(options.view === "month");
      viewButtons.agenda.setSelected(options.view === "agenda");

      body.replaceChildren();
      if (options.view === "month") body.append(renderMonth(plan, formatting));
      else body.append(renderAgenda(plan, formatting));
      restoreFocus(focus ?? null);
    };

    // Initial paint.
    render(null);

    const update = (next: { data?: EventCalendarData; options?: EventCalendarOptions }): void => {
      if (destroyed) return;
      if (next.data === undefined && next.options === undefined) return;
      const focus = captureFocus();
      if (next.data !== undefined) events = normalizeData(next.data);
      if (next.options !== undefined) {
        current = { ...current, options: resolveOptions(next.options, current.options) };
      }
      render(focus);
    };

    const core: EventCalendarCore = {
      update,
      setData(data) {
        update({ data });
      },
      setOptions(options) {
        update({ options });
      },
      getData: () => snapshotData(events),
      getOptions: () => snapshotOptions(current.options),
      getRange() {
        const plan = buildPlan(current.options);
        return {
          view: current.options.view,
          date: current.options.date,
          start: new Date(plan.startMs),
          end: new Date(plan.endMs),
        };
      },
      on(event, handler) {
        if (event === EVENT_CALENDAR_EVENTS.RANGE_CHANGE) {
          rangeHandlers.add(handler as EventCalendarEvents["rangechange"]);
        } else if (event === EVENT_CALENDAR_EVENTS.EVENT_ACTIVATE) {
          activateHandlers.add(handler as EventCalendarEvents["eventactivate"]);
        }
      },
      off(event, handler) {
        if (event === EVENT_CALENDAR_EVENTS.RANGE_CHANGE) {
          rangeHandlers.delete(handler as EventCalendarEvents["rangechange"]);
        } else if (event === EVENT_CALENDAR_EVENTS.EVENT_ACTIVATE) {
          activateHandlers.delete(handler as EventCalendarEvents["eventactivate"]);
        }
      },
      destroy() {
        if (destroyed) return;
        destroyed = true;
        root.removeEventListener("click", onClick);
        root.removeEventListener("keydown", onKeyDown as EventListener);
        rangeHandlers.clear();
        activateHandlers.clear();
        for (const button of coreButtons) button.destroy();
        toolbar.remove();
        body.replaceChildren();
        root.replaceChildren();
      },
    };

    return { ...component, eventCalendar: core };
  };

const withAPI =
  (component: unknown) =>
  (_host: Record<string, unknown>): EventCalendarComponent => {
    const core = (component as { eventCalendar: EventCalendarCore }).eventCalendar;
    const element = (component as { element: HTMLElement }).element;
    const self = (): EventCalendarComponent => api;
    const api: EventCalendarComponent = {
      element,
      update: (next) => {
        core.update(next);
        return self();
      },
      setData: (data) => {
        core.setData(data);
        return self();
      },
      setOptions: (options) => {
        core.setOptions(options);
        return self();
      },
      getData: core.getData,
      getOptions: core.getOptions,
      getRange: core.getRange,
      on: (event, handler) => {
        core.on(event, handler);
        return self();
      },
      off: (event, handler) => {
        core.off(event, handler);
        return self();
      },
      destroy: () => {
        core.destroy();
      },
    };
    return api;
  };

export const createEventCalendar = (config: EventCalendarConfig = {}): EventCalendarComponent => {
  const settings = createSettings(config);
  const built = pipe(
    createBase,
    withElement(getElementConfig(settings)),
    withLifecycle(),
    withEventCalendarCore(settings, config),
  )(settings as never) as EventCalendarHost & { eventCalendar: EventCalendarCore };
  return withAPI(built)(built as unknown as Record<string, unknown>);
};

export default createEventCalendar;
