import { describe, expect, it } from "vitest";
import { load } from "./fixtures.js";
import { buildLedger } from "./ledger.js";
import { reconcile } from "./reconcile.js";
import { netBreakdown, trace } from "./trace.js";
import type { StepState } from "./types.js";

const data = load({ asOf: "2026-10-06" });
const ledger = buildLedger(data);
const r = reconcile(data);
const states = (id: string) => trace(ledger, id)?.steps.map((s) => s.state);
const exampleId = (label: string) => {
  const x = r.examples.find((e) => e.label === label);
  if (!x) throw new Error(`no example ${label}`);
  return x.id;
};

describe("one row's journey across the three sources", () => {
  it("always runs till, statement, bank, in that order", () => {
    for (const e of r.exceptions) expect(e.trace.steps.map((s) => s.source)).toEqual(["pos", "statement", "bank"]);
  });

  it.each<[string, () => string, StepState[], string]>([
    ["a clean order", () => exampleId("A clean order"), ["matched", "matched", "matched"], "ok"],
    [
      "a refund with the commission returned",
      () => exampleId("Refund, commission returned"),
      ["matched", "matched", "matched"],
      "ok",
    ],
    ["a partial refund", () => exampleId("Partial refund"), ["matched", "matched", "matched"], "ok"],
    ["an order never rung up", () => exampleId("Never rung up"), ["absent", "matched", "matched"], "warn"],
    [
      "a refund with the commission kept",
      () => r.findings.refundedCommission.items[0]?.orderId ?? "",
      ["matched", "problem", "matched"],
      "warn",
    ],
    ["the ticket on the POS only", () => "T49990", ["matched", "absent", "absent"], "warn"],
    ["the same, by its app order number", () => "SK-999901", ["matched", "absent", "absent"], "warn"],
    [
      "the payout that never landed",
      () => r.findings.missingPayouts.items[0]?.payoutId ?? "",
      ["matched", "matched", "problem"],
      "crit",
    ],
    [
      "the deposit that came in short",
      () => r.findings.shortDeposits.items[0]?.payoutId ?? "",
      ["matched", "matched", "problem"],
      "warn",
    ],
    [
      "the statement that does not add up",
      () => r.aside.find((a) => a.kind === "statement-does-not-add-up")?.ref ?? "",
      ["matched", "problem", "matched"],
      "warn",
    ],
    [
      "a statement still in transit",
      () => r.aside.find((a) => a.kind === "in-transit")?.ref ?? "",
      ["matched", "matched", "pending"],
      "neutral",
    ],
  ])("%s", (_, id, expected, tone) => {
    const t = trace(ledger, id());
    expect(t?.steps.map((s) => s.state)).toEqual(expected);
    expect(t?.verdict.tone).toBe(tone);
  });

  it("a statement with an order never rung up says how many", () => {
    const appOnly = exampleId("Never rung up");
    const p = ledger.payoutByOrder.get(appOnly);
    const t = trace(ledger, p?.id ?? "");
    expect(t?.steps[0]).toMatchObject({ state: "problem" });
    expect(t?.steps[0].detail).toMatch(/^\d+ of \d+ orders/);
  });

  it("ignores case and surrounding space, and knows nothing it was not given", () => {
    const id = exampleId("A clean order");
    expect(states(`  ${id.toLowerCase()} `)).toEqual(states(id));
    expect(trace(ledger, "DO-000000")).toBeNull();
    expect(trace(ledger, "")).toBeNull();
  });

  it("the short deposit's bank step states the cents", () => {
    const t = trace(ledger, r.findings.shortDeposits.items[0]?.payoutId ?? "");
    expect(t?.steps[2].detail).toContain("$37.40 short");
    expect(t?.steps[2].title).toBe("Landed short");
  });

  it("writes an order's net as the arithmetic behind it", () => {
    const o = data.orders.find((x) => x.commissionReversedCents > 0);
    if (!o) throw new Error("no reversed refund");
    const text = netBreakdown(o);
    expect(text).toContain("commission returned");
    expect(text).toContain("refund");
    expect(text).toMatch(/= \$0\.00 owed$/);
  });
});
