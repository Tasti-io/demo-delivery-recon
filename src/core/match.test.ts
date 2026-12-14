/**
 * The matching rules, as tables. A reconciliation is only worth anything if it can tell a
 * problem from a near miss, so each table holds both: if a near miss ever shows up as a
 * finding, the page is crying wolf and every other number on it stops being believed.
 */
import { describe, expect, it } from "vitest";
import { isFullRefund, matchDeposits, RULES, refundedCommission } from "./match.js";
import type { Deposit, Payout, PayoutStatus } from "./types.js";

const order = (x: Partial<Parameters<typeof refundedCommission>[0]> = {}) => ({
  subtotalCents: 4000,
  taxCents: 200,
  commissionCents: 1000,
  refundCents: 0,
  commissionReversedCents: 0,
  ...x,
});

describe("finding 1: commission kept on a full refund", () => {
  it.each([
    // near misses: not findings
    ["an order with no refund", {}, 0],
    ["a partial refund", { refundCents: 1000 }, 0],
    ["a refund of the subtotal but not the tax", { refundCents: 4000 }, 0],
    ["a full refund with the commission reversed", { refundCents: 4200, commissionReversedCents: 1000 }, 0],
    ["a full refund on an order that carried no commission", { refundCents: 4200, commissionCents: 0 }, 0],
    ["a full refund with more than the commission reversed", { refundCents: 4200, commissionReversedCents: 1200 }, 0],
    // real problems: findings, for exactly the commission kept
    ["a full refund with the commission kept", { refundCents: 4200 }, 1000],
    ["a full refund with half the commission reversed", { refundCents: 4200, commissionReversedCents: 500 }, 500],
    ["a refund larger than the order (goodwill credit)", { refundCents: 5000 }, 1000],
    ["a full refund with one cent reversed", { refundCents: 4200, commissionReversedCents: 1 }, 999],
  ] as const)("%s keeps %i cents", (_, x, kept) => {
    expect(refundedCommission(order(x))).toBe(kept);
  });

  it("a full refund means subtotal plus tax, to the cent", () => {
    expect(isFullRefund(order({ refundCents: 4199 }))).toBe(false);
    expect(isFullRefund(order({ refundCents: 4200 }))).toBe(true);
  });
});

const payout = (x: Partial<Payout> = {}): Payout => ({
  id: "P1",
  channel: "doordash",
  site: "harbour",
  periodFrom: "2026-09-01",
  periodTo: "2026-09-07",
  paidOn: "2026-09-10",
  orderIds: [],
  statedCents: 100000,
  ...x,
});
const deposit = (x: Partial<Deposit> = {}): Deposit => ({
  id: "D1",
  channel: "doordash",
  site: "harbour",
  date: "2026-09-11",
  descriptor: "DOORDASH CANADA HRB",
  amountCents: 100000,
  ...x,
});

describe("findings 2 and 3: statements against deposits", () => {
  type Row = [name: string, p: Partial<Payout>, ds: Partial<Deposit>[], asOf: string, status: PayoutStatus];
  const table: Row[] = [
    // near misses
    ["an exact deposit the next day", {}, [{}], "2026-10-01", "matched"],
    ["a deposit on the day it is issued", {}, [{ date: "2026-09-10" }], "2026-10-01", "matched"],
    ["a deposit one cent short is a match", {}, [{ amountCents: 99999 }], "2026-10-01", "matched"],
    ["a deposit one cent over is a match", {}, [{ amountCents: 100001 }], "2026-10-01", "matched"],
    ["a deposit at the far edge of the window", {}, [{ date: "2026-09-16" }], "2026-10-01", "matched"],
    ["two days old, nothing yet: in transit", { paidOn: "2026-09-29" }, [], "2026-10-01", "in-transit"],
    ["exactly at the lag, nothing yet: in transit", { paidOn: "2026-09-26" }, [], "2026-09-30", "in-transit"],
    [
      "another app's deposit is not this payout's",
      { paidOn: "2026-09-29" },
      [{ channel: "skip", date: "2026-09-30" }],
      "2026-10-01",
      "in-transit",
    ],
    [
      "another site's deposit is not this payout's",
      { paidOn: "2026-09-29" },
      [{ site: "lonsdale", date: "2026-09-30" }],
      "2026-10-01",
      "in-transit",
    ],
    // real problems
    ["a day past the lag with nothing: missing", { paidOn: "2026-09-25" }, [], "2026-09-30", "missing"],
    ["no deposit at all, weeks later: missing", {}, [], "2026-10-01", "missing"],
    ["a deposit before the payout was issued is not its match", {}, [{ date: "2026-09-09" }], "2026-10-01", "missing"],
    ["a deposit past the window is not its match", {}, [{ date: "2026-09-17" }], "2026-10-01", "missing"],
    ["two cents short is different", {}, [{ amountCents: 99998 }], "2026-10-01", "different"],
    ["$37.40 short is different", {}, [{ amountCents: 96260 }], "2026-10-01", "different"],
    ["over by a dollar is different too", {}, [{ amountCents: 100100 }], "2026-10-01", "different"],
  ];

  it.each(table)("%s", (_, p, ds, asOf, status) => {
    const m = matchDeposits(
      [payout(p)],
      ds.map((d, i) => deposit({ id: `D${i + 1}`, ...d })),
      asOf,
    );
    expect(m.byPayout.get("P1")?.status).toBe(status);
  });

  it("states the difference, signed, and how overdue a missing one is", () => {
    const short = matchDeposits([payout()], [deposit({ amountCents: 96260 })], "2026-10-01").byPayout.get("P1");
    expect(short).toMatchObject({ status: "different", differenceCents: -3740 });
    const missing = matchDeposits([payout({ paidOn: "2026-09-20" })], [], "2026-09-30").byPayout.get("P1");
    expect(missing).toEqual({ status: "missing", overdueDays: 6 });
  });

  it("a short deposit cannot take the exact one that belongs to its neighbour", () => {
    const ps = [payout({ id: "P1", statedCents: 50000 }), payout({ id: "P2", statedCents: 60000 })];
    const ds = [deposit({ id: "D1", amountCents: 60000 }), deposit({ id: "D2", amountCents: 49000 })];
    const m = matchDeposits(ps, ds, "2026-10-01").byPayout;
    expect(m.get("P2")).toMatchObject({ status: "matched", deposit: { id: "D1" } });
    expect(m.get("P1")).toMatchObject({ status: "different", differenceCents: -1000, deposit: { id: "D2" } });
  });

  it("the nearest leftover deposit is paired first", () => {
    const ds = [deposit({ id: "far", date: "2026-09-15", amountCents: 1 }), deposit({ id: "near", amountCents: 2 })];
    const m = matchDeposits([payout()], ds, "2026-10-01");
    expect(m.byPayout.get("P1")).toMatchObject({ status: "different", deposit: { id: "near" } });
    expect(m.unclaimed.map((d) => d.id)).toEqual(["far"]);
  });

  it("one deposit is never matched to two payouts", () => {
    const ps = [payout({ id: "P1" }), payout({ id: "P2" })];
    const m = matchDeposits(ps, [deposit()], "2026-10-01").byPayout;
    expect([m.get("P1")?.status, m.get("P2")?.status].sort()).toEqual(["matched", "missing"]);
  });

  it("a deposit nobody claims is reported, not dropped", () => {
    const m = matchDeposits([], [deposit()], "2026-10-01");
    expect(m.unclaimed).toHaveLength(1);
  });

  it("the tunables are the stated ones and can be argued with", () => {
    expect(RULES).toEqual({ depositLagDays: 4, depositWindowDays: 6, toleranceCents: 1 });
    const strict = { ...RULES, toleranceCents: 0 };
    expect(
      matchDeposits([payout()], [deposit({ amountCents: 99999 })], "2026-10-01", strict).byPayout.get("P1")?.status,
    ).toBe("different");
  });
});
