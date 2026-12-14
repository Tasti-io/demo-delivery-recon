/**
 * Rows that do not fit cleanly, listed where a person can see them and counted in no
 * total: an order on one side only, a statement that does not add up to itself, a deposit
 * with no statement. Payouts still inside the lag are listed apart, as in transit.
 */
import { formatCents } from "../core/money.js";
import type { AsideKind, AsideRow, Reconciliation } from "../core/types.js";
import { Chip, type Tone } from "../ui/Chip";

const KIND: Record<AsideKind, { label: string; tone: Tone }> = {
  "app-only": { label: "On statement only", tone: "warn" },
  "pos-only": { label: "On POS only", tone: "warn" },
  "statement-does-not-add-up": { label: "Statement does not add up", tone: "warn" },
  "deposit-without-statement": { label: "Deposit with no statement", tone: "warn" },
  "in-transit": { label: "In transit", tone: "neutral" },
};

function List({ rows, testId }: { rows: readonly AsideRow[]; testId: string }) {
  return (
    <ul className="divide-y divide-line" data-testid={testId}>
      {rows.map((a) => (
        <li
          key={`${a.kind}-${a.ref}`}
          className="flex flex-col gap-1.5 px-5 py-3.5 sm:flex-row sm:items-start sm:gap-4"
        >
          <span className="shrink-0 sm:w-[200px]">
            <Chip tone={KIND[a.kind].tone}>{KIND[a.kind].label}</Chip>
          </span>
          <span className="flex-1 text-[13.5px] leading-[1.55] text-muted">{a.text}.</span>
          <span className="num shrink-0 text-[13.5px]">{formatCents(a.amountCents)}</span>
        </li>
      ))}
    </ul>
  );
}

export function Aside({ data }: { data: Reconciliation }) {
  const doubts = data.aside.filter((a) => a.kind !== "in-transit");
  const transit = data.aside.filter((a) => a.kind === "in-transit");
  return (
    <section aria-labelledby="aside-title" className="mt-10 grid gap-5">
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-5 py-4">
          <h3 id="aside-title" className="text-[18px] font-bold">
            Set aside, {doubts.length}
          </h3>
          <p className="text-[13px] text-muted">counted in no total; each needs a person to look once</p>
        </div>
        <List rows={doubts} testId="aside" />
      </div>
      {transit.length ? (
        <div className="card overflow-hidden">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-5 py-4">
            <h3 className="text-[18px] font-bold">Still in transit, {transit.length}</h3>
            <p className="text-[13px] text-muted">
              inside the normal {data.rules.depositLagDays} day lag; a finding only if still missing after it
            </p>
          </div>
          <List rows={transit} testId="in-transit" />
        </div>
      ) : null}
    </section>
  );
}
