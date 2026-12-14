/**
 * Three sources that should agree, and the one function that checks whether they do.
 *
 * Every dollar `reconcile()` returns is a sum of rows the visitor can expand and read.
 * Anything that does not fit cleanly (an order on one side only, a statement that does
 * not add up to itself, a payout still inside the lag, a deposit with no statement) goes
 * to a visible "set aside" list, never into a finding total. A reconciliation that
 * quietly drops the rows it cannot place agrees with itself and nobody else.
 */
import { addDays, shortDate as on } from "./dates.js";
import { buildLedger, type Ledger, matchOf } from "./ledger.js";
import { RULES, refundedCommission } from "./match.js";
import { basisPoints, formatCents as fmt, sumBy } from "./money.js";
import { trace } from "./trace.js";
import type {
  AppId,
  AsideRow,
  ChannelSummary,
  Exception,
  Findings,
  MissingRow,
  Reconciliation,
  RefundRow,
  Rules,
  ShortRow,
  Sources,
  Trace,
  WeekSummary,
} from "./types.js";

function setAside(ledger: Ledger): AsideRow[] {
  const { orders, posTickets, payouts } = ledger.sources;
  const { label, siteName } = ledger;
  const aside: AsideRow[] = [];

  // Orders against tickets, by the app's order number.
  for (const o of orders) {
    if (!ledger.ticketByOrder.has(o.id)) {
      aside.push({
        kind: "app-only",
        channel: o.channel,
        ref: o.id,
        amountCents: o.subtotalCents,
        text: `${label(o.channel)} order ${o.id} on ${on(o.date)} (${siteName(o.site)}) is on the statement but was never rung up at the POS`,
      });
    }
  }
  for (const t of posTickets) {
    if (!ledger.orderById.has(t.appOrderId) || !ledger.payoutByOrder.has(t.appOrderId)) {
      aside.push({
        kind: "pos-only",
        channel: t.channel,
        ref: t.ticket,
        amountCents: t.subtotalCents,
        text: `POS ticket ${t.ticket} on ${on(t.date)} (${siteName(t.site)}) names ${label(t.channel)} order ${t.appOrderId}, which is on no statement`,
      });
    }
  }

  // Each statement against its own orders. The bank pays what the statement states, so
  // a statement that does not add up is not caught by the deposit match.
  for (const p of payouts) {
    const own = ledger.ownNetByPayout.get(p.id) ?? 0;
    if (Math.abs(own - p.statedCents) > ledger.rules.toleranceCents) {
      aside.push({
        kind: "statement-does-not-add-up",
        channel: p.channel,
        ref: p.id,
        amountCents: p.statedCents - own,
        text: `${label(p.channel)} statement ${p.id} states ${fmt(p.statedCents)}, but its own orders net to ${fmt(own)}`,
      });
    }
  }

  for (const p of payouts) {
    if (matchOf(ledger, p.id).status === "in-transit") {
      aside.push({
        kind: "in-transit",
        channel: p.channel,
        ref: p.id,
        amountCents: p.statedCents,
        text: `${label(p.channel)} payout ${p.id} (${siteName(p.site)}) was issued ${on(p.paidOn)} and is still inside the normal ${ledger.rules.depositLagDays} day lag`,
      });
    }
  }
  for (const d of ledger.unclaimed) {
    aside.push({
      kind: "deposit-without-statement",
      channel: d.channel,
      ref: d.id,
      amountCents: d.amountCents,
      text: `Deposit ${d.id} of ${fmt(d.amountCents)} on ${on(d.date)} (${d.descriptor}) matches no statement`,
    });
  }
  return aside;
}

function findingsOf(ledger: Ledger): Findings {
  const { orders, payouts } = ledger.sources;
  const { label, siteName } = ledger;

  // Finding 1.
  const refunds: RefundRow[] = orders
    .map((o) => ({ o, kept: refundedCommission(o) }))
    .filter((r) => r.kept > 0)
    .map(({ o, kept }) => ({
      channel: o.channel,
      channelLabel: label(o.channel),
      site: siteName(o.site),
      orderId: o.id,
      payoutId: ledger.payoutByOrder.get(o.id)?.id ?? null,
      date: o.date,
      refundedCents: o.refundCents,
      commissionKeptCents: kept,
      note: o.refundNote,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  // Findings 2 and 3.
  const missing: MissingRow[] = [];
  const short: ShortRow[] = [];
  for (const p of payouts) {
    const m = matchOf(ledger, p.id);
    const row = {
      channel: p.channel,
      channelLabel: label(p.channel),
      site: siteName(p.site),
      payoutId: p.id,
      periodFrom: p.periodFrom,
      periodTo: p.periodTo,
      paidOn: p.paidOn,
      statedCents: p.statedCents,
    };
    if (m.status === "missing") missing.push({ ...row, overdueDays: m.overdueDays });
    if (m.status === "different") {
      short.push({
        ...row,
        depositId: m.deposit.id,
        depositDate: m.deposit.date,
        depositedCents: m.deposit.amountCents,
        differenceCents: m.differenceCents,
      });
    }
  }

  return {
    refundedCommission: { items: refunds, totalCents: sumBy(refunds, (r) => r.commissionKeptCents) },
    missingPayouts: { items: missing, totalCents: sumBy(missing, (r) => r.statedCents) },
    shortDeposits: { items: short, totalCents: sumBy(short, (r) => -r.differenceCents) },
  };
}

function traced(ledger: Ledger, id: string): Trace {
  const t = trace(ledger, id);
  if (!t) throw new Error(`cannot trace ${id}`);
  return t;
}

/** The three findings as one list, each explained in a sentence a bookkeeper would write. */
function exceptionsOf(ledger: Ledger, f: Findings): Exception[] {
  const lag = ledger.rules.depositLagDays;
  const refunds = f.refundedCommission.items.map(
    (r): Exception => ({
      id: `refund-commission:${r.orderId}`,
      kind: "refund-commission",
      tone: "warn",
      channel: r.channel,
      channelLabel: r.channelLabel,
      site: r.site,
      ref: r.orderId,
      date: r.date,
      amountCents: r.commissionKeptCents,
      title: "Commission kept on a full refund",
      explanation: `Order ${r.orderId} on ${on(r.date)} was refunded to the guest in full (${fmt(r.refundedCents)}${r.note ? `, "${r.note}"` : ""}). The ${fmt(r.commissionKeptCents)} commission on it stayed deducted${r.payoutId ? ` on statement ${r.payoutId}` : ""}, so the restaurant paid for a sale it did not keep.`,
      trace: traced(ledger, r.orderId),
    }),
  );
  const missing = f.missingPayouts.items.map(
    (r): Exception => ({
      id: `missing-payout:${r.payoutId}`,
      kind: "missing-payout",
      tone: "crit",
      channel: r.channel,
      channelLabel: r.channelLabel,
      site: r.site,
      ref: r.payoutId,
      date: r.paidOn,
      amountCents: r.statedCents,
      title: "Payout never arrived",
      explanation: `Statement ${r.payoutId} for ${on(r.periodFrom)} to ${on(r.periodTo)} says ${fmt(r.statedCents)} was sent on ${on(r.paidOn)}. No deposit has landed, ${r.overdueDays} day${r.overdueDays === 1 ? "" : "s"} past the normal ${lag} day lag.`,
      trace: traced(ledger, r.payoutId),
    }),
  );
  const short = f.shortDeposits.items.map(
    (r): Exception => ({
      id: `short-deposit:${r.payoutId}`,
      kind: "short-deposit",
      tone: "warn",
      channel: r.channel,
      channelLabel: r.channelLabel,
      site: r.site,
      ref: r.payoutId,
      date: r.depositDate,
      amountCents: -r.differenceCents,
      title: "Deposit came in short",
      explanation: `Statement ${r.payoutId} says ${fmt(r.statedCents)}. Deposit ${r.depositId} on ${on(r.depositDate)} brought ${fmt(r.depositedCents)}, ${fmt(-r.differenceCents)} short.`,
      trace: traced(ledger, r.payoutId),
    }),
  );
  return [...missing, ...short, ...refunds].sort((a, b) => b.amountCents - a.amountCents || a.id.localeCompare(b.id));
}

function channelsOf(ledger: Ledger, f: Findings, exceptions: readonly Exception[]): ChannelSummary[] {
  const { orders, payouts, meta } = ledger.sources;
  return (Object.keys(meta.agreements) as AppId[]).map((ch) => {
    const os = orders.filter((o) => o.channel === ch);
    const ps = payouts.filter((p) => p.channel === ch);
    const landed = ps.flatMap((p) => {
      const m = matchOf(ledger, p.id);
      return m.status === "matched" || m.status === "different" ? [m.deposit] : [];
    });
    const ex = exceptions.filter((e) => e.channel === ch);
    return {
      channel: ch,
      label: ledger.label(ch),
      commissionRate: meta.agreements[ch].commission,
      orders: os.length,
      subtotalCents: sumBy(os, (o) => o.subtotalCents),
      commissionCents: sumBy(os, (o) => o.commissionCents - o.commissionReversedCents),
      refundsCents: sumBy(os, (o) => o.refundCents),
      statedCents: sumBy(ps, (p) => p.statedCents),
      depositedCents: sumBy(landed, (d) => d.amountCents),
      inTransitCents: sumBy(
        ps.filter((p) => matchOf(ledger, p.id).status === "in-transit"),
        (p) => p.statedCents,
      ),
      missingCents: sumBy(
        f.missingPayouts.items.filter((r) => r.channel === ch),
        (r) => r.statedCents,
      ),
      shortCents: sumBy(
        f.shortDeposits.items.filter((r) => r.channel === ch),
        (r) => -r.differenceCents,
      ),
      refundCommissionCents: sumBy(
        f.refundedCommission.items.filter((r) => r.channel === ch),
        (r) => r.commissionKeptCents,
      ),
      exceptions: ex.length,
      exceptionsCents: sumBy(ex, (e) => e.amountCents),
      payouts: ps.length,
    };
  });
}

function weeksOf(ledger: Ledger): WeekSummary[] {
  const { orders, payouts, meta } = ledger.sources;
  const count = Math.max(0, ...orders.map((o) => o.week + 1));
  return Array.from({ length: count }, (_, w) => {
    const from = addDays(meta.periodFrom, w * 7);
    const ps = payouts.filter((p) => p.periodFrom === from);
    const by = (status: string) => ps.filter((p) => matchOf(ledger, p.id).status === status);
    const landed = ps.flatMap((p) => {
      const m = matchOf(ledger, p.id);
      return m.status === "matched" || m.status === "different" ? [m] : [];
    });
    const missingCents = sumBy(by("missing"), (p) => p.statedCents);
    const shortCents = sumBy(landed, (m) => (m.status === "different" ? -m.differenceCents : 0));
    return {
      week: w,
      from,
      to: addDays(from, 6),
      subtotalCents: sumBy(
        orders.filter((o) => o.week === w),
        (o) => o.subtotalCents,
      ),
      statedCents: sumBy(ps, (p) => p.statedCents),
      depositedCents: sumBy(landed, (m) => m.deposit.amountCents),
      inTransitCents: sumBy(by("in-transit"), (p) => p.statedCents),
      missingCents,
      shortCents,
      notLandedCents: missingCents + shortCents,
    };
  });
}

/** A few order ids worth tracing on a first visit, picked deterministically. */
function examplesOf(ledger: Ledger): Reconciliation["examples"] {
  const { orders } = ledger.sources;
  // Orders whose statement landed in full, so the example shows only its own story.
  const settled = (o: (typeof orders)[number]) => {
    const p = ledger.payoutByOrder.get(o.id);
    return p !== undefined && matchOf(ledger, p.id).status === "matched";
  };
  const clean = orders.find((o) => o.refundCents === 0 && ledger.ticketByOrder.has(o.id) && settled(o));
  const reversed = orders.find((o) => o.commissionReversedCents > 0 && settled(o));
  const partial = orders.find((o) => o.refundCents > 0 && o.refundCents < o.subtotalCents + o.taxCents && settled(o));
  const appOnly = orders.find((o) => !ledger.ticketByOrder.has(o.id) && settled(o));
  return [
    clean && { id: clean.id, label: "A clean order" },
    reversed && { id: reversed.id, label: "Refund, commission returned" },
    partial && { id: partial.id, label: "Partial refund" },
    appOnly && { id: appOnly.id, label: "Never rung up" },
  ].filter((x): x is { id: string; label: string } => Boolean(x));
}

/** Reconcile the three sources. Pure: the same rows always give the same answer. */
export function reconcile(sources: Sources, rules: Rules = RULES): Reconciliation {
  const ledger = buildLedger(sources, rules);
  const { orders, payouts, deposits, posTickets, meta } = sources;
  const findings = findingsOf(ledger);
  const aside = setAside(ledger);
  const exceptions = exceptionsOf(ledger, findings);
  const channels = channelsOf(ledger, findings, exceptions);

  const toLookAtCents =
    findings.refundedCommission.totalCents + findings.missingPayouts.totalCents + findings.shortDeposits.totalCents;
  const totals = {
    orders: orders.length,
    subtotalCents: sumBy(channels, (c) => c.subtotalCents),
    statedCents: sumBy(channels, (c) => c.statedCents),
    depositedCents: sumBy(channels, (c) => c.depositedCents),
    inTransitCents: sumBy(channels, (c) => c.inTransitCents),
    payouts: payouts.length,
    deposits: deposits.length,
    toLookAtCents,
  };

  const statuses = payouts.map((p) => matchOf(ledger, p.id).status);
  const n = (s: string) => statuses.filter((x) => x === s).length;
  const appOnly = aside.filter((a) => a.kind === "app-only").length;
  const posOnly = aside.filter((a) => a.kind === "pos-only").length;
  const notAddingUp = aside.filter((a) => a.kind === "statement-does-not-add-up").length;

  return {
    ...meta,
    rules,
    findings,
    channels,
    weeks: weeksOf(ledger),
    aside,
    totals,
    summary: {
      grossCents: totals.subtotalCents,
      expectedCents: totals.statedCents,
      landedCents: totals.depositedCents,
      inTransitCents: totals.inTransitCents,
      gapCents: toLookAtCents,
      gapBasisPoints: basisPoints(toLookAtCents, totals.subtotalCents),
    },
    matching: {
      ordersToTickets: {
        orders: orders.length,
        tickets: posTickets.length,
        matched: orders.length - appOnly,
        appOnly,
        posOnly,
      },
      statementsToOrders: { statements: payouts.length, addUp: payouts.length - notAddingUp, doNotAddUp: notAddingUp },
      statementsToDeposits: {
        statements: payouts.length,
        deposits: deposits.length,
        matched: n("matched"),
        short: n("different"),
        missing: n("missing"),
        inTransit: n("in-transit"),
        unclaimed: ledger.unclaimed.length,
      },
    },
    exceptions,
    examples: examplesOf(ledger),
  };
}
