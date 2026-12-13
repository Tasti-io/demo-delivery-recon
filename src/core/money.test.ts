import { describe, expect, it } from "vitest";
import { addDays, daysBetween, isIsoDate, shortDate } from "./dates.js";
import { assertCents, basisPoints, formatBasisPoints, formatCents, formatDollars, sumBy } from "./money.js";

describe("money", () => {
  it.each([
    [0, "$0.00"],
    [5, "$0.05"],
    [3740, "$37.40"],
    [128455, "$1,284.55"],
    [-350, "-$3.50"],
    [100000000, "$1,000,000.00"],
  ])("formatCents(%i) is %s", (cents, text) => {
    expect(formatCents(cents)).toBe(text);
  });

  it.each([
    [0, "$0"],
    [4949, "$49"],
    [4950, "$50"],
    [4000000, "$40,000"],
    [-125000, "-$1,250"],
  ])("formatDollars(%i) is %s", (cents, text) => {
    expect(formatDollars(cents)).toBe(text);
  });

  it("sums integer cents exactly, where float dollars would drift", () => {
    const rows = Array.from({ length: 1000 }, () => ({ c: 10 }));
    expect(sumBy(rows, (r) => r.c)).toBe(10000);
    expect(rows.reduce((a) => a + 0.1, 0)).not.toBe(100);
  });

  it("refuses a float or an unsafe number as cents", () => {
    expect(assertCents(1200)).toBe(1200);
    expect(() => assertCents(12.5)).toThrow(/not integer cents/);
    expect(() => assertCents(Number.NaN)).toThrow();
    expect(() => assertCents(2 ** 60)).toThrow();
  });

  it.each([
    [40000, 4000000, 100, "1.00%"],
    [1, 3, 3333, "33.33%"],
    [2, 3, 6667, "66.67%"],
    [0, 500, 0, "0.00%"],
    [500, 0, 0, "0.00%"],
    [123456, 5824315, 212, "2.12%"],
  ])("basisPoints(%i, %i) is %i, shown as %s", (part, whole, bp, text) => {
    expect(basisPoints(part, whole)).toBe(bp);
    expect(formatBasisPoints(basisPoints(part, whole))).toBe(text);
  });
});

describe("dates", () => {
  it.each([
    ["2026-10-06", true],
    ["2026-02-29", false],
    ["2028-02-29", true],
    ["2026-13-01", false],
    ["2026-1-6", false],
    ["06/10/2026", false],
    ["", false],
  ])("isIsoDate(%j) is %s", (s, ok) => {
    expect(isIsoDate(s)).toBe(ok);
  });

  it("counts whole days across a month and a year end", () => {
    expect(daysBetween("2026-09-28", "2026-10-02")).toBe(4);
    expect(daysBetween("2026-12-30", "2027-01-02")).toBe(3);
    expect(daysBetween("2026-10-02", "2026-09-28")).toBe(-4);
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("writes a date the way the page does", () => {
    expect(shortDate("2026-10-06")).toBe("Oct 6");
    expect(shortDate("2026-01-31")).toBe("Jan 31");
  });
});
