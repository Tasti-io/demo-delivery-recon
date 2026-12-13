/**
 * The shapes of the three sources and of the reconciliation built from them.
 *
 *   POS tickets        what the restaurant rang up for each app order
 *   payout statements  what each app says it is paying, order by order
 *   bank deposits      what actually arrived
 *
 * Every amount is integer cents (`Cents`). A test walks the whole result and fails on
 * any money field that is not a safe integer.
 */
import type { AppChannelId } from "../harbour/channels.js";
import type { SiteId } from "../harbour/group.js";

/** Money in integer cents, CAD. Never a float, never dollars. */
export type Cents = number;
/** A calendar date, YYYY-MM-DD. */
export type IsoDate = string;
/** The three delivery apps. */
export type AppId = AppChannelId;
export type { SiteId };

// ---------------------------------------------------------------------------------
// The sources
// ---------------------------------------------------------------------------------

/** One order as the app's payout statement lists it. */
export interface AppOrder {
  readonly id: string;
  readonly channel: AppId;
  readonly site: SiteId;
  readonly date: IsoDate;
  /** Zero-based week of the period the order falls in. */
  readonly week: number;
  readonly subtotalCents: Cents;
  readonly taxCents: Cents;
  readonly commissionCents: Cents;
  readonly refundCents: Cents;
  readonly commissionReversedCents: Cents;
  readonly refundNote: string | null;
  /** What the app owes the restaurant for this order: subtotal + tax - commission + reversed - refund. */
  readonly netCents: Cents;
}

/** One delivery ticket on the till. The tablet writes the app's order number onto it. */
export interface PosTicket {
  readonly ticket: string;
  readonly site: SiteId;
  readonly channel: AppId;
  readonly appOrderId: string;
  readonly date: IsoDate;
  readonly subtotalCents: Cents;
}

/** One payout statement: one app, one site, one week. */
export interface Payout {
  readonly id: string;
  readonly channel: AppId;
  readonly site: SiteId;
  readonly periodFrom: IsoDate;
  readonly periodTo: IsoDate;
  readonly paidOn: IsoDate;
  readonly orderIds: readonly string[];
  /** The total the statement prints, which is what the app sends to the bank. */
  readonly statedCents: Cents;
}

/** One line on the bank feed. */
export interface Deposit {
  readonly id: string;
  readonly date: IsoDate;
  readonly descriptor: string;
  readonly channel: AppId;
  readonly site: SiteId;
  readonly amountCents: Cents;
}

/** Harbour & Co's agreement with one app, as stated for this demo. */
export interface Agreement {
  readonly label: string;
  /** Share of the subtotal the app keeps. */
  readonly commission: number;
  /** Days after the week ends that the app issues the payout. */
  readonly paysDaysAfterWeekEnd: number;
  /** How the deposit is described on the bank feed. */
  readonly bank: string;
}

export interface Meta {
  readonly source: "fixtures";
  readonly sourceLabel: string;
  readonly group: string;
  readonly sites: readonly { readonly id: SiteId; readonly name: string }[];
  readonly periodFrom: IsoDate;
  readonly periodTo: IsoDate;
  readonly asOf: IsoDate;
  readonly agreements: Readonly<Record<AppId, Agreement>>;
}

/** Everything the reconciliation reads. Rows only: it never knows where they came from. */
export interface Sources {
  readonly orders: readonly AppOrder[];
  readonly posTickets: readonly PosTicket[];
  readonly payouts: readonly Payout[];
  readonly deposits: readonly Deposit[];
  readonly meta: Meta;
}

// ---------------------------------------------------------------------------------
// Matching
// ---------------------------------------------------------------------------------

/** What happened to one payout at the bank. */
export type PayoutMatch =
  | { readonly status: "matched"; readonly deposit: Deposit }
  | { readonly status: "different"; readonly deposit: Deposit; readonly differenceCents: Cents }
  | { readonly status: "missing"; readonly overdueDays: number }
  | { readonly status: "in-transit" };

export type PayoutStatus = PayoutMatch["status"];

export interface Rules {
  /** A payout is expected in the bank within this many days of being issued. */
  readonly depositLagDays: number;
  /** How far after the payout date a deposit may land and still be its match. */
  readonly depositWindowDays: number;
  /** Rounding tolerance between a statement and a deposit, in cents. */
  readonly toleranceCents: Cents;
}

// ---------------------------------------------------------------------------------
// The result
// ---------------------------------------------------------------------------------

export interface RefundRow {
  readonly channel: AppId;
  readonly channelLabel: string;
  readonly site: string;
  readonly orderId: string;
  readonly payoutId: string | null;
  readonly date: IsoDate;
  readonly refundedCents: Cents;
  readonly commissionKeptCents: Cents;
  readonly note: string | null;
}

interface PayoutRow {
  readonly channel: AppId;
  readonly channelLabel: string;
  readonly site: string;
  readonly payoutId: string;
  readonly periodFrom: IsoDate;
  readonly periodTo: IsoDate;
  readonly paidOn: IsoDate;
  readonly statedCents: Cents;
}

export interface MissingRow extends PayoutRow {
  readonly overdueDays: number;
}

export interface ShortRow extends PayoutRow {
  readonly depositId: string;
  readonly depositDate: IsoDate;
  readonly depositedCents: Cents;
  /** Deposit minus statement: negative when the deposit is short. */
  readonly differenceCents: Cents;
}

export interface Findings {
  readonly refundedCommission: { readonly items: readonly RefundRow[]; readonly totalCents: Cents };
  readonly missingPayouts: { readonly items: readonly MissingRow[]; readonly totalCents: Cents };
  readonly shortDeposits: { readonly items: readonly ShortRow[]; readonly totalCents: Cents };
}

export type AsideKind =
  "app-only" | "pos-only" | "statement-does-not-add-up" | "in-transit" | "deposit-without-statement";

/** A row that does not fit cleanly. Never counted in a finding total. */
export interface AsideRow {
  readonly kind: AsideKind;
  readonly channel: AppId;
  readonly ref: string;
  readonly amountCents: Cents;
  readonly text: string;
}

export interface ChannelSummary {
  readonly channel: AppId;
  readonly label: string;
  readonly commissionRate: number;
  readonly orders: number;
  readonly subtotalCents: Cents;
  readonly commissionCents: Cents;
  readonly refundsCents: Cents;
  readonly statedCents: Cents;
  readonly depositedCents: Cents;
  readonly inTransitCents: Cents;
  readonly missingCents: Cents;
  readonly shortCents: Cents;
  readonly refundCommissionCents: Cents;
  readonly exceptions: number;
  readonly exceptionsCents: Cents;
  readonly payouts: number;
}

export interface WeekSummary {
  readonly week: number;
  readonly from: IsoDate;
  readonly to: IsoDate;
  readonly subtotalCents: Cents;
  readonly statedCents: Cents;
  readonly depositedCents: Cents;
  readonly inTransitCents: Cents;
  readonly missingCents: Cents;
  readonly shortCents: Cents;
  /** Past the lag and not in the bank: missing plus short. */
  readonly notLandedCents: Cents;
}

export interface Totals {
  readonly orders: number;
  readonly subtotalCents: Cents;
  readonly statedCents: Cents;
  readonly depositedCents: Cents;
  readonly inTransitCents: Cents;
  readonly payouts: number;
  readonly deposits: number;
  readonly toLookAtCents: Cents;
}

/** The headline strip: four figures and one share. */
export interface Summary {
  /** Order subtotals through the apps: what guests spent before tax. */
  readonly grossCents: Cents;
  /** What the statements say they sent. */
  readonly expectedCents: Cents;
  /** What the bank received against those statements. */
  readonly landedCents: Cents;
  /** Issued inside the normal lag; not yet due. */
  readonly inTransitCents: Cents;
  /** The three findings, summed. */
  readonly gapCents: Cents;
  /** The gap as a share of gross, in basis points (100 = 1%). */
  readonly gapBasisPoints: number;
}

/** How many rows met their counterpart at each of the three joins. */
export interface MatchCounts {
  readonly ordersToTickets: {
    readonly orders: number;
    readonly tickets: number;
    readonly matched: number;
    readonly appOnly: number;
    readonly posOnly: number;
  };
  readonly statementsToOrders: { readonly statements: number; readonly addUp: number; readonly doNotAddUp: number };
  readonly statementsToDeposits: {
    readonly statements: number;
    readonly deposits: number;
    readonly matched: number;
    readonly short: number;
    readonly missing: number;
    readonly inTransit: number;
    readonly unclaimed: number;
  };
}

export type Tone = "ok" | "warn" | "crit" | "neutral";

export type StepState = "matched" | "pending" | "problem" | "absent";
export type SourceId = "pos" | "statement" | "bank";

/** One stop on a row's journey through the three sources. */
export interface TraceStep {
  readonly source: SourceId;
  readonly state: StepState;
  readonly date: IsoDate | null;
  readonly ref: string | null;
  readonly title: string;
  readonly detail: string;
  readonly amountCents: Cents | null;
}

/** One order's (or one statement's) path from the till to the bank. */
export interface Trace {
  readonly kind: "order" | "payout";
  readonly id: string;
  readonly channelLabel: string;
  readonly site: string;
  readonly steps: readonly [TraceStep, TraceStep, TraceStep];
  readonly verdict: { readonly tone: Tone; readonly text: string };
}

export type ExceptionKind = "refund-commission" | "missing-payout" | "short-deposit";

/** One finding, in one list, explained in words, with its journey attached. */
export interface Exception {
  readonly id: string;
  readonly kind: ExceptionKind;
  readonly tone: Tone;
  readonly channel: AppId;
  readonly channelLabel: string;
  readonly site: string;
  readonly ref: string;
  readonly date: IsoDate;
  readonly amountCents: Cents;
  readonly title: string;
  readonly explanation: string;
  readonly trace: Trace;
}

export interface Reconciliation extends Meta {
  readonly rules: Rules;
  readonly findings: Findings;
  readonly channels: readonly ChannelSummary[];
  readonly weeks: readonly WeekSummary[];
  readonly aside: readonly AsideRow[];
  readonly totals: Totals;
  readonly summary: Summary;
  readonly matching: MatchCounts;
  readonly exceptions: readonly Exception[];
  /** Order ids worth tracing for a first look: one clean, one refunded properly, one partial refund. */
  readonly examples: readonly { readonly id: string; readonly label: string }[];
}
