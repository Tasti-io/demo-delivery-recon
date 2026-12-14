/**
 * The page's schemas accept exactly what the server sends, so a change to the core that
 * the page has not caught up with fails here, not in front of a visitor.
 */
import { describe, expect, it } from "vitest";
import { load } from "../core/fixtures.js";
import { buildLedger } from "../core/ledger.js";
import { reconcile } from "../core/reconcile.js";
import { trace } from "../core/trace.js";
import { reconciliationSchema, traceSchema } from "./api";

const wire = <T>(x: T): unknown => JSON.parse(JSON.stringify(x));

describe("the page's schemas", () => {
  it.each(["2026-10-06", "2026-12-13", "2027-06-30"])("accept the reconciliation for %s", (asOf) => {
    const r = reconcile(load({ asOf }));
    expect(reconciliationSchema.parse(wire(r))).toEqual(wire(r));
  });

  it("accept every kind of trace", () => {
    const data = load({ asOf: "2026-10-06" });
    const ledger = buildLedger(data);
    const r = reconcile(data);
    for (const id of ["T49990", ...r.examples.map((e) => e.id), ...r.exceptions.map((e) => e.ref)]) {
      expect(traceSchema.safeParse(wire(trace(ledger, id))).success, id).toBe(true);
    }
  });

  it("reject a float where cents belong", () => {
    const r = wire(reconcile(load({ asOf: "2026-10-06" }))) as { summary: { gapCents: number } };
    r.summary.gapCents = 1305.9;
    expect(reconciliationSchema.safeParse(r).success).toBe(false);
  });
});
