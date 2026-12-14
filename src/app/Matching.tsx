/**
 * The three-way match: the till, the app statements and the bank, with the two joins
 * between them. On a first visit it plays as a short sequence (orders to tickets, each
 * statement to its own orders, statements to deposits), then settles into the counts.
 * Under reduced motion it starts settled.
 */
import type { ReactNode } from "react";
import { formatCents } from "../core/money.js";
import type { Reconciliation } from "../core/types.js";
import { Dot, type Tone } from "../ui/Chip";
import { BankIcon, CheckIcon, ReceiptIcon, StatementIcon } from "../ui/icons";
import { Count } from "../ui/Money";
import { Skeleton } from "../ui/Skeleton";

/** 0 waiting for data, 1 orders to tickets, 2 statements to themselves, 3 statements to deposits, 4 done. */
export type Phase = 0 | 1 | 2 | 3 | 4;

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-CA")} ${n === 1 ? one : many}`;

function caption(data: Reconciliation | null, phase: Phase): string {
  if (!data || phase === 0) return "Putting the three sources side by side";
  const m = data.matching;
  switch (phase) {
    case 1:
      return `Matching ${plural(m.ordersToTickets.orders, "app order")} to POS tickets by order number`;
    case 2:
      return `Adding up each of ${m.statementsToOrders.statements} statements against the total it prints`;
    case 3:
      return `Matching ${m.statementsToDeposits.statements} statements to deposits: exact amounts first, then by app, site and date`;
    case 4:
      return `Done. ${formatCents(data.summary.gapCents)} to chase, in ${plural(data.exceptions.length, "exception")}.`;
  }
}

function SourceCard({
  icon,
  name,
  count,
  unit,
  sub,
  result,
  tone,
  busy,
  testId,
}: {
  icon: ReactNode;
  name: string;
  count: number | null;
  unit: string;
  sub: string;
  result: ReactNode | null;
  tone: Tone;
  busy: boolean;
  testId: string;
}) {
  return (
    <div className="source card relative flex min-w-0 flex-col p-4 sm:p-5" data-busy={busy} data-testid={testId}>
      <div className="flex items-center gap-2.5">
        <span className="source-icon grid size-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent-text">
          {icon}
        </span>
        <span className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{name}</span>
      </div>
      <p className="mt-3 flex items-baseline gap-2">
        {count === null ? (
          <Skeleton className="h-8 w-20" />
        ) : (
          <strong className="num text-[30px] font-semibold leading-none tracking-[-0.02em]">
            <Count value={count} />
          </strong>
        )}
        <span className="text-[14px] text-muted">{unit}</span>
      </p>
      <p className="mt-1 text-[13px] text-muted">{sub}</p>
      <p className="mt-3 flex min-h-[20px] items-center gap-2 text-[13px]">
        {result === null ? (
          <span className="text-muted">&nbsp;</span>
        ) : (
          <span className="fade-up inline-flex items-center gap-2">
            <Dot tone={tone} />
            <span
              className={tone === "ok" ? "text-ok" : tone === "crit" ? "text-crit" : tone === "warn" ? "text-warn" : ""}
            >
              {result}
            </span>
          </span>
        )}
      </p>
    </div>
  );
}

function Join({
  label,
  active,
  done,
  result,
  testId,
}: {
  label: string;
  active: boolean;
  done: boolean;
  result: ReactNode;
  testId: string;
}) {
  return (
    <div className="join" data-active={active} data-done={done} data-testid={testId}>
      <div className="join-track" aria-hidden="true">
        <span className="join-fill" />
        {active ? (
          <span className="join-flow">
            <i />
            <i />
            <i />
          </span>
        ) : null}
        <span className="join-node">{done ? <CheckIcon size={13} strokeWidth={2.6} /> : null}</span>
      </div>
      <p className="join-label text-[11.5px] font-semibold uppercase tracking-[0.08em] text-muted">{label}</p>
      <p className="join-result num text-[13px] text-fg">
        {done ? result : <span className="text-muted">&nbsp;</span>}
      </p>
    </div>
  );
}

export function Matching({ data, phase }: { data: Reconciliation | null; phase: Phase }) {
  const m = data?.matching;
  const ot = m?.ordersToTickets;
  const so = m?.statementsToOrders;
  const sd = m?.statementsToDeposits;

  const bankResult = sd ? [sd.short && `${sd.short} short`, sd.missing && `${sd.missing} missing`].filter(Boolean) : [];

  return (
    <section aria-labelledby="match-title" className="mt-7">
      <h3 id="match-title" className="sr-only">
        The three-way match
      </h3>
      <div className="match-grid">
        <SourceCard
          testId="source-pos"
          icon={<ReceiptIcon />}
          name="POS"
          count={ot?.tickets ?? null}
          unit="tickets"
          sub="delivery tickets rung up at the till"
          busy={phase === 1}
          result={
            ot && phase >= 2
              ? ot.posOnly
                ? `${plural(ot.posOnly, "ticket")} on no statement`
                : "every ticket placed"
              : null
          }
          tone={ot?.posOnly ? "warn" : "ok"}
        />
        <Join
          testId="join-tickets"
          label="Orders to tickets"
          active={phase === 1}
          done={phase >= 2}
          result={ot ? `${ot.matched.toLocaleString("en-CA")} of ${ot.orders.toLocaleString("en-CA")} matched` : ""}
        />
        <SourceCard
          testId="source-statements"
          icon={<StatementIcon />}
          name="Statements"
          count={so?.statements ?? null}
          unit="payouts"
          sub={ot ? `${ot.orders.toLocaleString("en-CA")} orders from three apps` : "from three apps"}
          busy={phase === 2}
          result={so && phase >= 3 ? `${so.addUp} of ${so.statements} add up to their orders` : null}
          tone={so?.doNotAddUp ? "warn" : "ok"}
        />
        <Join
          testId="join-deposits"
          label="Statements to deposits"
          active={phase === 3}
          done={phase >= 4}
          result={sd ? `${sd.matched} of ${sd.statements} exact` : ""}
        />
        <SourceCard
          testId="source-bank"
          icon={<BankIcon />}
          name="Bank"
          count={sd?.deposits ?? null}
          unit="deposits"
          sub="from the three apps' payout runs"
          busy={phase === 3}
          result={
            sd && phase >= 4
              ? `${bankResult.join(", ") || "all exact"}${sd.inTransit ? `, ${sd.inTransit} in transit` : ""}`
              : null
          }
          tone={sd?.missing ? "crit" : sd?.short ? "warn" : "ok"}
        />
      </div>
      <p
        className={`mt-4 text-center text-[13.5px] ${phase === 4 ? "text-fg" : "shimmer"}`}
        aria-live="polite"
        data-testid="match-caption"
      >
        {caption(data, phase)}
      </p>
    </section>
  );
}
