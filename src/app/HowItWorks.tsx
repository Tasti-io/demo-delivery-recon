/**
 * "How it works": the pipeline as a numbered diagram, the one rule, the guards, and the
 * plain-words account of what is matched to what and what is real on this page.
 */
import { Card } from "../ui/Card";
import { Dot } from "../ui/Chip";
import { delay, vars } from "../ui/motion";

const STEPS = [
  {
    title: "Load rows",
    text: "POS tickets, payout statements and bank deposits. Sample rows here; the POS API, the app reports and the bank feed on a real account.",
    file: "src/core/fixtures.ts",
  },
  {
    title: "Orders to tickets",
    text: "By the app's order number, which the tablet writes onto every delivery ticket.",
    file: "src/core/ledger.ts",
  },
  {
    title: "Statements to themselves",
    text: "Each statement's own orders are added up and compared with the total it prints.",
    file: "src/core/reconcile.ts",
  },
  {
    title: "Statements to deposits",
    text: "Exact amounts first, everywhere. Then what is left, by app, site and date window.",
    file: "src/core/match.ts",
  },
  {
    title: "Three findings",
    text: "Commission kept on full refunds, payouts that never landed, deposits that came in short.",
    file: "src/core/match.ts",
  },
  {
    title: "Set aside",
    text: "Anything that does not fit cleanly is listed with the reason, and counted in no total.",
    file: "src/core/reconcile.ts",
  },
] as const;

const GUARDS = [
  [
    "No model, no third party",
    "An open link costs nothing per visitor and cannot break because some other service is down.",
  ],
  [
    "Read only",
    "There is nothing to upload and nothing is stored. A test reads every file a request runs and fails on a write.",
  ],
  [
    "Checked at the door",
    "Query parameters pass a zod schema before any code sees them; a bad one gets a sentence, not a stack.",
  ],
  ["Deterministic", "Seeded sample data and an injected clock: the same day always gives the same page, to the cent."],
  [
    "Cached at the edge",
    "Five minutes for today, a day for a pinned date, so a busy link is served without running anything.",
  ],
] as const;

const SOURCE = "https://github.com/Tasti-io/demo-delivery-recon/blob/main/";

export function HowItWorks() {
  return (
    <section id="how" className="mx-auto max-w-[1180px] scroll-mt-20 px-5 pt-28" aria-labelledby="how-title">
      <p className="kicker">How it works</p>
      <h2 id="how-title" className="display mt-4 max-w-[18ch] text-[clamp(32px,4.6vw,54px)]">
        Three sources that never meet, side by side.
      </h2>
      <p className="lead mt-5 max-w-[62ch] text-[17px] leading-[1.6]">
        The point of sale knows every delivery order. Each app publishes a statement listing the orders it is paying
        for, what it deducted, and what it is sending. The bank shows what actually landed. Each of those is correct on
        its own terms, and none of them checks the others. That is the gap money falls into.
      </p>

      <ol className="pipeline mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-6" style={vars({ "--gap": "16px" })}>
        {STEPS.map((s, i) => (
          <li key={s.title} className="pipe-step card fade-up flex flex-col p-5" style={delay(i * 60)}>
            <span className="flex items-center justify-between">
              <span className="num grid size-[38px] place-items-center rounded-full bg-accent-soft text-[14px] font-semibold text-accent-text">
                {i + 1}
              </span>
              <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">code</span>
            </span>
            <h3 className="mt-4 text-[19px] font-bold">{s.title}</h3>
            <p className="mt-1.5 text-[13.5px] leading-[1.55] text-muted">{s.text}</p>
            <a
              href={`${SOURCE}${s.file}`}
              className="num mt-auto pt-4 text-[11px] break-all text-accent-text hover:underline"
            >
              {s.file}
            </a>
          </li>
        ))}
      </ol>

      <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_1.2fr]">
        <Card className="relative overflow-hidden p-7">
          <p className="kicker">The one rule</p>
          <p className="display mt-4 text-[clamp(28px,3.4vw,40px)]">
            Every dollar is a sum of rows <span className="text-accent-text">you can read.</span>
          </p>
          <p className="mt-4 text-[14.5px] leading-[1.6] text-muted">
            No model and no estimate. Every figure on the page is ordinary arithmetic over the three sources, the same
            input gives the same page every time, and each total sits above the rows it adds up. A reconciliation that
            quietly drops the rows it cannot place agrees with itself and nobody else, so those rows are listed apart.
          </p>
        </Card>
        <Card className="p-7">
          <p className="kicker">Guards</p>
          <ul className="mt-4 space-y-3">
            {GUARDS.map(([title, text]) => (
              <li key={title} className="flex gap-3 text-[14.5px] leading-[1.55]">
                <span className="mt-[7px]">
                  <Dot tone="accent" />
                </span>
                <span className="text-muted">
                  <b className="font-semibold text-fg">{title}.</b> {text}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="mt-16 grid gap-x-12 gap-y-10 md:grid-cols-2">
        <article>
          <h3 className="text-[22px] font-bold">The three findings</h3>
          <p className="mt-3 text-[15px] leading-[1.65] text-muted">
            <b className="font-semibold text-fg">Commission kept on refunded orders.</b> When an order is refunded in
            full, the restaurant gives back the whole price. If the commission stayed deducted, the restaurant paid for
            a sale it did not keep. Whether it is recoverable depends on the agreement, which is why each one is listed
            with its order number, ready to raise. <b className="font-semibold text-fg">Payouts that did not arrive:</b>{" "}
            a statement was issued and no deposit landed within the normal lag.{" "}
            <b className="font-semibold text-fg">Deposits short of their statement:</b> the money arrived, but not all
            of it.
          </p>
        </article>
        <article>
          <h3 className="text-[22px] font-bold">Why near misses are left alone</h3>
          <p className="mt-3 text-[15px] leading-[1.65] text-muted">
            A partial refund is not a finding, and neither is a refund where the commission came back. A payout two days
            old is in transit, not missing, and a deposit one cent off is a match. Calling any of those a problem would
            be crying wolf, and a page that cries wolf stops being read. The tests plant each of them and check they
            stay quiet.
          </p>
        </article>
        <article>
          <h3 className="text-[22px] font-bold">What is real here, and what is not</h3>
          <p className="mt-3 text-[15px] leading-[1.65] text-muted">
            The data is invented, for a fictional group called Harbour &amp; Co, and so are its commission rates. The
            app names are real; nothing here is a claim about what any of them charges anyone. Statements are simplified
            to subtotal, tax, commission and refunds; real ones also carry marketing fees, tax on fees and tips, which
            reconcile the same way with more columns. The matching rules, the tolerances and the arithmetic are the real
            thing.
          </p>
        </article>
        <article>
          <h3 className="text-[22px] font-bold">Where a model works, and where it does not</h3>
          <p className="mt-3 text-[15px] leading-[1.65] text-muted">
            Nowhere on this page. On a real account a model has one job, the same as in the{" "}
            <a className="font-medium text-accent-text hover:underline" href="https://invoices.tasti.io">
              invoice reader
            </a>
            : turning a statement that only exists as a PDF into rows. From the rows on, it is arithmetic. That is what{" "}
            <a className="font-medium text-accent-text hover:underline" href="https://desk.tasti.io">
              Tasti Desk
            </a>{" "}
            does every week for a group's delivery money.
          </p>
        </article>
        <article className="md:col-span-2">
          <h3 className="text-[22px] font-bold">Where to start</h3>
          <p className="mt-3 max-w-[80ch] text-[15px] leading-[1.65] text-muted">
            With one question: when did someone last tick a delivery app's payout against the bank, deposit by deposit?
            If the honest answer is &ldquo;when the total looked off&rdquo;, the small ones have been going through for
            a while. Write to{" "}
            <a
              className="font-medium text-accent-text hover:underline"
              href="mailto:yuriy@tasti.io?subject=Delivery%20reconciliation"
            >
              yuriy@tasti.io
            </a>
            . Built in Vancouver by Yuriy Romanyuk, who ran restaurant operations before building software for them,
            which is why this checks three sources against each other instead of drawing a chart of one.
          </p>
        </article>
      </div>
    </section>
  );
}
