/**
 * Money is integer cents everywhere in this demo. Dollars exist only as text on the
 * page, made here and nowhere else.
 */
import type { Cents } from "./types.js";

/** Throw unless `value` is a safe integer: a float amount fails loudly, never rounds quietly. */
export function assertCents(value: number, what = "amount"): Cents {
  if (!Number.isSafeInteger(value)) throw new RangeError(`${what} is not integer cents: ${value}`);
  return value;
}

/** Sum a field over rows. Integer in, integer out. */
export function sumBy<T>(rows: readonly T[], f: (row: T) => Cents): Cents {
  let total = 0;
  for (const r of rows) total += f(r);
  return total;
}

/** Cents to "$1,284.55" (or "-$3.50"). Display only. */
export function formatCents(cents: Cents, locale = "en-CA"): string {
  const body = (Math.abs(cents) / 100).toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${cents < 0 ? "-" : ""}$${body}`;
}

/** Cents to whole dollars, "$12,840". For large figures where cents are noise. */
export function formatDollars(cents: Cents, locale = "en-CA"): string {
  const body = Math.round(Math.abs(cents) / 100).toLocaleString(locale);
  return `${cents < 0 ? "-" : ""}$${body}`;
}

/**
 * A share in basis points (1% = 100 bp), rounded to the nearest whole point, so a
 * percentage on the page is integer arithmetic on two integer sums. Zero with no base.
 */
export function basisPoints(part: Cents, whole: Cents): number {
  if (whole === 0) return 0;
  return Math.round((part * 10_000) / whole);
}

/** Basis points to "1.23%". */
export function formatBasisPoints(bp: number): string {
  return `${(bp / 100).toFixed(2)}%`;
}
