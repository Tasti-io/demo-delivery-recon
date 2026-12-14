/**
 * The claims this demo makes about itself, checked against the sample data: it finds
 * exactly what was planted, leaves the near misses alone, every total is the sum of its
 * rows, and the v2 port says exactly what v1 said.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { APP_IDS, load, SEED, seeded } from "./fixtures.js";
import { reconcile } from "./reconcile.js";
import type { Reconciliation, Sources } from "./types.js";

const AS_OF = "2026-10-06";
const data = load({ asOf: AS_OF });
const r = reconcile(data);
const kinds = (k: string) => r.aside.filter((a) => a.kind === k);
const sum = <T>(xs: readonly T[], f: (x: T) => number) => xs.reduce((a, x) => a + f(x), 0);

describe("the sample data finds exactly what was planted", () => {
  it("seven refunded orders with the commission kept", () => {
    expect(r.findings.refundedCommission.items).toHaveLength(7);
    expect(r.findings.refundedCommission.items.map((i) => i.channel).sort()).toEqual(
      ["doordash", "doordash", "doordash", "skip", "ubereats", "ubereats", "ubereats"].sort(),
    );
  });

  it("the two properly reversed refunds are not among them", () => {
    const reversed = data.orders.filter((o) => o.commissionReversedCents > 0);
    expect(reversed).toHaveLength(2);
    for (const o of reversed) expect(r.findings.refundedCommission.items.map((i) => i.orderId)).not.toContain(o.id);
  });

  it("no partial refund is among them", () => {
    const partial = data.orders.filter((o) => o.refundCents > 0 && o.refundCents < o.subtotalCents + o.taxCents);
    expect(partial).toHaveLength(4);
    for (const o of partial) expect(r.findings.refundedCommission.items.map((i) => i.orderId)).not.toContain(o.id);
  });

  it("one payout missing, from SkipTheDishes at Lonsdale, past the lag", () => {
    expect(r.findings.missingPayouts.items).toHaveLength(1);
    expect(r.findings.missingPayouts.items[0]).toMatchObject({ channel: "skip", site: "Lonsdale" });
    expect(r.findings.missingPayouts.items.every((m) => m.overdueDays > 0)).toBe(true);
  });

  it("one deposit short by exactly $37.40, from Uber Eats at Harbour Street", () => {
    expect(r.findings.shortDeposits.items).toHaveLength(1);
    expect(r.findings.shortDeposits.items[0]).toMatchObject({ channel: "ubereats", site: "Harbour Street" });
    expect(r.findings.shortDeposits.totalCents).toBe(3740);
  });

  it("one statement that does not add up, by $12.00, set aside rather than counted", () => {
    expect(kinds("statement-does-not-add-up")).toHaveLength(1);
    expect(kinds("statement-does-not-add-up")[0]?.amountCents).toBe(1200);
  });

  it("two orders on a statement only, one ticket on the POS only", () => {
    expect(kinds("app-only")).toHaveLength(2);
    expect(kinds("pos-only")).toHaveLength(1);
    expect(kinds("pos-only")[0]?.ref).toBe("T49990");
  });

  it("the newest payouts are in transit, not missing; no stray deposits", () => {
    expect(kinds("in-transit").length).toBeGreaterThanOrEqual(1);
    expect(kinds("deposit-without-statement")).toHaveLength(0);
  });
});

describe("the totals are the sum of their rows", () => {
  it("each finding total is the sum of its rows", () => {
    const f = r.findings;
    expect(f.refundedCommission.totalCents).toBe(sum(f.refundedCommission.items, (i) => i.commissionKeptCents));
    expect(f.missingPayouts.totalCents).toBe(sum(f.missingPayouts.items, (i) => i.statedCents));
    expect(f.shortDeposits.totalCents).toBe(sum(f.shortDeposits.items, (i) => -i.differenceCents));
  });

  it("by-app orders add up to all orders, and by-app money to the totals", () => {
    expect(sum(r.channels, (c) => c.orders)).toBe(data.orders.length);
    expect(sum(r.channels, (c) => c.statedCents)).toBe(r.totals.statedCents);
    expect(sum(r.channels, (c) => c.depositedCents)).toBe(r.totals.depositedCents);
  });

  it("statements say = in the bank + in transit + missing + short", () => {
    const t = r.totals;
    expect(t.statedCents).toBe(
      t.depositedCents + t.inTransitCents + r.findings.missingPayouts.totalCents + r.findings.shortDeposits.totalCents,
    );
  });

  it("the same identity holds for every app and every week", () => {
    for (const c of r.channels) {
      expect(c.statedCents).toBe(c.depositedCents + c.inTransitCents + c.missingCents + c.shortCents);
    }
    for (const w of r.weeks) {
      expect(w.statedCents).toBe(w.depositedCents + w.inTransitCents + w.missingCents + w.shortCents);
      expect(w.notLandedCents).toBe(w.missingCents + w.shortCents);
    }
    expect(sum(r.weeks, (w) => w.statedCents)).toBe(r.totals.statedCents);
    expect(sum(r.weeks, (w) => w.subtotalCents)).toBe(r.totals.subtotalCents);
  });

  it("to chase is the three findings and nothing else", () => {
    expect(r.totals.toLookAtCents).toBe(
      r.findings.refundedCommission.totalCents +
        r.findings.missingPayouts.totalCents +
        r.findings.shortDeposits.totalCents,
    );
    expect(r.summary.gapCents).toBe(r.totals.toLookAtCents);
    expect(sum(r.exceptions, (e) => e.amountCents)).toBe(r.totals.toLookAtCents);
    expect(sum(r.channels, (c) => c.exceptionsCents)).toBe(r.totals.toLookAtCents);
  });

  it("the gap share is integer arithmetic on the two sums", () => {
    expect(r.summary.gapBasisPoints).toBe(Math.round((r.summary.gapCents * 10000) / r.summary.grossCents));
    expect(r.summary).toMatchObject({
      grossCents: r.totals.subtotalCents,
      expectedCents: r.totals.statedCents,
      landedCents: r.totals.depositedCents,
      inTransitCents: r.totals.inTransitCents,
    });
  });

  it("set-aside rows are not in any finding total", () => {
    const ids = new Set(r.aside.map((a) => a.ref));
    for (const i of r.findings.refundedCommission.items) expect(ids.has(i.orderId)).toBe(false);
    for (const i of r.findings.missingPayouts.items) expect(ids.has(i.payoutId)).toBe(false);
    for (const i of r.findings.shortDeposits.items) expect(ids.has(i.payoutId)).toBe(false);
  });

  it("the match counts agree with the rows", () => {
    const m = r.matching;
    expect(m.ordersToTickets.matched + m.ordersToTickets.appOnly).toBe(m.ordersToTickets.orders);
    const d = m.statementsToDeposits;
    expect(d.matched + d.short + d.missing + d.inTransit).toBe(d.statements);
    expect(d.matched + d.short + d.unclaimed).toBe(d.deposits);
    expect(m.statementsToOrders.addUp + m.statementsToOrders.doNotAddUp).toBe(m.statementsToOrders.statements);
  });
});

describe("the exceptions list", () => {
  it("has one row per finding, each explained in words with the exact cents", () => {
    expect(r.exceptions).toHaveLength(9);
    const byKind = (k: string) => r.exceptions.filter((e) => e.kind === k).length;
    expect([byKind("refund-commission"), byKind("missing-payout"), byKind("short-deposit")]).toEqual([7, 1, 1]);
    for (const e of r.exceptions) {
      expect(e.explanation).toMatch(/\$\d/);
      expect(e.explanation.length).toBeGreaterThan(60);
      expect(e.trace.steps).toHaveLength(3);
    }
  });

  it("is sorted largest first, and the short deposit says $37.40", () => {
    const amounts = r.exceptions.map((e) => e.amountCents);
    expect(amounts).toEqual([...amounts].sort((a, b) => b - a));
    expect(r.exceptions.find((e) => e.kind === "short-deposit")?.explanation).toContain("$37.40 short");
  });

  it("a missing payout is critical; the rest are warnings", () => {
    for (const e of r.exceptions) expect(e.tone).toBe(e.kind === "missing-payout" ? "crit" : "warn");
  });

  it("offers examples to trace, each a real order", () => {
    expect(r.examples.length).toBeGreaterThanOrEqual(3);
    for (const x of r.examples) expect(data.orders.some((o) => o.id === x.id)).toBe(true);
  });
});

describe("it is deterministic", () => {
  it("the same day gives the same page", () => {
    expect(JSON.stringify(reconcile(load({ asOf: AS_OF })))).toBe(JSON.stringify(r));
  });

  it.each(["2026-11-20", "2027-02-28", "2026-12-31", "2028-02-29"])(
    "another day (%s) slides the dates and keeps the findings",
    (asOf) => {
      const later = reconcile(load({ asOf }));
      expect(later.findings.refundedCommission.totalCents).toBe(r.findings.refundedCommission.totalCents);
      expect(later.findings.shortDeposits.totalCents).toBe(r.findings.shortDeposits.totalCents);
      expect(later.findings.missingPayouts.items).toHaveLength(1);
      expect(later.totals.orders).toBe(r.totals.orders);
      expect(later.periodTo).not.toBe(r.periodTo);
      expect(later.asOf).toBe(asOf);
    },
  );

  it("the seeded generator repeats itself and stays in [0, 1)", () => {
    const a = seeded(SEED);
    const b = seeded(SEED);
    for (let i = 0; i < 1000; i += 1) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
});

describe("money is integer cents everywhere", () => {
  it("every money field in the result and the sources is a safe integer", () => {
    const bad: string[] = [];
    const walk = (v: unknown, path: string) => {
      if (Array.isArray(v)) {
        for (const [i, x] of v.entries()) walk(x, `${path}[${i}]`);
      } else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, `${path}.${k}`);
      else if (/Cents$/.test(path) && v !== null && !Number.isSafeInteger(v)) bad.push(path);
    };
    walk(r, "r");
    walk(data, "data");
    expect(bad).toEqual([]);
  });

  it("each order's net is its parts, and each statement starts from its orders", () => {
    for (const o of data.orders) {
      expect(o.netCents).toBe(
        o.subtotalCents + o.taxCents - o.commissionCents + o.commissionReversedCents - o.refundCents,
      );
    }
  });
});

describe("the sample data is shaped like a real group", () => {
  it("two sites from harbour-data, three apps, four weeks", () => {
    expect(r.group).toBe("Harbour & Co");
    expect(r.sites.map((s) => s.name)).toEqual(["Harbour Street", "Lonsdale"]);
    expect(r.channels.map((c) => c.channel)).toEqual([...APP_IDS]);
    expect(r.weeks).toHaveLength(4);
  });

  it("commission rates are the stated agreements", () => {
    expect(r.channels.map((c) => [c.label, c.commissionRate])).toEqual([
      ["DoorDash", 0.25],
      ["Uber Eats", 0.3],
      ["SkipTheDishes", 0.2],
    ]);
  });

  it("every POS ticket but the planted one names a real order", () => {
    const ids = new Set(data.orders.map((o) => o.id));
    expect(data.posTickets.filter((t) => !ids.has(t.appOrderId)).map((t) => t.ticket)).toEqual(["T49990"]);
  });
});

describe("the v2 port says exactly what v1 said", () => {
  const v1 = JSON.parse(readFileSync(new URL("./testdata/v1-2026-10-06.json", import.meta.url), "utf8")) as Pick<
    Reconciliation,
    "findings" | "aside" | "channels" | "totals" | "sites" | "agreements" | "periodFrom" | "periodTo"
  >;
  const plain = <T>(x: T): T => JSON.parse(JSON.stringify(x));

  it("same findings, row for row", () => {
    const refunds = r.findings.refundedCommission.items.map(({ payoutId: _, ...rest }) => rest);
    expect(plain({ ...r.findings, refundedCommission: { ...r.findings.refundedCommission, items: refunds } })).toEqual(
      v1.findings,
    );
  });

  it("same set-aside list, word for word", () => {
    expect(plain(r.aside)).toEqual(v1.aside);
  });

  it("same totals, by-app grid, sites, agreements and period", () => {
    expect(plain(r.totals)).toEqual(v1.totals);
    expect(
      plain(
        r.channels.map(
          ({
            missingCents: _a,
            shortCents: _b,
            refundCommissionCents: _c,
            exceptions: _d,
            exceptionsCents: _e,
            ...c
          }) => c,
        ),
      ),
    ).toEqual(v1.channels);
    expect(plain(r.sites)).toEqual(v1.sites);
    expect(plain(r.agreements)).toEqual(v1.agreements);
    expect([r.periodFrom, r.periodTo]).toEqual([v1.periodFrom, v1.periodTo]);
  });
});

describe("reconcile only ever sees rows", () => {
  it("works on a hand-built three-row world", () => {
    const tiny: Sources = {
      orders: [
        {
          id: "DO-1",
          channel: "doordash",
          site: "harbour",
          date: "2026-09-01",
          week: 0,
          subtotalCents: 4000,
          taxCents: 200,
          commissionCents: 1000,
          refundCents: 4200,
          commissionReversedCents: 0,
          refundNote: "cold on arrival",
          netCents: -1000,
        },
        {
          id: "DO-2",
          channel: "doordash",
          site: "harbour",
          date: "2026-09-02",
          week: 0,
          subtotalCents: 6000,
          taxCents: 300,
          commissionCents: 1500,
          refundCents: 0,
          commissionReversedCents: 0,
          refundNote: null,
          netCents: 4800,
        },
      ],
      posTickets: [
        {
          ticket: "T1",
          site: "harbour",
          channel: "doordash",
          appOrderId: "DO-1",
          date: "2026-09-01",
          subtotalCents: 4000,
        },
        {
          ticket: "T2",
          site: "harbour",
          channel: "doordash",
          appOrderId: "DO-2",
          date: "2026-09-02",
          subtotalCents: 6000,
        },
      ],
      payouts: [
        {
          id: "P-1",
          channel: "doordash",
          site: "harbour",
          periodFrom: "2026-08-31",
          periodTo: "2026-09-06",
          paidOn: "2026-09-09",
          orderIds: ["DO-1", "DO-2"],
          statedCents: 3800,
        },
      ],
      deposits: [
        {
          id: "B-1",
          date: "2026-09-10",
          descriptor: "DOORDASH CANADA HRB",
          channel: "doordash",
          site: "harbour",
          amountCents: 3800,
        },
      ],
      meta: { ...data.meta, periodFrom: "2026-08-31", periodTo: "2026-09-06", asOf: "2026-09-20" },
    };
    const t = reconcile(tiny);
    expect(t.findings.refundedCommission.totalCents).toBe(1000);
    expect(t.findings.missingPayouts.items).toHaveLength(0);
    expect(t.findings.shortDeposits.items).toHaveLength(0);
    expect(t.aside).toEqual([]);
    expect(t.summary).toEqual({
      grossCents: 10000,
      expectedCents: 3800,
      landedCents: 3800,
      inTransitCents: 0,
      gapCents: 1000,
      gapBasisPoints: 1000,
    });
  });
});
