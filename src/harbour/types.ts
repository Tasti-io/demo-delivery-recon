// Vendored from github.com/Tasti-io/harbour-data by sync.mjs. Do not edit here:
// change it there, then run `node ../harbour-data/sync.mjs .` in this demo.
/**
 * The units Harbour & Co is measured in, as types the compiler can hold us to.
 *
 * Money is integer cents and clock times are minutes after midnight, Vancouver time.
 * Both are plain numbers at runtime. The brand exists only for the compiler, so a
 * price cannot be passed where a time is expected, and a dollar amount typed in by
 * hand (21 instead of 2100) has to go through `cents()` and be looked at.
 */

declare const brand: unique symbol;

/** A nominal type: a `number` at runtime, a distinct type to the compiler. */
export type Brand<T, B extends string> = T & { readonly [brand]: B };

/** Money in integer cents, CAD. Never a float, never dollars. */
export type Cents = Brand<number, "Cents">;

/** A clock time in minutes after midnight, local time in Vancouver (0 to 1439, or later for a close past midnight). */
export type Minutes = Brand<number, "Minutes">;

/** A share between 0 and 1, such as a commission rate or a markup. */
export type Rate = number;

/** Weekday as JavaScript numbers it: 0 = Sunday, 6 = Saturday. */
export type DayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/**
 * Mark a number as cents. Throws on anything that is not a safe integer, so a
 * float price fails loudly at load time instead of quietly rounding on a page.
 */
export function cents(value: number): Cents {
  if (!Number.isSafeInteger(value)) throw new RangeError(`not integer cents: ${value}`);
  return value as Cents;
}

/** Hours and minutes to minutes after midnight. `hm(17, 30)` is 1050. */
export const hm = (h: number, m = 0): Minutes => (h * 60 + m) as Minutes;
