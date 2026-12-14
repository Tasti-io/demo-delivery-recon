/**
 * Four weeks of delivery-app money for the fictional Harbour & Co, from three places
 * that never agree on their own: the point of sale, the payout statements the apps
 * publish, and the bank feed.
 *
 * Invented and deterministic. The numbers are drawn once from a fixed seed, so the page
 * reads the same today as it did in the screenshot in somebody's inbox; only the dates
 * slide, so the period always ends last week.
 *
 * Deliberately not clean. A reconciliation demo where everything matches proves nothing,
 * and one where only bad things happen proves nothing either. So this set plants
 * problems the rules must find AND near misses the rules must leave alone:
 *
 *   found     full refunds where the commission stayed deducted
 *             a payout statement with no deposit behind it
 *             a deposit that arrived short of its statement
 *             a statement whose total is not the sum of its own orders
 *             two app orders the POS never saw, and one the other way round
 *   ignored   full refunds where the commission WAS reversed
 *             partial refunds
 *             the newest payouts, which are still inside the normal banking lag
 *
 * The tests check every one of those by count.
 *
 * Statements here are simplified to subtotal, tax, commission and refunds. Real ones also
 * carry marketing fees, tax on those fees and tips; they reconcile the same way, with
 * more columns.
 */
import { CHANNELS } from "../harbour/channels.js";
import { GROUP, SITES as HARBOUR_SITES } from "../harbour/group.js";
import { addDays, isoOf, startOf } from "./dates.js";
import { assertCents } from "./money.js";
import type { Agreement, AppId, AppOrder, Deposit, IsoDate, Payout, PosTicket, SiteId, Sources } from "./types.js";

const DAY = 86_400_000;

/** A small linear congruential generator. Same seed, same numbers, on every machine. */
export function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

export const SEED = 20261006;

/** The apps, in the order every table lists them. */
export const APP_IDS = ["doordash", "ubereats", "skip"] as const satisfies readonly AppId[];

/** Payment terms and bank descriptors: local to this demo, not part of the shared dataset. */
const TERMS: Record<AppId, Pick<Agreement, "paysDaysAfterWeekEnd" | "bank">> = {
  doordash: { paysDaysAfterWeekEnd: 3, bank: "DOORDASH CANADA" },
  ubereats: { paysDaysAfterWeekEnd: 4, bank: "UBER EATS CA" },
  skip: { paysDaysAfterWeekEnd: 5, bank: "SKIPTHEDISHES" },
};

function agreement(id: AppId): Agreement {
  const ch = CHANNELS.find((c) => c.id === id);
  if (!ch) throw new Error(`harbour-data has no channel ${id}`);
  return { label: ch.label, commission: ch.feeRate, ...TERMS[id] };
}

/**
 * Harbour & Co's agreements: label and commission from harbour-data, terms from above.
 * These are assumptions about a fictional operator, not a description of what any app
 * charges anyone.
 */
export const AGREEMENTS: Readonly<Record<AppId, Agreement>> = {
  doordash: agreement("doordash"),
  ubereats: agreement("ubereats"),
  skip: agreement("skip"),
};

/** The rooms that sell through the apps: Harbour Street and Lonsdale. */
export const SITES: readonly { id: SiteId; name: string }[] = HARBOUR_SITES.filter((s) => s.onApps).map((s) => ({
  id: s.id,
  name: s.name,
}));

const ORDERS_PER_DAY: Record<AppId, readonly [number, number]> = { doordash: [9, 16], ubereats: [6, 12], skip: [2, 6] };
/** GST on prepared food in BC. */
const TAX = 0.05;
export const WEEKS = 4;

type Draft = { -readonly [K in keyof AppOrder]: AppOrder[K] };

const prefix = (channel: AppId) => channel.slice(0, 2).toUpperCase();

/** Build the three sources as they stand on `asOf` (a calendar date, UTC). */
export function load({ asOf }: { asOf: IsoDate }): Sources {
  const today = startOf(asOf);
  // The newest week ended five days ago: its first payouts have landed, its last are
  // still inside the banking lag. That is the state a real Tuesday is in.
  const lastWeekEnd = today - 5 * DAY;
  const firstDay = lastWeekEnd - (WEEKS * 7 - 1) * DAY;

  const rnd = seeded(SEED);
  const orders: Draft[] = [];
  let seq = 0;

  for (let d = 0; d < WEEKS * 7; d += 1) {
    const date = firstDay + d * DAY;
    const week = Math.floor(d / 7);
    for (const site of SITES) {
      for (const channel of APP_IDS) {
        const [lo, hi] = ORDERS_PER_DAY[channel];
        const n = lo + Math.floor(rnd() * (hi - lo + 1));
        for (let i = 0; i < n; i += 1) {
          seq += 1;
          const subtotalCents = Math.round((1800 + rnd() * 4700) / 5) * 5;
          orders.push({
            id: `${prefix(channel)}-${String(700000 + seq * 7)}`,
            channel,
            site: site.id,
            date: isoOf(date),
            week,
            subtotalCents,
            taxCents: Math.round(subtotalCents * TAX),
            commissionCents: Math.round(subtotalCents * AGREEMENTS[channel].commission),
            refundCents: 0,
            commissionReversedCents: 0,
            refundNote: null,
            netCents: 0,
          });
        }
      }
    }
  }

  // Refunds, picked by the same seeded draw, so the same orders every time.
  const used = new Set<string>();
  const pickFresh = (filter: (o: Draft) => boolean = () => true): Draft => {
    for (;;) {
      const o = orders[Math.floor(rnd() * orders.length)];
      if (o && !used.has(o.id) && filter(o)) {
        used.add(o.id);
        return o;
      }
    }
  };
  const full = (o: Draft) => o.subtotalCents + o.taxCents;
  const notLastWeek = (ch: AppId) => (x: Draft) => x.channel === ch && x.week < WEEKS - 1;
  const NOTES = ["missing items", "order never arrived", "wrong order delivered", "cold on arrival"] as const;

  // Seven full refunds where the commission stayed deducted: the finding.
  for (const ch of ["doordash", "doordash", "doordash", "ubereats", "ubereats", "ubereats", "skip"] as const) {
    const o = pickFresh(notLastWeek(ch));
    o.refundCents = full(o);
    o.refundNote = NOTES[Math.floor(rnd() * NOTES.length)] ?? NOTES[0];
  }
  // Two full refunds where the commission was reversed, as it should read.
  for (const ch of ["doordash", "ubereats"] as const) {
    const o = pickFresh(notLastWeek(ch));
    o.refundCents = full(o);
    o.commissionReversedCents = o.commissionCents;
    o.refundNote = "order never arrived";
  }
  // Four partial refunds: an item missing, not the whole order. Not a finding.
  for (const ch of ["doordash", "ubereats", "skip", "doordash"] as const) {
    const o = pickFresh((x) => x.channel === ch);
    o.refundCents = Math.round((o.subtotalCents * 0.25) / 5) * 5;
    o.refundNote = "one item missing";
  }

  for (const o of orders) {
    o.netCents = assertCents(
      o.subtotalCents + o.taxCents - o.commissionCents + o.commissionReversedCents - o.refundCents,
      `net of ${o.id}`,
    );
  }

  // The POS side. Each delivery ticket carries the app's order number, which the tablet
  // integration writes onto it; that number is the join key.
  const appOnly = new Set([pickFresh((x) => x.channel === "ubereats"), pickFresh((x) => x.channel === "doordash")]);
  const posTickets: PosTicket[] = orders
    .filter((o) => !appOnly.has(o))
    .map((o, i) => ({
      ticket: `T${String(40000 + i)}`,
      site: o.site,
      channel: o.channel,
      appOrderId: o.id,
      date: o.date,
      subtotalCents: o.subtotalCents,
    }));
  // A ticket rung up for an app order that never reached a statement: cancelled before
  // pickup, most likely, and never voided at the till.
  posTickets.push({
    ticket: "T49990",
    site: "harbour",
    channel: "skip",
    appOrderId: "SK-999901",
    date: isoOf(lastWeekEnd - 9 * DAY),
    subtotalCents: 4250,
  });

  // Payout statements: one per site, per app, per week.
  const payouts: { -readonly [K in keyof Payout]: Payout[K] }[] = [];
  for (let w = 0; w < WEEKS; w += 1) {
    const weekEnd = firstDay + (w * 7 + 6) * DAY;
    for (const site of SITES) {
      for (const channel of APP_IDS) {
        const inWeek = orders.filter((o) => o.week === w && o.site === site.id && o.channel === channel);
        const paidOn = weekEnd + AGREEMENTS[channel].paysDaysAfterWeekEnd * DAY;
        if (paidOn > today) continue; // not issued yet
        payouts.push({
          id: `${prefix(channel)}P-${site.id.slice(0, 3).toUpperCase()}-${isoOf(weekEnd).replaceAll("-", "")}`,
          channel,
          site: site.id,
          periodFrom: isoOf(weekEnd - 6 * DAY),
          periodTo: isoOf(weekEnd),
          paidOn: isoOf(paidOn),
          orderIds: inWeek.map((o) => o.id),
          statedCents: inWeek.reduce((a, o) => a + o.netCents, 0),
        });
      }
    }
  }

  const find = (ch: AppId, site: SiteId, from: IsoDate) => {
    const p = payouts.find((x) => x.channel === ch && x.site === site && x.periodFrom === from);
    if (!p) throw new Error(`no ${ch} payout for ${site} from ${from}`);
    return p;
  };
  const first = isoOf(firstDay);

  // One statement whose printed total is $12.00 more than its own orders add up to.
  find("doordash", "lonsdale", first).statedCents += 1200;

  // The bank feed. Each payout lands one or two days after it is issued, for the amount
  // the statement states, except where noted.
  const missing = find("skip", "lonsdale", addDays(first, 7));
  const short = find("ubereats", "harbour", addDays(first, 14));
  const deposits: Deposit[] = [];
  payouts.forEach((p, i) => {
    if (p === missing) return;
    const lands = startOf(p.paidOn) + (1 + (i % 2)) * DAY;
    if (lands > today) return; // still in transit
    deposits.push({
      id: `BNK-${String(88100 + i)}`,
      date: isoOf(lands),
      descriptor: `${AGREEMENTS[p.channel].bank} ${p.site === "harbour" ? "HRB" : "LON"}`,
      channel: p.channel,
      site: p.site,
      amountCents: p.statedCents - (p === short ? 3740 : 0),
    });
  });

  return {
    orders,
    posTickets,
    payouts,
    deposits,
    meta: {
      source: "fixtures",
      sourceLabel: "Sample data",
      group: GROUP.name,
      sites: SITES,
      periodFrom: isoOf(firstDay),
      periodTo: isoOf(lastWeekEnd),
      asOf: isoOf(today),
      agreements: AGREEMENTS,
    },
  };
}
