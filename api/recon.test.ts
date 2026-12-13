/**
 * The two endpoints, called the way Vercel calls them: a Web Request in, a Web Response
 * out. The clock is pinned through the injected `now`.
 */
import { describe, expect, it } from "vitest";
import type { Reconciliation, Trace } from "../src/core/types.js";
import { createHandler as createRecon, GET as reconGET } from "./recon.js";
import { createHandler as createTrace, GET as traceGET } from "./trace.js";

const now = () => new Date("2026-10-06T19:30:00Z");
const recon = createRecon({ now });
const traceHandler = createTrace({ now });

async function call<T>(handle: (r: Request) => Promise<Response>, url: string, method = "GET") {
  const res = await handle(new Request(`http://localhost${url}`, { method }));
  return { status: res.status, headers: res.headers, body: (await res.json()) as T & { error?: string } };
}

describe("GET /api/recon", () => {
  it("answers 200 with the findings for today", async () => {
    const r = await call<Reconciliation>(recon, "/api/recon");
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toContain("application/json");
    expect(r.body.asOf).toBe("2026-10-06");
    expect(r.body.findings.refundedCommission.items).toHaveLength(7);
    expect(r.body.exceptions).toHaveLength(9);
  });

  it("caches today briefly and a pinned date for a day", async () => {
    const live = await call(recon, "/api/recon");
    expect(live.headers.get("cache-control")).toContain("s-maxage=300");
    const pinned = await call<Reconciliation>(recon, "/api/recon?asOf=2026-11-20");
    expect(pinned.body.asOf).toBe("2026-11-20");
    expect(pinned.headers.get("cache-control")).toContain("s-maxage=86400");
  });

  it.each([
    ["not a date", "/api/recon?asOf=yesterday", /YYYY-MM-DD/],
    ["an impossible date", "/api/recon?asOf=2026-02-30", /YYYY-MM-DD/],
    ["a date out of range", "/api/recon?asOf=1999-01-01", /between/],
  ])("refuses %s with a 400 and a sentence", async (_, url, message) => {
    const r = await call(recon, url);
    expect(r.status).toBe(400);
    expect(r.body.error).toMatch(message);
  });

  it("answers GET only", async () => {
    expect((await call(recon, "/api/recon", "POST")).status).toBe(405);
  });

  it("the exported GET runs on the real clock", async () => {
    const res = await reconGET(new Request("http://localhost/api/recon"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as Reconciliation;
    expect(body.asOf).toBe(new Date().toISOString().slice(0, 10));
  });
});

describe("GET /api/trace", () => {
  it("traces an order, a ticket and a statement", async () => {
    const all = (await call<Reconciliation>(recon, "/api/recon")).body;
    const order = all.examples[0]?.id ?? "";
    const statement = all.findings.missingPayouts.items[0]?.payoutId ?? "";

    const a = await call<Trace>(traceHandler, `/api/trace?id=${order}`);
    expect(a.status).toBe(200);
    expect(a.body).toMatchObject({ kind: "order", id: order, verdict: { tone: "ok" } });

    const b = await call<Trace>(traceHandler, "/api/trace?id=t49990");
    expect(b.body.steps.map((s) => s.state)).toEqual(["matched", "absent", "absent"]);

    const c = await call<Trace>(traceHandler, `/api/trace?id=${statement}`);
    expect(c.body).toMatchObject({ kind: "payout", verdict: { tone: "crit" } });
  });

  it("the trace inside the reconciliation is the trace the endpoint gives", async () => {
    const all = (await call<Reconciliation>(recon, "/api/recon")).body;
    for (const e of all.exceptions) {
      const t = await call<Trace>(traceHandler, `/api/trace?id=${e.ref}`);
      expect(t.body).toEqual(e.trace);
    }
  });

  it.each([
    ["no id", "/api/trace", 400, /required/],
    ["an empty id", "/api/trace?id=%20", 400, /required/],
    ["markup in the id", "/api/trace?id=%3Cscript%3E", 400, /letters, digits and dashes/],
    ["an id that is too long", `/api/trace?id=${"A".repeat(41)}`, 400, /too long/],
    ["an id nobody knows", "/api/trace?id=DO-1", 404, /No order, ticket or statement is numbered DO-1/],
    ["a bad date", "/api/trace?id=T49990&asOf=2026-13-01", 400, /YYYY-MM-DD/],
  ])("refuses %s with a sentence, not a stack", async (_, url, status, message) => {
    const r = await call(traceHandler, url);
    expect(r.status).toBe(status);
    expect(r.body.error).toMatch(message);
    expect(JSON.stringify(r.body)).not.toMatch(/at \w+ \(|ZodError|node_modules/);
  });

  it("the exported GET works", async () => {
    const res = await traceGET(new Request("http://localhost/api/trace?id=T49990"));
    expect(res.status).toBe(200);
  });
});
