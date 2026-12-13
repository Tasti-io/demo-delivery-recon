/**
 * Calendar dates as ISO strings (YYYY-MM-DD), arithmetic in whole UTC days. No clock:
 * "today" is always passed in, so every rule can be tested with a fixed date.
 */
import type { IsoDate } from "./types.js";

const DAY_MS = 86_400_000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Whether a string is a real calendar date in YYYY-MM-DD form. */
export function isIsoDate(s: string): s is IsoDate {
  if (!ISO.test(s)) return false;
  const t = Date.parse(`${s}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s;
}

/** Midnight UTC of a date, in milliseconds. */
export const startOf = (d: IsoDate): number => Date.parse(`${d}T00:00:00Z`);

/** Milliseconds to the date they fall on, in UTC. */
export const isoOf = (ms: number): IsoDate => new Date(ms).toISOString().slice(0, 10);

/** Whole days from `a` to `b` (negative when `b` is earlier). */
export const daysBetween = (a: IsoDate, b: IsoDate): number => Math.round((startOf(b) - startOf(a)) / DAY_MS);

/** `d` moved by `n` days. */
export const addDays = (d: IsoDate, n: number): IsoDate => isoOf(startOf(d) + n * DAY_MS);

/** "Oct 6". */
export function shortDate(d: IsoDate): string {
  return `${MONTHS[Number(d.slice(5, 7)) - 1] ?? "?"} ${Number(d.slice(8, 10))}`;
}
