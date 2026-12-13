/**
 * The page's side of /api/recon and /api/trace. Every answer is checked against a schema
 * before the page draws anything from it: the page does no arithmetic, so the only way a
 * wrong number reaches the screen is a wrong answer, and a wrong shape stops here.
 */
import { z } from "zod";
import type { Reconciliation, Trace } from "../core/types.js";

const cents = z.number().int();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const app = z.enum(["doordash", "ubereats", "skip"]);
const site = z.enum(["harbour", "lonsdale", "oakridge", "langley"]);
const tone = z.enum(["ok", "warn", "crit", "neutral"]);

const step = z.object({
  source: z.enum(["pos", "statement", "bank"]),
  state: z.enum(["matched", "pending", "problem", "absent"]),
  date: date.nullable(),
  ref: z.string().nullable(),
  title: z.string(),
  detail: z.string(),
  amountCents: cents.nullable(),
});

export const traceSchema = z.object({
  kind: z.enum(["order", "payout"]),
  id: z.string(),
  channelLabel: z.string(),
  site: z.string(),
  steps: z.tuple([step, step, step]),
  verdict: z.object({ tone, text: z.string() }),
}) satisfies z.ZodType<Trace, unknown>;

const payoutRow = {
  channel: app,
  channelLabel: z.string(),
  site: z.string(),
  payoutId: z.string(),
  periodFrom: date,
  periodTo: date,
  paidOn: date,
  statedCents: cents,
};

const agreement = z.object({
  label: z.string(),
  commission: z.number(),
  paysDaysAfterWeekEnd: z.number().int(),
  bank: z.string(),
});

export const reconciliationSchema = z.object({
  source: z.literal("fixtures"),
  sourceLabel: z.string(),
  group: z.string(),
  sites: z.array(z.object({ id: site, name: z.string() })),
  periodFrom: date,
  periodTo: date,
  asOf: date,
  agreements: z.object({ doordash: agreement, ubereats: agreement, skip: agreement }),
  rules: z.object({ depositLagDays: z.number(), depositWindowDays: z.number(), toleranceCents: cents }),
  findings: z.object({
    refundedCommission: z.object({
      items: z.array(
        z.object({
          channel: app,
          channelLabel: z.string(),
          site: z.string(),
          orderId: z.string(),
          payoutId: z.string().nullable(),
          date,
          refundedCents: cents,
          commissionKeptCents: cents,
          note: z.string().nullable(),
        }),
      ),
      totalCents: cents,
    }),
    missingPayouts: z.object({
      items: z.array(z.object({ ...payoutRow, overdueDays: z.number().int() })),
      totalCents: cents,
    }),
    shortDeposits: z.object({
      items: z.array(
        z.object({
          ...payoutRow,
          depositId: z.string(),
          depositDate: date,
          depositedCents: cents,
          differenceCents: cents,
        }),
      ),
      totalCents: cents,
    }),
  }),
  channels: z.array(
    z.object({
      channel: app,
      label: z.string(),
      commissionRate: z.number(),
      orders: z.number().int(),
      subtotalCents: cents,
      commissionCents: cents,
      refundsCents: cents,
      statedCents: cents,
      depositedCents: cents,
      inTransitCents: cents,
      missingCents: cents,
      shortCents: cents,
      refundCommissionCents: cents,
      exceptions: z.number().int(),
      exceptionsCents: cents,
      payouts: z.number().int(),
    }),
  ),
  weeks: z.array(
    z.object({
      week: z.number().int(),
      from: date,
      to: date,
      subtotalCents: cents,
      statedCents: cents,
      depositedCents: cents,
      inTransitCents: cents,
      missingCents: cents,
      shortCents: cents,
      notLandedCents: cents,
    }),
  ),
  aside: z.array(
    z.object({
      kind: z.enum(["app-only", "pos-only", "statement-does-not-add-up", "in-transit", "deposit-without-statement"]),
      channel: app,
      ref: z.string(),
      amountCents: cents,
      text: z.string(),
    }),
  ),
  totals: z.object({
    orders: z.number().int(),
    subtotalCents: cents,
    statedCents: cents,
    depositedCents: cents,
    inTransitCents: cents,
    payouts: z.number().int(),
    deposits: z.number().int(),
    toLookAtCents: cents,
  }),
  summary: z.object({
    grossCents: cents,
    expectedCents: cents,
    landedCents: cents,
    inTransitCents: cents,
    gapCents: cents,
    gapBasisPoints: z.number().int(),
  }),
  matching: z.object({
    ordersToTickets: z.object({
      orders: z.number().int(),
      tickets: z.number().int(),
      matched: z.number().int(),
      appOnly: z.number().int(),
      posOnly: z.number().int(),
    }),
    statementsToOrders: z.object({
      statements: z.number().int(),
      addUp: z.number().int(),
      doNotAddUp: z.number().int(),
    }),
    statementsToDeposits: z.object({
      statements: z.number().int(),
      deposits: z.number().int(),
      matched: z.number().int(),
      short: z.number().int(),
      missing: z.number().int(),
      inTransit: z.number().int(),
      unclaimed: z.number().int(),
    }),
  }),
  exceptions: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(["refund-commission", "missing-payout", "short-deposit"]),
      tone,
      channel: app,
      channelLabel: z.string(),
      site: z.string(),
      ref: z.string(),
      date,
      amountCents: cents,
      title: z.string(),
      explanation: z.string(),
      trace: traceSchema,
    }),
  ),
  examples: z.array(z.object({ id: z.string(), label: z.string() })),
}) satisfies z.ZodType<Reconciliation, unknown>;

async function parse<T>(res: Response, schema: z.ZodType<T>): Promise<T> {
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const error = (body as { error?: unknown } | null)?.error;
    throw new Error(typeof error === "string" ? error : `request failed (${res.status})`);
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new Error("the server answered in a shape this page does not know");
  return parsed.data;
}

/** The pinned date from the page address (?asOf=YYYY-MM-DD), for reproducible links and captures. */
export function pinnedDate(): string | null {
  const v = new URLSearchParams(window.location.search).get("asOf");
  return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

const withDate = (path: string, params: Record<string, string> = {}) => {
  const q = new URLSearchParams(params);
  const asOf = pinnedDate();
  if (asOf) q.set("asOf", asOf);
  const s = q.toString();
  return s ? `${path}?${s}` : path;
};

export async function fetchRecon(signal?: AbortSignal): Promise<Reconciliation> {
  return parse(await fetch(withDate("/api/recon"), { signal: signal ?? null }), reconciliationSchema);
}

export async function fetchTrace(id: string, signal?: AbortSignal): Promise<Trace> {
  return parse(await fetch(withDate("/api/trace", { id }), { signal: signal ?? null }), traceSchema);
}
