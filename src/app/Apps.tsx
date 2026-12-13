/**
 * One card per app: what went through it, what it kept, what its statements say and
 * where that money is now. Every figure is a sum of rows listed further down.
 */
import { formatCents, formatDollars } from "../core/money.js";
import type { ChannelSummary, Reconciliation } from "../core/types.js";
import { Card } from "../ui/Card";
import { Chip, Dot } from "../ui/Chip";
import { delay } from "../ui/motion";
import { SEGMENTS } from "./Summary";

function SplitBar({ c }: { c: ChannelSummary }) {
  const total = Math.max(1, c.statedCents);
  let x = 0;
  return (
    <svg viewBox="0 0 100 8" preserveAspectRatio="none" className="split-bar mt-3 h-2 w-full" aria-hidden="true">
      <rect x="0" y="0" width="100" height="8" rx="4" className="split-track" />
      {SEGMENTS.map((s) => {
        const v = c[s.key];
        if (v <= 0) return null;
        const w = Math.max(0.9, (v / total) * 100);
        const el = <rect key={s.key} x={x} y="0" width={w} height="8" className={s.cls} />;
        x += w;
        return el;
      })}
    </svg>
  );
}

function Row({ label, value, tone }: { label: string; value: string; tone?: "muted" | "warn" | "crit" }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <dt className="text-[13.5px] text-muted">{label}</dt>
      <dd
        className={`num text-[13.5px] ${tone === "warn" ? "text-warn" : tone === "crit" ? "text-crit" : tone === "muted" ? "text-muted" : ""}`}
      >
        {value}
      </dd>
    </div>
  );
}

export function Apps({ data }: { data: Reconciliation }) {
  return (
    <section aria-labelledby="apps-title" className="mt-10">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="apps-title" className="text-[22px] font-bold">
          By app, for the whole period
        </h3>
        <p className="text-[13px] text-muted">commission at the rates stated for this demo</p>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        {data.channels.map((c, i) => (
          <Card
            key={c.channel}
            className="fade-up flex flex-col p-5"
            style={delay(i * 70)}
            data-testid={`app-${c.channel}`}
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-[18px] font-bold">{c.label}</h4>
              <Chip>
                <span className="num">{Math.round(c.commissionRate * 100)}%</span> commission
              </Chip>
            </div>
            <p className="mt-4 text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">Landed of stated</p>
            <p className="num mt-1 text-[22px] font-semibold tracking-[-0.02em]">
              {formatDollars(c.depositedCents)}
              <span className="text-[15px] font-medium text-muted"> / {formatDollars(c.statedCents)}</span>
            </p>
            <SplitBar c={c} />
            <dl className="mt-3 divide-y divide-line">
              <Row label="Orders" value={c.orders.toLocaleString("en-CA")} />
              <Row label="Sales" value={formatDollars(c.subtotalCents)} />
              <Row label="Commission" value={formatDollars(c.commissionCents)} />
              <Row label="Refunds" value={formatDollars(c.refundsCents)} />
              <Row label="Statements say" value={formatCents(c.statedCents)} />
              <Row label="In the bank" value={formatCents(c.depositedCents)} />
              <Row label="In transit" value={c.inTransitCents ? formatCents(c.inTransitCents) : "none"} tone="muted" />
            </dl>
            <p className="mt-auto flex items-center gap-2 pt-4 text-[13.5px]">
              <Dot tone={c.missingCents ? "crit" : c.exceptions ? "warn" : "ok"} />
              {c.exceptions ? (
                <span>
                  {c.exceptions} exception{c.exceptions === 1 ? "" : "s"},{" "}
                  <span className={`num font-semibold ${c.missingCents ? "text-crit" : "text-warn"}`}>
                    {formatCents(c.exceptionsCents)}
                  </span>
                </span>
              ) : (
                <span className="text-ok">Nothing to chase</span>
              )}
            </p>
          </Card>
        ))}
      </div>
    </section>
  );
}
