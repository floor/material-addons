import { createDatePicker, type DatePickerComponent } from "material/components/datepicker";
import { createTimePicker, type TimePickerComponent } from "material/components/timepicker";
import { fromCalendarDate, isCivilDate, isCivilTime, toCalendarDate } from "../date-time-picker/civil-value";
import { splitRange } from "./civil-range";

export type DateTimeRangeValue = string | null;

export interface DateTimeRangeConfig {
  /** Visible legend and accessible name of the range. */
  label: string;
  /** Form field name. Omit or leave empty to exclude the range from FormData. */
  name?: string;
  /** Initial local range in YYYY-MM-DDTHH:mm/YYYY-MM-DDTHH:mm format. Defaults to null. */
  value?: DateTimeRangeValue;
  /** Requires a complete range. Defaults to false, which also allows a fully empty range. */
  required?: boolean;
  /** Initially disables the fields and dialogs. Defaults to false. */
  disabled?: boolean;
  /** Receives changes to the complete range from user edits, including a change to null. */
  onChange?: (value: DateTimeRangeValue) => void;
}

export interface DateTimeRangeComponent {
  element: HTMLFieldSetElement;
  getValue(): DateTimeRangeValue;
  setValue(value: DateTimeRangeValue): void;
  setDisabled(disabled: boolean): void;
  destroy(): void;
}

const firstCalendarDate = "0100-01-01";
const lastCalendarDate = "9999-12-31";

export function createDateTimeRange({
  label,
  name,
  value = null,
  required = false,
  disabled = false,
  onChange,
}: DateTimeRangeConfig): DateTimeRangeComponent {
  if (!label.trim()) throw new TypeError("Date-time range requires a non-empty label");
  const initial = splitRange(value);
  const doc = document;
  const element = doc.createElement("fieldset");
  element.className = "mtrl-date-time-picker mtrl-date-time-range";
  element.disabled = disabled;
  const legend = doc.createElement("legend");
  legend.textContent = label;
  const events = new AbortController();
  const options = { signal: events.signal };

  function button(text: string) {
    const control = doc.createElement("button");
    control.type = "button";
    control.textContent = text;
    return control;
  }

  function endpoint(title: "Start" | "End", [initialDate, initialTime]: readonly [string, string | null]) {
    const group = doc.createElement("div");
    group.className = "mtrl-date-time-range__endpoint";
    const field = doc.createElement("label");
    field.textContent = `${title} date (YYYY-MM-DD)`;
    const date = doc.createElement("input");
    date.type = "text";
    date.dir = "ltr";
    date.autocomplete = "off";
    date.spellcheck = false;
    date.placeholder = "YYYY-MM-DD";
    date.required = required;
    date.defaultValue = initialDate;
    field.append(date);
    const choose = button("");
    choose.setAttribute("aria-haspopup", "dialog");
    choose.setAttribute("aria-expanded", "false");
    const clear = button(`Clear ${title.toLowerCase()} time`);
    const row = doc.createElement("div");
    row.className = "mtrl-date-time-picker__row";
    row.append(choose, clear);
    group.append(field, row);
    return { title, group, date, choose, clear, time: initialTime };
  }

  const start = endpoint("Start", initial[0]);
  const end = endpoint("End", initial[1]);
  const endpoints = [start, end];
  const fields = doc.createElement("div");
  fields.className = "mtrl-date-time-range__fields";
  fields.append(start.group, end.group);
  const chooseDates = button("Choose date range");
  chooseDates.setAttribute("aria-haspopup", "dialog");
  chooseDates.setAttribute("aria-expanded", "false");
  const submission = doc.createElement("input");
  submission.type = "hidden";
  if (name) submission.name = name;
  element.append(legend, fields, chooseDates, submission);

  let calendar: DatePickerComponent<[Date, Date] | null> | undefined;
  let clock: TimePickerComponent | undefined;
  let clockPortal: HTMLDivElement | undefined;
  let activeTime: typeof start | undefined;
  let current: DateTimeRangeValue = null;
  let destroyed = false;

  function sync(userEdit = false) {
    const previous = current;
    const empty = endpoints.every(part => !part.date.value && part.time === null);
    const values = endpoints.map(part => {
      const { date, time, title } = part;
      const unit = title.toLowerCase();
      const valid = isCivilDate(date.value);
      let message = "";
      if (date.value && !valid) message = "Enter a valid date in YYYY-MM-DD format.";
      else if (!date.value && (!empty || required)) message = `Enter a ${unit} date.`;
      else if (date.value && time === null) message = `Choose a ${unit} time.`;
      date.setCustomValidity(message);
      part.choose.textContent = time === null ? `Choose ${unit} time` : `${title} time: ${time}`;
      part.clear.disabled = time === null;
      return valid && time !== null ? `${date.value}T${time}` : null;
    });
    const [first, last] = values;
    current = null;
    if (first && last) {
      if (first <= last) current = `${first}/${last}`;
      else end.date.setCustomValidity("End must be at or after start.");
    }
    submission.value = current ?? "";
    submission.disabled = current === null;
    if (userEdit && previous !== current) onChange?.(current);
  }

  function canEdit() {
    return !destroyed && !start.date.matches(":disabled");
  }

  function closePickers() {
    calendar?.close();
    clock?.close();
  }

  function openCalendar() {
    if (!canEdit() || calendar?.isOpen()) return;
    if (!calendar) {
      calendar = createDatePicker({
        label: "Choose date range",
        variant: "modal",
        selectionMode: "range",
        closeOnSelect: false,
        minDate: firstCalendarDate,
        maxDate: lastCalendarDate,
      });
      // Keep the dialog in its core root and hide the duplicate picker field.
      for (const child of calendar.element.children) {
        if (child instanceof HTMLElement && child.localName !== "dialog") child.style.display = "none";
      }
      doc.body.append(calendar.element);
      calendar.on("change", ({ value: range }) => {
        if (!calendar?.isOpen() || !canEdit() || !Array.isArray(range)) return;
        const first = fromCalendarDate(range[0]);
        const last = fromCalendarDate(range[1]);
        if (!isCivilDate(first) || !isCivilDate(last)) return;
        start.date.value = first;
        end.date.value = last;
        sync(true);
      });
      calendar.on("open", () => chooseDates.setAttribute("aria-expanded", "true"));
      calendar.on("close", () => chooseDates.setAttribute("aria-expanded", "false"));
    }
    const first = start.date.value;
    const last = end.date.value;
    const startDay = first >= firstCalendarDate ? toCalendarDate(first) : null;
    const endDay = last >= firstCalendarDate ? toCalendarDate(last) : null;
    if (startDay && endDay && first <= last) calendar.setValue([startDay, endDay]);
    else calendar.clear();
    chooseDates.focus();
    calendar.open();
  }

  function openClock(part: typeof start) {
    if (!canEdit() || clock?.isOpen()) return;
    if (!clock) {
      clockPortal = doc.createElement("div");
      doc.body.append(clockPortal);
      clock = createTimePicker({
        container: clockPortal,
        value: "00:00",
        format: "24h",
        type: "input",
        minuteStep: 1,
        showSeconds: false,
        open: false,
      });
      clock.on("confirm", ({ value: time }) => {
        if (!activeTime || !canEdit() || !isCivilTime(time)) return;
        activeTime.time = time;
        sync(true);
      });
      clock.on("close", () => {
        activeTime?.choose.setAttribute("aria-expanded", "false");
        activeTime = undefined;
      });
    }
    activeTime = part;
    clock.setTitle(`Choose ${part.title.toLowerCase()} time`);
    clock.setValue(part.time ?? "00:00");
    part.choose.focus();
    part.choose.setAttribute("aria-expanded", "true");
    clock.open();
  }

  for (const part of endpoints) {
    part.date.addEventListener("input", () => { if (canEdit()) sync(true); }, options);
    part.choose.addEventListener("click", () => openClock(part), options);
    part.clear.addEventListener("click", () => {
      if (!canEdit()) return;
      part.time = null;
      sync(true);
      part.choose.focus();
    }, options);
  }
  chooseDates.addEventListener("click", openCalendar, options);

  function restore(range: ReturnType<typeof splitRange>) {
    closePickers();
    [start.date.value, start.time] = range[0];
    [end.date.value, end.time] = range[1];
    sync();
  }

  const pendingResets = new Set<number>();
  doc.addEventListener("reset", event => {
    if (start.date.form !== event.target) return;
    // Allow the native reset action and any cancellation to finish first.
    const timer = window.setTimeout(() => {
      pendingResets.delete(timer);
      if (!event.defaultPrevented) restore(initial);
    }, 0);
    pendingResets.add(timer);
  }, { ...options, capture: true });

  const observer = new MutationObserver(() => {
    if (!canEdit()) closePickers();
  });
  observer.observe(doc, { attributes: true, attributeFilter: ["disabled"], childList: true, subtree: true });
  sync();

  return {
    element,
    getValue: () => current,
    setValue(next) {
      restore(splitRange(next));
    },
    setDisabled(next) {
      element.disabled = next;
      if (!canEdit()) closePickers();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      observer.disconnect();
      events.abort();
      pendingResets.forEach(timer => window.clearTimeout(timer));
      calendar?.destroy();
      clock?.destroy();
      clockPortal?.remove();
      element.remove();
    },
  };
}
