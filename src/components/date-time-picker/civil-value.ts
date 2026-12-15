const datePattern = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/;
const timePattern = /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;
const monthLengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function isCivilDate(value: string): boolean {
  if (value.length !== 10) return false;
  const match = datePattern.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const maxDay = month === 2 && leap ? 29 : monthLengths[month - 1];
  return year > 0 && day > 0 && maxDay !== undefined && day <= maxDay;
}

export function isCivilTime(value: string): boolean {
  return value.length === 5 && timePattern.test(value);
}

export function splitValue(value: string | null): [string, string | null] {
  if (value === null) return ["", null];

  const date = value.slice(0, 10);
  const time = value.slice(11);
  if (value.length !== 16 || value[10] !== "T" || !isCivilDate(date) || !isCivilTime(time)) {
    throw new RangeError("Date-time picker value must be YYYY-MM-DDTHH:mm or null");
  }
  return [date, time];
}

export function fromCalendarDate(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function toCalendarDate(value: string): Date | null {
  if (!isCivilDate(value)) return null;

  const [year, month, day] = value.split("-").map(Number);
  const local = new Date(0);
  local.setHours(12, 0, 0, 0);
  local.setFullYear(year, month - 1, day);
  // A zone can skip a whole date. Never seed the calendar with a different day.
  return fromCalendarDate(local) === value ? local : null;
}
