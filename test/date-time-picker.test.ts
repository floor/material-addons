import { describe, expect, test } from "bun:test";
import { splitValue } from "../src/components/date-time-picker/civil-value";

describe("date-time picker civil value", () => {
  test("preserves local fields at the boundaries and across DST", () => {
    expect(splitValue(null)).toEqual(["", null]);
    for (const value of [
      "0001-01-01T00:00",
      "0096-02-29T21:59",
      "2000-02-29T23:59",
      "2011-12-30T12:30",
      "2026-03-08T02:30",
      "2026-11-01T01:30",
      "9999-12-31T23:59",
    ]) {
      expect(splitValue(value)).toEqual(value.split("T"));
    }
  });

  test("rejects malformed, impossible and zoned values", () => {
    for (const value of [
      "",
      "0000-01-01T01:00",
      "0100-02-29T01:00",
      "2026-04-31T01:00",
      "2026-00-01T01:00",
      "2026-02-00T01:00",
      "2026-01-01T24:00",
      "2026-01-01T14:60",
      "2026-01-01T1:00",
      "2026-01-1T01:00",
      "2026-01-01 01:00",
      "2026-01-01T01:00:00",
      "2026-01-01T01:00Z",
      "2026-01-01T01:00+02:00",
    ]) {
      expect(() => splitValue(value)).toThrow(RangeError);
    }
  });
});
