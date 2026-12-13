/**
 * GET /api/trace?id=<order, ticket or statement>[&asOf=YYYY-MM-DD]: one row's journey
 * across the till, the app's statement and the bank.
 *
 * The id is checked before anything else runs: letters, digits and dashes, at most 40
 * characters. An id none of the three sources knows answers 404 with a sentence, not a
 * stack trace.
 */
import { z } from "zod";
import { asOfSchema, cacheFor, firstIssue, json, queryOf, today } from "../server/http.js";
import { load } from "../src/core/fixtures.js";
import { buildLedger } from "../src/core/ledger.js";
import { trace } from "../src/core/trace.js";

export interface Deps {
  now: () => Date;
}

const querySchema = z.object({
  id: z
    .string({ error: "id is required" })
    .trim()
    .min(1, "id is required")
    .max(40, "id is too long")
    .regex(/^[A-Za-z0-9-]+$/, "id may hold letters, digits and dashes only"),
  asOf: asOfSchema.optional(),
});

export function createHandler(deps: Deps) {
  return async function handle(request: Request): Promise<Response> {
    if (request.method !== "GET" && request.method !== "HEAD") return json({ error: "GET only" }, 405);
    const query = querySchema.safeParse(queryOf(request));
    if (!query.success) return json({ error: firstIssue(query.error) }, 400);
    const { id, asOf } = query.data;
    const found = trace(buildLedger(load({ asOf: asOf ?? today(deps.now) })), id);
    if (!found) return json({ error: `No order, ticket or statement is numbered ${id.toUpperCase()}.` }, 404);
    return json(found, 200, cacheFor(asOf !== undefined));
  };
}

const handle = createHandler({ now: () => new Date() });

export function GET(request: Request): Promise<Response> {
  return handle(request);
}
