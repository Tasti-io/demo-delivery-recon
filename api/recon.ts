/**
 * GET /api/recon[?asOf=YYYY-MM-DD]: the whole reconciliation as JSON.
 *
 * No model in this path and no third party: seeded sample rows in, arithmetic out. An
 * open demo link therefore costs nothing per visitor and cannot break because some
 * other service is down. On a real account the three sources are the POS API, the payout
 * reports each app lets a restaurant download, and the bank feed; `reconcile()` does not
 * care which, because it only ever sees rows.
 */
import { z } from "zod";
import { asOfSchema, cacheFor, firstIssue, json, queryOf, today } from "../server/http.js";
import { load } from "../src/core/fixtures.js";
import { reconcile } from "../src/core/reconcile.js";

export interface Deps {
  /** The clock. Injected so tests can pin the date. */
  now: () => Date;
}

const querySchema = z.object({ asOf: asOfSchema.optional() });

export function createHandler(deps: Deps) {
  return async function handle(request: Request): Promise<Response> {
    if (request.method !== "GET" && request.method !== "HEAD") return json({ error: "GET only" }, 405);
    const query = querySchema.safeParse(queryOf(request));
    if (!query.success) return json({ error: firstIssue(query.error) }, 400);
    const asOf = query.data.asOf ?? today(deps.now);
    return json(reconcile(load({ asOf })), 200, cacheFor(query.data.asOf !== undefined));
  };
}

const handle = createHandler({ now: () => new Date() });

export function GET(request: Request): Promise<Response> {
  return handle(request);
}
