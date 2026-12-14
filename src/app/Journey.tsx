/**
 * One row's journey as a small vertical timeline: the till, the statement, the bank.
 * Each stop shows what was found there, under which reference and on which date, in a
 * sentence. The verdict on top says what, if anything, to do about it.
 */
import { shortDate } from "../core/dates.js";
import { formatCents } from "../core/money.js";
import type { SourceId, StepState, Trace } from "../core/types.js";
import { Dot } from "../ui/Chip";
import { BankIcon, ReceiptIcon, StatementIcon } from "../ui/icons";
import { delay } from "../ui/motion";

const SOURCE: Record<SourceId, { label: string; icon: typeof ReceiptIcon }> = {
  pos: { label: "Till", icon: ReceiptIcon },
  statement: { label: "Statement", icon: StatementIcon },
  bank: { label: "Bank", icon: BankIcon },
};

const STATE_LABEL: Record<StepState, string> = {
  matched: "matched",
  pending: "pending",
  problem: "problem",
  absent: "not found",
};

export function Journey({ trace }: { trace: Trace }) {
  return (
    <div data-testid="journey" data-id={trace.id}>
      <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">
        {trace.kind === "order" ? "One order's journey" : "One statement's journey"}
      </p>
      <h4 className="num mt-1 text-[20px] font-semibold tracking-[-0.01em]">{trace.id}</h4>
      <p className="text-[13px] text-muted">
        {trace.channelLabel} · {trace.site}
      </p>
      <p className="mt-3 flex gap-2.5 rounded-xl bg-surface-2 px-3.5 py-2.5 text-[13.5px] leading-[1.5]">
        <span className="mt-[6px]">
          <Dot tone={trace.verdict.tone} pulse={trace.verdict.tone === "crit"} />
        </span>
        <span data-testid="verdict">{trace.verdict.text}</span>
      </p>
      <ol className="timeline mt-5">
        {trace.steps.map((s, i) => {
          const { label, icon: Icon } = SOURCE[s.source];
          return (
            <li
              key={`${trace.id}-${s.source}`}
              className="timeline-step fade-up"
              data-state={s.state}
              data-testid={`step-${s.source}`}
              style={delay(i * 110)}
            >
              <span className="timeline-node" aria-hidden="true">
                <Icon size={15} />
              </span>
              <div className="min-w-0 flex-1 pb-5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">
                    {label} <span className="sr-only">: {STATE_LABEL[s.state]}</span>
                  </p>
                  <p className="num text-[12px] text-muted">
                    {[s.ref, s.date ? shortDate(s.date) : null].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <div className="mt-0.5 flex items-baseline justify-between gap-3">
                  <p className="step-title text-[15px] font-semibold">{s.title}</p>
                  {s.amountCents !== null ? (
                    <p className="num text-[14px] font-semibold">{formatCents(s.amountCents)}</p>
                  ) : null}
                </div>
                <p className="mt-1 text-[13px] leading-[1.55] text-muted">{s.detail}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
