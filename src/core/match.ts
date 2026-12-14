/**
 * The matching rules. Ordinary arithmetic and exact matching; no model, no estimate.
 *
 * Three findings, because they are the three a person doing this by hand finds last,
 * if at all:
 *
 *   1. Commission still deducted on an order that was refunded in full.
 *   2. A payout statement with no deposit behind it, past the normal banking lag.
 *   3. A deposit that arrived, but for less than its statement says.
 */
import { daysBetween } from "./dates.js";
import type { AppOrder, Cents, Deposit, IsoDate, Payout, PayoutMatch, Rules } from "./types.js";

/** Tunables, in one place, so they are arguable instead of buried. */
export const RULES: Rules = {
  // A payout is expected in the bank within this many days of being issued. Past it, a
  // missing deposit is a finding; inside it, it is simply in transit.
  depositLagDays: 4,
  // How far after the payout date a deposit may land and still be its match.
  depositWindowDays: 6,
  // Rounding tolerance between a statement and a deposit, in cents.
  toleranceCents: 1,
};

type RefundFields = Pick<
  AppOrder,
  "subtotalCents" | "taxCents" | "commissionCents" | "refundCents" | "commissionReversedCents"
>;

/** Whether the guest got back everything they paid. */
export const isFullRefund = (o: RefundFields): boolean => o.refundCents >= o.subtotalCents + o.taxCents;

/** Finding 1: the order was refunded in full and the commission was not given back. */
export function refundedCommission(o: RefundFields): Cents {
  const kept = o.commissionCents - o.commissionReversedCents;
  return isFullRefund(o) && kept > 0 ? kept : 0;
}

export interface DepositMatching {
  readonly byPayout: ReadonlyMap<string, PayoutMatch>;
  /** Deposits no statement claimed. */
  readonly unclaimed: readonly Deposit[];
}

/**
 * Match payouts to deposits. Exact matches first, across everything, so a short deposit
 * can never steal the deposit that belongs to a neighbouring payout. Then whatever is
 * left, by app, site and date window, nearest date first.
 */
export function matchDeposits(
  payouts: readonly Payout[],
  deposits: readonly Deposit[],
  asOf: IsoDate,
  rules: Rules = RULES,
): DepositMatching {
  const free = new Set(deposits.map((d) => d.id));
  const result = new Map<string, PayoutMatch>();

  const candidates = (p: Payout) =>
    deposits.filter((d) => {
      const lag = daysBetween(p.paidOn, d.date);
      return (
        free.has(d.id) && d.channel === p.channel && d.site === p.site && lag >= 0 && lag <= rules.depositWindowDays
      );
    });

  for (const p of payouts) {
    const exact = candidates(p).find((d) => Math.abs(d.amountCents - p.statedCents) <= rules.toleranceCents);
    if (exact) {
      free.delete(exact.id);
      result.set(p.id, { status: "matched", deposit: exact });
    }
  }

  for (const p of payouts) {
    if (result.has(p.id)) continue;
    const near = candidates(p).sort((a, b) => daysBetween(p.paidOn, a.date) - daysBetween(p.paidOn, b.date))[0];
    const age = daysBetween(p.paidOn, asOf);
    if (near) {
      free.delete(near.id);
      result.set(p.id, { status: "different", deposit: near, differenceCents: near.amountCents - p.statedCents });
    } else if (age > rules.depositLagDays) {
      result.set(p.id, { status: "missing", overdueDays: age - rules.depositLagDays });
    } else {
      result.set(p.id, { status: "in-transit" });
    }
  }

  return { byPayout: result, unclaimed: deposits.filter((d) => free.has(d.id)) };
}
