/**
 * The headline strip (gross through the apps, what the statements say, what landed, the
 * gap) and the four weeks drawn as stacked columns. The chart is hand-rolled SVG: each
 * column is what that week's statements say, split into landed, in transit, short and
 * missing, which are the four places a statement's money can be.
 */
import { shortDate } from "../core/dates.js";
import { formatBasisPoints, formatCents, formatDollars } from "../core/money.js";
import type { Reconciliation, WeekSummary } from "../core/types.js";
import { Stat } from "../ui/Card";
import { Dot } from "../ui/Chip";
import { Money } from "../ui/Money";
import { delay } from "../ui/motion";

export const SEGMENTS = [
  { key: "depositedCents", label: "Landed", cls: "seg-landed" },
  { key: "inTransitCents", label: "In transit", cls: "seg-transit" },
  { key: "shortCents", label: "Short", cls: "seg-short" },
  { key: "missingCents", label: "Missing", cls: "seg-missing" },
] as const;

export function Legend({ className = "" }: { className?: string }) {
  return (
    <ul className={`flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-muted ${className}`}>
      {SEGMENTS.map((s) => (
        <li key={s.key} className="inline-flex items-center gap-1.5">
          <svg width="10" height="10" aria-hidden="true">
            <rect width="10" height="10" rx="2.5" className={s.cls} />
          </svg>
          {s.label}
        </li>
      ))}
    </ul>
  );
}

const W = 960;
const H = 250;
const TOP = 26;
const BOTTOM = 40;
const MIN_SEG = 2.5;

function WeekChart({ weeks }: { weeks: readonly WeekSummary[] }) {
  const max = Math.max(1, ...weeks.map((w) => w.statedCents));
  const plot = H - TOP - BOTTOM;
  const slot = W / weeks.length;
  const bar = Math.min(96, slot * 0.4);

  return (
    <figure className="mt-4 mb-0">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        role="img"
        aria-labelledby="weeks-title weeks-desc"
        data-testid="week-chart"
      >
        <title id="weeks-title">What the statements say, week by week</title>
        <desc id="weeks-desc">
          {weeks
            .map(
              (w) =>
                `Week of ${shortDate(w.from)}: ${formatCents(w.statedCents)} stated, ${formatCents(w.depositedCents)} landed, ${formatCents(w.inTransitCents)} in transit, ${formatCents(w.shortCents)} short, ${formatCents(w.missingCents)} missing.`,
            )
            .join(" ")}
        </desc>
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <line
            key={f}
            x1="0"
            x2={W}
            y1={TOP + plot * (1 - f)}
            y2={TOP + plot * (1 - f)}
            className="chart-grid"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <line x1="0" x2={W} y1={TOP + plot} y2={TOP + plot} className="chart-axis" vectorEffect="non-scaling-stroke" />
        {weeks.map((w, i) => {
          const x = slot * i + (slot - bar) / 2;
          let y = TOP + plot;
          const segs = SEGMENTS.map((s) => {
            const v = w[s.key];
            if (v <= 0) return null;
            const h = Math.max(MIN_SEG, (v / max) * plot);
            y -= h;
            return <rect key={s.key} x={x} y={y} width={bar} height={h} className={s.cls} />;
          });
          const total = TOP + plot - y;
          return (
            <g key={w.week} className="chart-col" style={delay(120 + i * 90)}>
              <g className="chart-bar">{segs}</g>
              <text x={x + bar / 2} y={TOP + plot - total - 8} textAnchor="middle" className="chart-value num">
                {formatDollars(w.statedCents)}
              </text>
              <text x={x + bar / 2} y={H - 18} textAnchor="middle" className="chart-label">
                {shortDate(w.from)} to {shortDate(w.to)}
              </text>
              {w.notLandedCents > 0 ? (
                <text x={x + bar / 2} y={H - 3} textAnchor="middle" className="chart-flag num">
                  {formatCents(w.notLandedCents)} not in
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

/** The same four weeks as rows, for phones: one stacked bar per week, scaled to the largest. */
function WeekRows({ weeks }: { weeks: readonly WeekSummary[] }) {
  const max = Math.max(1, ...weeks.map((w) => w.statedCents));
  return (
    <ul className="mt-4 flex flex-col gap-4" aria-label="What the statements say, week by week">
      {weeks.map((w) => {
        let x = 0;
        return (
          <li key={w.week}>
            <div className="flex items-baseline justify-between gap-3 text-[13px]">
              <span className="text-muted">
                {shortDate(w.from)} to {shortDate(w.to)}
              </span>
              <span className="num font-semibold">{formatDollars(w.statedCents)}</span>
            </div>
            <svg
              viewBox="0 0 100 8"
              preserveAspectRatio="none"
              className="split-bar mt-1.5 h-2.5 w-full"
              aria-hidden="true"
            >
              <rect x="0" y="0" width="100" height="8" rx="4" className="split-track" />
              {SEGMENTS.map((s) => {
                const v = w[s.key];
                if (v <= 0) return null;
                const width = Math.max(0.9, (v / max) * 100);
                const el = <rect key={s.key} x={x} y="0" width={width} height="8" className={s.cls} />;
                x += width;
                return el;
              })}
            </svg>
            {w.notLandedCents > 0 ? (
              <p className="num mt-1 text-[12px] font-semibold text-crit">{formatCents(w.notLandedCents)} not in</p>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export function Summary({ data }: { data: Reconciliation }) {
  const s = data.summary;
  return (
    <section aria-labelledby="summary-title" className="mt-8">
      <h3 id="summary-title" className="sr-only">
        Summary
      </h3>
      <div
        className="fade-up grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-line shadow-[0_0_0_1px_var(--line)] lg:grid-cols-4"
        data-testid="summary"
      >
        <Stat
          className="bg-surface p-4 sm:p-5"
          label="Gross through apps"
          value={<Money cents={s.grossCents} count />}
          note={`${data.totals.orders.toLocaleString("en-CA")} orders, before tax`}
        />
        <Stat
          className="bg-surface p-4 sm:p-5"
          label="Expected payout"
          value={<Money cents={s.expectedCents} count />}
          note={`what ${data.totals.payouts} statements say`}
        />
        <Stat
          className="bg-surface p-4 sm:p-5"
          label="Landed"
          value={<Money cents={s.landedCents} count />}
          note={
            <>
              + <span className="num">{formatCents(s.inTransitCents)}</span> still in transit
            </>
          }
        />
        <Stat
          className="bg-surface p-4 sm:p-5"
          label="Gap to chase"
          value={
            <span className="text-crit">
              <Money cents={s.gapCents} count />
            </span>
          }
          note={
            <span className="inline-flex items-center gap-1.5" data-testid="gap-share">
              <Dot tone="crit" pulse />
              <span className="num text-crit">{formatBasisPoints(s.gapBasisPoints)}</span> of gross
            </span>
          }
        />
      </div>
      <p className="mt-4 max-w-[80ch] text-[14px] leading-[1.6] text-muted">
        What the statements say equals what landed, plus what is still in transit, plus what is missing or short, to the
        cent. The gap is those last two plus commission kept on full refunds: money that left a statement or never
        reached one, and the three things a person reconciling by hand finds last.
      </p>
      <div className="card mt-6 p-4 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h4 className="text-[17px] font-bold">Week by week</h4>
          <Legend />
        </div>
        <div className="hidden md:block">
          <WeekChart weeks={data.weeks} />
        </div>
        <div className="md:hidden">
          <WeekRows weeks={data.weeks} />
        </div>
      </div>
    </section>
  );
}
