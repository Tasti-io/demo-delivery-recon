/**
 * What the two functions share: the query schema, the clock, and JSON responses.
 *
 * The clock lives here and not in src/core, so every rule in the core can be tested with
 * a fixed date. The functions take `now` as a dependency for the same reason.
 */
import { z } from "zod";
import { isIsoDate } from "../src/core/dates.js";
import type { IsoDate } from "../src/core/types.js";

/** Dates the sample data may be built for. Outside this, a date is a typo or a probe. */
const EARLIEST = "2024-01-01";
const LATEST = "2099-12-31";

export const asOfSchema = z
  .string()
  .refine(isIsoDate, "asOf must be a calendar date, YYYY-MM-DD")
  .refine((d) => d >= EARLIEST && d <= LATEST, `asOf must fall between ${EARLIEST} and ${LATEST}`);

/** Today's date in UTC, from an injected clock. */
export const today = (now: () => Date): IsoDate => now().toISOString().slice(0, 10);

export function json(body: unknown, status = 200, cache = "no-store"): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": cache },
  });
}

/** The query string as a plain object, first value per key. */
export const queryOf = (request: Request): Record<string, string> =>
  Object.fromEntries(new URL(request.url).searchParams.entries());

/** A zod failure as one short sentence, with no internals. */
export const firstIssue = (error: z.ZodError): string => error.issues[0]?.message ?? "invalid query";

/**
 * Cache headers. A response for a pinned date never changes, so the edge may keep it
 * for a day; "today" changes at midnight UTC, so five minutes, then serve stale while a
 * fresh one is built.
 */
export const cacheFor = (pinned: boolean): string =>
  pinned ? "public, max-age=300, s-maxage=86400" : "public, max-age=0, s-maxage=300, stale-while-revalidate=3600";
