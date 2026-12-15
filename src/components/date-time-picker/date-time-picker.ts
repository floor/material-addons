import { createDatePicker } from "material/components/datepicker";
import type { DatePickerComponent } from "material/components/datepicker";
import { createTimePicker } from "material/components/timepicker";
import type { TimePickerComponent } from "material/components/timepicker";
import { fromCalendarDate, isCivilDate, isCivilTime, splitValue, toCalendarDate } from "./civil-value";

// The peer's calendar grid constructs dates with the numeric Date constructor.
// Typed entry also supports years 0001–0099, which that constructor maps to the 1900s.
const firstCalendarDate = "0100-01-01";
const lastCalendarDate = "9999-12-31";

export type DateTimePickerValue = string | null;

export interface DateTimePickerConfig {
  label: string;
  name?: string;
  value?: DateTimePickerValue;
  required?: boolean;
  disabled?: boolean;
  format?: "12h" | "24h";
  onChange?: (value: DateTimePickerValue) => void;
}

export interface DateTimePickerComponent {
  element: HTMLFieldSetElement;
  getValue(): DateTimePickerValue;
  setValue(value: DateTimePickerValue): void;
  setDisabled(disabled: boolean): void;
  destroy(): void;
}

export function createDateTimePicker({
  label,
  name,
  value = null,
  required = false,
  disabled = false,
  format = "24h",
  onChange,
}: DateTimePickerConfig): DateTimePickerComponent {
  if (!label.trim()) throw new TypeError("Date-time picker requires a label");
  const [initialDate, initialTime] = splitValue(value);
  const doc = document;
  const element = doc.createElement("fieldset");
  element.className = "mtrl-date-time-picker";
  element.disabled = disabled;

  const legend = doc.createElement("legend");
  legend.textContent = label;
  const dateLabel = doc.createElement("label");
  dateLabel.textContent = "Date (YYYY-MM-DD)";
  const dateInput = doc.createElement("input");
  dateInput.type = "text";
  dateInput.dir = "ltr";
  dateInput.placeholder = "YYYY-MM-DD";
  dateInput.autocomplete = "off";
  dateInput.spellcheck = false;
  dateInput.required = required;
  dateInput.defaultValue = initialDate;
  dateLabel.append(dateInput);

  const calendarButton = doc.createElement("button");
  calendarButton.type = "button";
  calendarButton.textContent = "Choose date";
  calendarButton.setAttribute("aria-haspopup", "dialog");
  calendarButton.setAttribute("aria-expanded", "false");

  const dateRow = doc.createElement("div");
  dateRow.className = "mtrl-date-time-picker__row";
  dateRow.append(dateLabel, calendarButton);

  const timeButton = doc.createElement("button");
  timeButton.type = "button";
  timeButton.setAttribute("aria-haspopup", "dialog");
  timeButton.setAttribute("aria-expanded", "false");
  const clearTime = doc.createElement("button");
  clearTime.type = "button";
  clearTime.textContent = "Clear time";

  const timeRow = doc.createElement("div");
  timeRow.className = "mtrl-date-time-picker__row";
  timeRow.append(timeButton, clearTime);

  const submission = doc.createElement("input");
  submission.type = "hidden";
  if (name) submission.name = name;
  element.append(legend, dateRow, timeRow, submission);

  let calendar: DatePickerComponent<Date | null> | undefined;
  let clock: TimePickerComponent | undefined;
  let clockPortal: HTMLDivElement | undefined;
  let time = initialTime;
  let current: DateTimePickerValue = null;
  let effectivelyDisabled = dateInput.matches(":disabled");
  let destroyed = false;

  function sync(userEdit = false) {
    const date = dateInput.value;
    const validDate = isCivilDate(date);
    const previous = current;
    current = validDate && time !== null ? `${date}T${time}` : null;
    submission.value = current ?? "";
    submission.disabled = effectivelyDisabled || current === null;
    let message = "";
    if (!current) {
      if (date && !validDate) message = "Enter a valid date in YYYY-MM-DD format.";
      else if (!date && (required || time !== null)) message = "Enter a date.";
      else if (date) message = "Choose a time.";
    }
    dateInput.setCustomValidity(message);
    const hour = time === null ? 0 : Number(time.slice(0, 2));
    const display = time !== null && format === "12h"
      ? `${hour % 12 || 12}${time.slice(2)} ${hour < 12 ? "AM" : "PM"}`
      : time;
    timeButton.textContent = display === null ? "Choose time" : `Time: ${display}`;
    clearTime.disabled = time === null;

    if (userEdit && previous !== current) onChange?.(current);
  }

  function closePickers() {
    calendar?.close();
    clock?.close();
  }

  function syncDisabled() {
    const next = dateInput.matches(":disabled");
    if (next === effectivelyDisabled) return;
    effectivelyDisabled = next;
    if (next) closePickers();
    sync();
  }

  function canEdit() {
    syncDisabled();
    return !destroyed && !effectivelyDisabled;
  }

  function seedCalendar() {
    const text = dateInput.value;
    const date = text >= firstCalendarDate && text <= lastCalendarDate ? toCalendarDate(text) : null;
    if (date) calendar?.setValue(date);
    else calendar?.clear();
  }

  function openCalendar() {
    if (!canEdit() || calendar?.isOpen()) return;
    if (!calendar) {
      calendar = createDatePicker({
        label: "Choose date",
        variant: "modal",
        selectionMode: "single",
        closeOnSelect: false,
        minDate: firstCalendarDate,
        maxDate: lastCalendarDate,
      });
      // Keep the native dialog in the core root and hide its duplicate field.
      for (const child of calendar.element.children) {
        if (child instanceof HTMLElement && child.localName !== "dialog") child.style.display = "none";
      }
      doc.body.append(calendar.element);
      calendar.on("change", ({ value: date }) => {
        if (!calendar?.isOpen() || !canEdit() || !date) return;
        const selected = fromCalendarDate(date);
        if (!isCivilDate(selected)) return;
        dateInput.value = selected;
        sync(true);
      });
      calendar.on("open", () => calendarButton.setAttribute("aria-expanded", "true"));
      calendar.on("close", () => calendarButton.setAttribute("aria-expanded", "false"));
    }
    seedCalendar();
    calendarButton.focus();
    calendar.open();
  }

  function openClock() {
    if (!canEdit() || clock?.isOpen()) return;
    if (!clock) {
      clockPortal = doc.createElement("div");
      doc.body.append(clockPortal);
      clock = createTimePicker({
        container: clockPortal,
        value: "00:00",
        format,
        title: "Choose time",
        type: "input",
        minuteStep: 1,
        showSeconds: false,
        open: false,
      });
      clock.on("confirm", ({ value: confirmed }) => {
        if (!clock?.isOpen() || !canEdit() || !isCivilTime(confirmed)) return;
        time = confirmed;
        sync(true);
      });
      clock.on("open", () => timeButton.setAttribute("aria-expanded", "true"));
      clock.on("close", () => timeButton.setAttribute("aria-expanded", "false"));
    }
    clock.setValue(time ?? "00:00");
    timeButton.focus();
    clock.open();
  }

  function restore(date: string, nextTime: string | null) {
    closePickers();
    dateInput.value = date;
    time = nextTime;
    seedCalendar();
    clock?.setValue(time ?? "00:00");
    sync();
  }

  const events = new AbortController();
  const options = { signal: events.signal };
  calendarButton.addEventListener("click", openCalendar, options);
  timeButton.addEventListener("click", openClock, options);
  dateInput.addEventListener("input", () => { if (canEdit()) sync(true); }, options);
  clearTime.addEventListener("click", () => {
    if (!canEdit()) return;
    time = null;
    sync(true);
    timeButton.focus();
  }, options);

  const pendingResets = new Set<number>();
  doc.addEventListener("reset", event => {
    if (event.target !== dateInput.form) return;
    // The native reset default and later listeners must run before we restore the pair.
    const timer = window.setTimeout(() => {
      pendingResets.delete(timer);
      if (!event.defaultPrevented && event.target === dateInput.form) restore(initialDate, initialTime);
    }, 0);
    pendingResets.add(timer);
  }, { ...options, capture: true });

  const observer = new MutationObserver(syncDisabled);
  observer.observe(doc, { attributes: true, attributeFilter: ["disabled"], childList: true, subtree: true });
  sync();

  return {
    element,
    getValue: () => current,
    setValue(next) {
      const [date, nextTime] = splitValue(next);
      restore(date, nextTime);
    },
    setDisabled(next) {
      element.disabled = next;
      syncDisabled();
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
