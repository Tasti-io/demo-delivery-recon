/**
 * One row's journey across the three sources: the till, the app's statement, the bank.
 *
 * Given an app order number, a POS ticket or a statement id, `trace()` returns three
 * steps in that order, each with a state (matched, pending, problem, absent), the date
 * and reference it was found under, and one sentence in words. The page draws them as a
 * small timeline. Nothing here is estimated: every step is a lookup in the ledger.
 */
import { shortDate } from "./dates.js";
import { type Ledger, matchOf } from "./ledger.js";
import { isFullRefund, refundedCommission } from "./match.js";
import { formatCents as fmt } from "./money.js";
import type { AppOrder, Payout, PayoutMatch, PosTicket, Tone, Trace, TraceStep } from "./types.js";

const step = (s: TraceStep): TraceStep => s;

function bankStep(ledger: Ledger, p: Payout, m: PayoutMatch, subject: "order" | "payout"): TraceStep {
  const lag = ledger.rules.depositLagDays;
  const rest = subject === "order" ? `, with the rest of statement ${p.id}` : "";
  switch (m.status) {
    case "matched":
      return step({
        source: "bank",
        state: "matched",
        date: m.deposit.date,
        ref: m.deposit.id,
        title: "Landed in the bank",
        detail: `Deposit ${m.deposit.id} (${m.deposit.descriptor}) of ${fmt(m.deposit.amountCents)} on ${shortDate(m.deposit.date)}${rest}.`,
        amountCents: m.deposit.amountCents,
      });
    case "different":
      return step({
        source: "bank",
        state: "problem",
        date: m.deposit.date,
        ref: m.deposit.id,
        title: m.differenceCents < 0 ? "Landed short" : "Landed over",
        detail: `Deposit ${m.deposit.id} on ${shortDate(m.deposit.date)} brought ${fmt(m.deposit.amountCents)} against the ${fmt(p.statedCents)} the statement says, ${fmt(Math.abs(m.differenceCents))} ${m.differenceCents < 0 ? "short" : "over"}.`,
        amountCents: m.deposit.amountCents,
      });
    case "missing":
      return step({
        source: "bank",
        state: "problem",
        date: null,
        ref: null,
        title: "Never landed",
        detail: `No deposit for statement ${p.id}, ${m.overdueDays} day${m.overdueDays === 1 ? "" : "s"} past the normal ${lag} day lag.`,
        amountCents: null,
      });
    case "in-transit":
      return step({
        source: "bank",
        state: "pending",
        date: null,
        ref: null,
        title: "In transit",
        detail: `Statement ${p.id} was issued ${shortDate(p.paidOn)} and is still inside the normal ${lag} day lag.`,
        amountCents: null,
      });
  }
}

function posStep(ledger: Ledger, o: Pick<AppOrder, "id" | "subtotalCents">, t: PosTicket | undefined): TraceStep {
  if (!t) {
    return step({
      source: "pos",
      state: "absent",
      date: null,
      ref: null,
      title: "Never rung up",
      detail: `No POS ticket carries order number ${o.id}. Set aside for a person to look at once.`,
      amountCents: null,
    });
  }
  const same = t.subtotalCents === o.subtotalCents;
  return step({
    source: "pos",
    state: same ? "matched" : "problem",
    date: t.date,
    ref: t.ticket,
    title: same ? "Rung up at the till" : "Rung up for a different amount",
    detail: same
      ? `Ticket ${t.ticket} at ${ledger.siteName(t.site)}, subtotal ${fmt(t.subtotalCents)}.`
      : `Ticket ${t.ticket} says ${fmt(t.subtotalCents)}, the statement says ${fmt(o.subtotalCents)}.`,
    amountCents: t.subtotalCents,
  });
}

/** "$41.20 + $2.06 tax - $10.30 commission - $43.26 refund = -$10.30 owed". */
export function netBreakdown(o: AppOrder): string {
  const parts = [`${fmt(o.subtotalCents)} + ${fmt(o.taxCents)} tax - ${fmt(o.commissionCents)} commission`];
  if (o.commissionReversedCents) parts.push(`+ ${fmt(o.commissionReversedCents)} commission returned`);
  if (o.refundCents) parts.push(`- ${fmt(o.refundCents)} refund`);
  return `${parts.join(" ")} = ${fmt(o.netCents)} owed`;
}

function verdict(sentences: readonly [Tone, string][], fallback: [Tone, string]): Trace["verdict"] {
  const rank: Record<Tone, number> = { crit: 3, warn: 2, neutral: 1, ok: 0 };
  if (sentences.length === 0) return { tone: fallback[0], text: fallback[1] };
  const tone = sentences.reduce<Tone>((a, [t]) => (rank[t] > rank[a] ? t : a), "ok");
  return { tone, text: sentences.map(([, s]) => s).join(" ") };
}

function traceOrder(ledger: Ledger, o: AppOrder): Trace {
  const ticket = ledger.ticketByOrder.get(o.id);
  const p = ledger.payoutByOrder.get(o.id);
  const kept = refundedCommission(o);
  const problems: [Tone, string][] = [];

  const pos = posStep(ledger, o, ticket);
  if (pos.state === "absent") problems.push(["warn", "On a statement, but never rung up at the till."]);

  let statement: TraceStep;
  let bank: TraceStep;
  if (!p) {
    statement = step({
      source: "statement",
      state: "absent",
      date: null,
      ref: null,
      title: "On no statement",
      detail: "No payout statement lists this order yet.",
      amountCents: null,
    });
    bank = step({
      source: "bank",
      state: "absent",
      date: null,
      ref: null,
      title: "Nothing to pay",
      detail: "Without a statement there is no payout to look for.",
      amountCents: null,
    });
  } else {
    const refundNote = o.refundNote ? ` (${o.refundNote})` : "";
    statement = step({
      source: "statement",
      state: kept > 0 ? "problem" : "matched",
      date: p.paidOn,
      ref: p.id,
      title:
        kept > 0
          ? "Refunded, commission kept"
          : o.refundCents > 0
            ? isFullRefund(o)
              ? "Refunded, commission returned"
              : "Partly refunded"
            : "On the statement",
      detail: `${netBreakdown(o)}${refundNote}.`,
      amountCents: o.netCents,
    });
    if (kept > 0) {
      problems.push(["warn", `Refunded to the guest in full, and the ${fmt(kept)} commission on it stayed deducted.`]);
    }
    const m = matchOf(ledger, p.id);
    bank = bankStep(ledger, p, m, "order");
    if (m.status === "missing") problems.push(["crit", "The statement this order is on never reached the bank."]);
    if (m.status === "different") problems.push(["warn", "The deposit for its statement came in short."]);
    if (m.status === "in-transit")
      problems.push(["neutral", "Matched so far; the payout is still inside the normal lag."]);
  }

  return {
    kind: "order",
    id: o.id,
    channelLabel: ledger.label(o.channel),
    site: ledger.siteName(o.site),
    steps: [pos, statement, bank],
    verdict: verdict(problems, ["ok", "Matched three ways: the till, the statement and the bank agree."]),
  };
}

function traceTicketOnly(ledger: Ledger, t: PosTicket): Trace {
  return {
    kind: "order",
    id: t.appOrderId,
    channelLabel: ledger.label(t.channel),
    site: ledger.siteName(t.site),
    steps: [
      posStep(ledger, { id: t.appOrderId, subtotalCents: t.subtotalCents }, t),
      step({
        source: "statement",
        state: "absent",
        date: null,
        ref: null,
        title: "On no statement",
        detail: `${ledger.label(t.channel)} lists no order ${t.appOrderId}. Cancelled before pickup, most likely, and never voided at the till.`,
        amountCents: null,
      }),
      step({
        source: "bank",
        state: "absent",
        date: null,
        ref: null,
        title: "Nothing to pay",
        detail: "Without a statement there is no payout to look for.",
        amountCents: null,
      }),
    ],
    verdict: { tone: "warn", text: "Rung up at the till, but on no statement." },
  };
}

function tracePayout(ledger: Ledger, p: Payout): Trace {
  const rung = p.orderIds.filter((id) => ledger.ticketByOrder.has(id)).length;
  const own = ledger.ownNetByPayout.get(p.id) ?? 0;
  const addsUp = Math.abs(own - p.statedCents) <= ledger.rules.toleranceCents;
  const m = matchOf(ledger, p.id);
  const problems: [Tone, string][] = [];
  if (rung < p.orderIds.length)
    problems.push(["warn", `${p.orderIds.length - rung} of its orders were never rung up.`]);
  if (!addsUp) problems.push(["warn", "The statement does not add up to its own orders."]);
  if (m.status === "missing") problems.push(["crit", "No deposit has landed for it."]);
  if (m.status === "different") problems.push(["warn", "Its deposit came in short."]);
  if (m.status === "in-transit") problems.push(["neutral", "Still inside the normal lag."]);

  return {
    kind: "payout",
    id: p.id,
    channelLabel: ledger.label(p.channel),
    site: ledger.siteName(p.site),
    steps: [
      step({
        source: "pos",
        state: rung === p.orderIds.length ? "matched" : "problem",
        date: p.periodTo,
        ref: null,
        title: rung === p.orderIds.length ? "Every order rung up" : "Some orders never rung up",
        detail: `${rung} of ${p.orderIds.length} orders from ${shortDate(p.periodFrom)} to ${shortDate(p.periodTo)} have a POS ticket.`,
        amountCents: null,
      }),
      step({
        source: "statement",
        state: addsUp ? "matched" : "problem",
        date: p.paidOn,
        ref: p.id,
        title: addsUp ? "Adds up to its own orders" : "Does not add up",
        detail: addsUp
          ? `Prints ${fmt(p.statedCents)}, and its ${p.orderIds.length} orders net to exactly that.`
          : `Prints ${fmt(p.statedCents)}, but its own orders net to ${fmt(own)}.`,
        amountCents: p.statedCents,
      }),
      bankStep(ledger, p, m, "payout"),
    ],
    verdict: verdict(problems, [
      "ok",
      "Matched three ways: every order rung up, the statement adds up, the bank agrees.",
    ]),
  };
}

/**
 * The journey for an app order number, a POS ticket number or a statement id, or `null`
 * if none of the three sources has heard of it. Case and surrounding space are ignored.
 */
export function trace(ledger: Ledger, rawId: string): Trace | null {
  const id = rawId.trim().toUpperCase();
  const order = ledger.orderById.get(id);
  if (order) return traceOrder(ledger, order);
  const ticket = ledger.ticketById.get(id) ?? ledger.ticketByOrder.get(id);
  if (ticket) {
    const o = ledger.orderById.get(ticket.appOrderId);
    return o ? traceOrder(ledger, o) : traceTicketOnly(ledger, ticket);
  }
  const payout = ledger.payoutById.get(id);
  if (payout) return tracePayout(ledger, payout);
  return null;
}
