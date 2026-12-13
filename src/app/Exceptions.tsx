/**
 * The exceptions: every finding in one list, filterable by kind, each explained in words
 * with the exact cents. Selecting one shows its journey across the three sources; any
 * other order, ticket or statement can be traced by number.
 */
import { type FormEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { shortDate } from "../core/dates.js";
import { formatCents } from "../core/money.js";
import type { Exception, ExceptionKind, Reconciliation, Trace } from "../core/types.js";
import { Button } from "../ui/Button";
import { Dot } from "../ui/Chip";
import { SearchIcon } from "../ui/icons";
import { delay } from "../ui/motion";
import { Skeleton } from "../ui/Skeleton";
import { fetchTrace } from "./api";
import { Journey } from "./Journey";

type Filter = "all" | ExceptionKind;

export const KIND_LABEL: Record<ExceptionKind, string> = {
  "refund-commission": "Refund commission",
  "missing-payout": "Missing payout",
  "short-deposit": "Short deposit",
};

const FILTERS: Filter[] = ["all", "missing-payout", "short-deposit", "refund-commission"];

type Selection = { from: "list"; id: string } | { from: "search"; trace: Trace };
type Search = { state: "idle" } | { state: "loading"; id: string } | { state: "error"; message: string };

function Row({ e, selected, onSelect }: { e: Exception; selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className="exception-row group flex w-full gap-3 rounded-xl px-3 py-3.5 text-left transition-colors hover:bg-surface-2 sm:px-4"
      data-selected={selected}
    >
      <span className="mt-[7px]">
        <Dot tone={e.tone} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-3">
          <span className="text-[15px] font-semibold">{e.title}</span>
          <span className={`num shrink-0 text-[15px] font-semibold ${e.tone === "crit" ? "text-crit" : "text-warn"}`}>
            {formatCents(e.amountCents)}
          </span>
        </span>
        <span className="mt-0.5 block text-[12.5px] text-muted">
          {e.channelLabel} · {e.site} · <span className="num">{e.ref}</span> · {shortDate(e.date)}
        </span>
        <span className={`mt-1.5 text-[13.5px] leading-[1.55] text-muted ${selected ? "block" : "line-clamp-2"}`}>
          {e.explanation}
        </span>
      </span>
    </button>
  );
}

function TraceSearch({ examples, onFound }: { examples: Reconciliation["examples"]; onFound: (t: Trace) => void }) {
  const [value, setValue] = useState("");
  const [search, setSearch] = useState<Search>({ state: "idle" });
  const ctrl = useRef<AbortController | null>(null);
  const inputId = useId();

  const run = (id: string) => {
    const clean = id.trim();
    if (!clean) return;
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setSearch({ state: "loading", id: clean });
    fetchTrace(clean, c.signal)
      .then((t) => {
        setSearch({ state: "idle" });
        onFound(t);
      })
      .catch((err: unknown) => {
        if (c.signal.aborted) return;
        setSearch({ state: "error", message: err instanceof Error ? err.message : "That could not be traced." });
      });
  };
  useEffect(() => () => ctrl.current?.abort(), []);

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    run(value);
  };

  return (
    <div className="mt-6 border-t border-line pt-5">
      <form onSubmit={submit} className="flex flex-col gap-2" data-testid="trace-form">
        <label htmlFor={inputId} className="text-[13px] font-semibold">
          Trace any order, ticket or statement
        </label>
        <div className="flex gap-2">
          <span className="relative min-w-0 flex-1">
            <SearchIcon size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
            <input
              id={inputId}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="DO-700007, T49990, SKP-LON-..."
              autoComplete="off"
              spellCheck={false}
              maxLength={40}
              className="num h-10 w-full rounded-xl bg-surface pr-3 pl-9 text-[14px] shadow-[0_0_0_1px_var(--line)] outline-none transition-shadow placeholder:text-muted focus:shadow-[0_0_0_2px_var(--accent)]"
            />
          </span>
          <Button type="submit" variant="primary" disabled={search.state === "loading"}>
            Trace
          </Button>
        </div>
      </form>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {examples.map((x) => (
          <button
            key={x.id}
            type="button"
            onClick={() => {
              setValue(x.id);
              run(x.id);
            }}
            className="rounded-full bg-chip px-2.5 py-1 text-[12px] font-medium text-chip-fg transition-colors hover:bg-accent-soft hover:text-accent-text"
          >
            {x.label}
          </button>
        ))}
      </div>
      <p className="mt-2 min-h-[20px] text-[13px]" role="status" data-testid="trace-status">
        {search.state === "loading" ? <span className="shimmer">Tracing {search.id}</span> : null}
        {search.state === "error" ? <span className="text-crit">{search.message}</span> : null}
      </p>
    </div>
  );
}

export function Exceptions({ data }: { data: Reconciliation }) {
  const [filter, setFilter] = useState<Filter>("all");
  const first = data.exceptions[0];
  const [selection, setSelection] = useState<Selection | null>(first ? { from: "list", id: first.id } : null);
  const panel = useRef<HTMLDivElement>(null);

  const shown = useMemo(
    () => data.exceptions.filter((e) => filter === "all" || e.kind === filter),
    [data.exceptions, filter],
  );
  const count = (f: Filter) =>
    f === "all" ? data.exceptions.length : data.exceptions.filter((e) => e.kind === f).length;
  const selectedId = selection?.from === "list" ? selection.id : null;
  const trace =
    selection?.from === "search" ? selection.trace : (data.exceptions.find((e) => e.id === selectedId)?.trace ?? null);

  // The server's totals, not a sum taken here: the page does no arithmetic.
  const f = data.findings;
  const total = {
    all: data.totals.toLookAtCents,
    "refund-commission": f.refundedCommission.totalCents,
    "missing-payout": f.missingPayouts.totalCents,
    "short-deposit": f.shortDeposits.totalCents,
  }[filter];

  return (
    <section aria-labelledby="exceptions-title" className="mt-10" id="exceptions">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="exceptions-title" className="text-[22px] font-bold">
          Exceptions, {data.exceptions.length}
        </h3>
        <p className="text-[13px] text-muted">each with the rows behind it; select one to trace it</p>
      </div>

      <fieldset className="mt-4 flex flex-wrap gap-1.5" aria-label="Show exceptions of kind">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
            className="filter-chip inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium"
          >
            {f === "all" ? "All" : KIND_LABEL[f]}
            <span className="num text-[12px] opacity-70">{count(f)}</span>
          </button>
        ))}
      </fieldset>

      <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="card overflow-hidden p-1.5 sm:p-2">
          <ul data-testid="exceptions" className="divide-y divide-line">
            {shown.map((e, i) => (
              <li key={e.id} className="fade-up py-0.5" style={delay(i * 35)} data-kind={e.kind}>
                <Row
                  e={e}
                  selected={selectedId === e.id}
                  onSelect={() => {
                    setSelection({ from: "list", id: e.id });
                    if (window.matchMedia("(max-width: 1023px)").matches) {
                      requestAnimationFrame(() => panel.current?.scrollIntoView({ block: "start" }));
                    }
                  }}
                />
              </li>
            ))}
          </ul>
          <p className="flex items-baseline justify-between gap-3 border-t border-line px-3 pt-3 pb-2 text-[13.5px] sm:px-4">
            <span className="text-muted">{shown.length} shown, the sum of the rows above</span>
            <span className="num font-semibold" data-testid="exceptions-total">
              {formatCents(total)}
            </span>
          </p>
        </div>

        <div ref={panel} className="scroll-mt-20">
          <div className="card p-5 lg:sticky lg:top-20">
            {trace ? (
              <Journey key={trace.id} trace={trace} />
            ) : (
              <div aria-hidden="true" className="flex flex-col gap-3">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-6 w-48" />
                <Skeleton className="h-24 w-full" />
              </div>
            )}
            <TraceSearch examples={data.examples} onFound={(t) => setSelection({ from: "search", trace: t })} />
          </div>
        </div>
      </div>
    </section>
  );
}
