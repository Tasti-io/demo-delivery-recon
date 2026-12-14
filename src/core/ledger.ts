/**
 * The three sources, indexed once: every lookup the reconciliation and the order
 * traces need, and the deposit matching, computed a single time.
 */
import { matchDeposits, RULES } from "./match.js";
import { sumBy } from "./money.js";
import type { AppId, AppOrder, Cents, Payout, PayoutMatch, PosTicket, Rules, Sources } from "./types.js";

export interface Ledger {
  readonly sources: Sources;
  readonly rules: Rules;
  readonly label: (ch: AppId) => string;
  readonly siteName: (id: string) => string;
  readonly orderById: ReadonlyMap<string, AppOrder>;
  /** Tickets by the app order number written on them. */
  readonly ticketByOrder: ReadonlyMap<string, PosTicket>;
  readonly ticketById: ReadonlyMap<string, PosTicket>;
  readonly payoutById: ReadonlyMap<string, Payout>;
  /** The statement each order is listed on. */
  readonly payoutByOrder: ReadonlyMap<string, Payout>;
  /** What each statement's own orders net to. */
  readonly ownNetByPayout: ReadonlyMap<string, Cents>;
  readonly matchByPayout: ReadonlyMap<string, PayoutMatch>;
  readonly unclaimed: Sources["deposits"];
}

export function buildLedger(sources: Sources, rules: Rules = RULES): Ledger {
  const { orders, posTickets, payouts, deposits, meta } = sources;
  const orderById = new Map(orders.map((o) => [o.id, o]));
  const payoutByOrder = new Map<string, Payout>();
  for (const p of payouts) for (const id of p.orderIds) payoutByOrder.set(id, p);
  const { byPayout, unclaimed } = matchDeposits(payouts, deposits, meta.asOf, rules);

  return {
    sources,
    rules,
    label: (ch) => meta.agreements[ch].label,
    siteName: (id) => meta.sites.find((s) => s.id === id)?.name ?? id,
    orderById,
    ticketByOrder: new Map(posTickets.map((t) => [t.appOrderId, t])),
    ticketById: new Map(posTickets.map((t) => [t.ticket, t])),
    payoutById: new Map(payouts.map((p) => [p.id, p])),
    payoutByOrder,
    ownNetByPayout: new Map(payouts.map((p) => [p.id, sumBy(p.orderIds, (id) => orderById.get(id)?.netCents ?? 0)])),
    matchByPayout: byPayout,
    unclaimed,
  };
}

/** The match for a payout. Every payout has one; a missing entry is a programming error. */
export function matchOf(ledger: Ledger, payoutId: string): PayoutMatch {
  const m = ledger.matchByPayout.get(payoutId);
  if (!m) throw new Error(`no match computed for payout ${payoutId}`);
  return m;
}
