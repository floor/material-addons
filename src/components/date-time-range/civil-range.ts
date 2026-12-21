import { splitValue } from "../date-time-picker/civil-value";

export function splitRange(value: string | null) {
  if (value === null) return [splitValue(null), splitValue(null)] as const;
  const start = value.slice(0, 16);
  const end = value.slice(17);
  if (value.length !== 33 || value[16] !== "/" || start > end) {
    throw new RangeError("Date-time range requires two ordered local date-times separated by a slash");
  }
  return [splitValue(start), splitValue(end)] as const;
}
