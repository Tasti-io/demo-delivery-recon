/**
 * The tool: load the reconciliation, play the matching sequence once, then lay out the
 * summary, the apps, the exceptions with their journeys, and the rows set aside.
 *
 * No arithmetic happens here or below beyond formatting and the size of a bar: every
 * figure is the server's, computed in src/core, so what the visitor sees is what the
 * tests checked.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { shortDate } from "../core/dates.js";
import type { Reconciliation } from "../core/types.js";
import { Button } from "../ui/Button";
import { Chip, Dot } from "../ui/Chip";
import { ReplayIcon } from "../ui/icons";
import { delay } from "../ui/motion";
import { Skeleton } from "../ui/Skeleton";
import { prefersReducedMotion } from "../ui/use-count-up";
import { Apps } from "./Apps";
import { Aside } from "./Aside";
import { fetchRecon } from "./api";
import { Exceptions } from "./Exceptions";
import { Matching, type Phase } from "./Matching";
import { Summary } from "./Summary";

type Load = { state: "loading" } | { state: "ready"; data: Reconciliation } | { state: "error"; message: string };

const STEP_MS = 950;
const SEEN = "tasti-delivery-matched";

function alreadySeen(): boolean {
  try {
    return sessionStorage.getItem(SEEN) === "1";
  } catch {
    return false;
  }
}

export function Recon() {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [phase, setPhase] = useState<Phase>(0);
  const [attempt, setAttempt] = useState(0);
  const timers = useRef<number[]>([]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` is how "Try again" re-runs the fetch.
  useEffect(() => {
    const ctrl = new AbortController();
    setLoad({ state: "loading" });
    fetchRecon(ctrl.signal)
      .then((data) => setLoad({ state: "ready", data }))
      .catch((err: unknown) => {
        if (ctrl.signal.aborted) return;
        setLoad({ state: "error", message: err instanceof Error ? err.message : "the reconciliation could not load" });
      });
    return () => ctrl.abort();
  }, [attempt]);

  const play = useCallback((force: boolean) => {
    for (const t of timers.current) clearTimeout(t);
    timers.current = [];
    if (!force && (prefersReducedMotion() || alreadySeen())) {
      setPhase(4);
      return;
    }
    setPhase(1);
    for (const p of [2, 3, 4] as const) {
      timers.current.push(window.setTimeout(() => setPhase(p), STEP_MS * (p - 1)));
    }
    try {
      sessionStorage.setItem(SEEN, "1");
    } catch {}
  }, []);

  const ready = load.state === "ready";
  useEffect(() => {
    if (ready) play(false);
  }, [ready, play]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  if (load.state === "error") {
    return (
      <div role="alert" className="flex flex-col items-start gap-4 py-10">
        <p className="flex items-center gap-2 text-[15px]">
          <Dot tone="crit" /> The reconciliation could not load: {load.message}.
        </p>
        <Button variant="primary" onClick={() => setAttempt((n) => n + 1)}>
          Try again
        </Button>
      </div>
    );
  }

  const data = ready ? load.data : null;
  const done = phase === 4 && data !== null;

  return (
    <div data-testid="recon" data-phase={phase} aria-busy={!done}>
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h2 className="text-[clamp(24px,3vw,32px)] font-bold leading-tight">
            {data ? `${data.group}, ${data.sites.length} sites, three apps` : "Harbour & Co, 2 sites, three apps"}
          </h2>
          <p className="num mt-1.5 text-[13px] text-muted">
            {data ? (
              `${shortDate(data.periodFrom)} to ${shortDate(data.periodTo)} · as of ${shortDate(data.asOf)}`
            ) : (
              <Skeleton className="h-4 w-56" />
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Chip>
            <Dot tone="accent" /> Sample data
          </Chip>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => play(true)}
            disabled={!data}
            aria-label="Replay the matching"
          >
            <ReplayIcon size={15} /> Replay
          </Button>
        </div>
      </header>

      <div className="mt-5 flex gap-3 rounded-xl bg-surface-2 px-4 py-3 text-[14px] leading-[1.55] text-muted">
        <span className="mt-[7px]">
          <Dot tone="accent" />
        </span>
        <p>
          <b className="font-semibold text-fg">About these numbers.</b> Sample data for a fictional group, invented to
          look like four ordinary weeks, with a handful of problems planted on purpose. It is not a measurement of any
          restaurant and not a claim about any app: a payout that is late or short usually has a mundane cause, such as
          a hold, a reserve or a bank batching two days into one. The point is that somebody notices, the same week.
        </p>
      </div>

      <Matching data={data} phase={phase} />

      {done ? (
        <div className="fade-up" style={delay(40)}>
          <Summary data={data} />
          <Apps data={data} />
          <Exceptions data={data} />
          <Aside data={data} />
        </div>
      ) : (
        <ResultsSkeleton />
      )}
    </div>
  );
}

/** Placeholders in the shape of what is coming: a strip of four figures, three app cards, a list. */
function ResultsSkeleton() {
  return (
    <div aria-hidden="true" className="mt-8">
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-line shadow-[0_0_0_1px_var(--line)] lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex flex-col gap-2 bg-surface p-4 sm:p-5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-7 w-32" />
            <Skeleton className="h-3 w-20" />
          </div>
        ))}
      </div>
      <div className="mt-8 grid gap-4 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="card flex flex-col gap-3 p-5">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-2.5 w-full" />
            <Skeleton className="h-3 w-3/4" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        ))}
      </div>
      <div className="card mt-8 flex flex-col gap-4 p-5">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-4">
            <Skeleton className="size-2 rounded-full" />
            <Skeleton className="h-4 flex-1" />
            <Skeleton className="h-4 w-16" />
          </div>
        ))}
      </div>
    </div>
  );
}
