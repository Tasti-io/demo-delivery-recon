# Delivery money

DoorDash, Uber Eats and SkipTheDishes payout statements checked against the POS and the bank, order by order. Every dollar on the page is a sum of rows you can read.

[![Live demo](https://img.shields.io/badge/live-delivery.tasti.io-0abab5)](https://delivery.tasti.io)
[![CI](https://github.com/Tasti-io/demo-delivery-recon/actions/workflows/ci.yml/badge.svg)](https://github.com/Tasti-io/demo-delivery-recon/actions/workflows/ci.yml)
[![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-3178c6)](tsconfig.json)
[![License: MIT](https://img.shields.io/badge/license-MIT-121615)](LICENSE)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/hero-dark.png">
  <img alt="Delivery money: the hero, then the three-way match of POS tickets, app statements and bank deposits for Harbour & Co" src="docs/media/hero-light.png">
</picture>

## Try it

Open **[delivery.tasti.io](https://delivery.tasti.io)**. On a first visit the page matches the three sources in front of you: orders to tickets, each statement to its own orders, statements to deposits. Then:

1. Look at **Gap to chase**: what the findings add up to, and its share of gross.
2. Pick **Missing payout** in the exceptions and read its journey: till, statement, bank.
3. Under **Trace any order, ticket or statement**, type `T49990`: a ticket the till rang up for an order no app ever paid for.

Any date can be pinned for a shareable, reproducible link: [delivery.tasti.io/?asOf=2026-12-13](https://delivery.tasti.io/?asOf=2026-12-13).

## What it proves

**The job.** Each app sends a payout statement. The POS knows what was ordered, the bank knows what arrived, and nobody puts the three side by side. Done by hand it is a spreadsheet per app per week, ticked line by line against the bank feed, so in most groups it happens only when a total looks wrong.

**The number it surfaces.** Money to chase, in three kinds a person reconciling by hand finds last, each with the order or statement number ready to raise:

1. Commission still deducted on an order refunded in full.
2. A payout statement with no deposit behind it, past the normal banking lag.
3. A deposit that arrived, but for less than its statement says.

**Why it matters, as arithmetic.** At $40,000 a month through the apps, a 1% gap is $400 a month, or $4,800 a year. The sample's gap is 2.18% of gross, which at the same $40,000 would be $872 a month. Those are figures on a stated assumption, not a measurement of anyone.

**What it will not do.** Cry wolf. A partial refund, a refund where the commission came back, a payout still inside the lag and a deposit one cent off are all left alone, and the tests plant each one to prove it. Anything that does not fit cleanly is listed apart and counted in no total.

| Overview, light                                   | Overview, dark                                  | Phone                                              |
| ------------------------------------------------- | ----------------------------------------------- | -------------------------------------------------- |
| ![Overview, light](docs/media/overview-light.png) | ![Overview, dark](docs/media/overview-dark.png) | ![The tool at 375 px](docs/media/mobile-light.png) |

<details>
<summary>The exceptions with one journey open, the apps, the matching in progress, and "How it works"</summary>

![Exceptions: a filterable list, each explained in words, beside one statement's journey from the till to the bank](docs/media/exceptions-light.png)

![By app: landed of stated, a split bar, and every column](docs/media/apps-light.png)

![The matching sequence, caught while statements are matched to deposits](docs/media/matching-light.png)

![How it works: a numbered pipeline, the one rule, the guards](docs/media/how-it-works-light.png)

![Exceptions, dark](docs/media/exceptions-dark.png)

</details>

## Architecture

```mermaid
flowchart LR
  page["Page<br/>src/app"] -- "GET ?asOf" --> fn["api/recon.ts"]
  page -- "GET ?id" --> tr["api/trace.ts"]
  fn --> zod{"zod<br/>query schema"}
  tr --> zod
  zod -- "bad input" --> err["400 + one sentence"]
  zod --> load["fixtures.ts<br/>seeded rows for asOf"]
  load --> ledger["ledger.ts<br/>index once, match deposits"]
  ledger --> rec["reconcile.ts<br/>findings, set aside, sums"]
  ledger --> trace["trace.ts<br/>till, statement, bank"]
  rec --> res["JSON, integer cents<br/>cached at the edge"]
  trace --> res
  res --> check{"zod<br/>response schema"}
  check --> draw["Draw: no arithmetic"]
```

```mermaid
sequenceDiagram
  autonumber
  actor V as Visitor
  participant P as Page (React)
  participant F as /api/recon
  participant C as Core (src/core)
  V->>P: Open delivery.tasti.io
  P->>F: GET /api/recon
  F->>F: zod check of the query, today from the injected clock
  F->>C: load({ asOf }) then reconcile()
  C->>C: Orders to tickets, by app order number
  C->>C: Each statement to its own orders
  C->>C: Statements to deposits: exact first, then app, site, date window
  C-->>F: Findings, set aside, sums, exceptions with traces
  F-->>P: 200 JSON
  P->>P: zod check, then play the matching once
  P-->>V: Gap to chase, by app, exceptions, journeys
  V->>P: Trace T49990
  P->>F: GET /api/trace?id=T49990
  F-->>P: Till found, statement none, bank none
```

Every statement ends in exactly one of four states at the bank:

```mermaid
stateDiagram-v2
  direction LR
  [*] --> Issued: statement printed
  Issued --> Matched: deposit within 1 cent,<br/>same app and site, 0 to 6 days later
  Issued --> Short: nearest leftover deposit<br/>in the window, amount differs
  Issued --> InTransit: no deposit yet,<br/>within the 4 day lag
  InTransit --> Missing: still nothing<br/>past the 4 day lag
  Matched --> [*]: landed
  Short --> [*]: finding: the difference
  Missing --> [*]: finding: the whole statement
```

Statements say = landed + in transit + missing + short, to the cent, for every app and every week. A test holds the code to it. More in [docs/architecture.md](docs/architecture.md).

## The one rule

**Every dollar on the page is a sum of rows you can read. No model, no estimate.**

`src/core` is ordinary arithmetic and exact matching over three sources: POS tickets, payout statements and bank deposits. The page never adds anything up; even the total under a filtered list is the server's. On a real account a model would have one job, turning a statement that only exists as a PDF into rows, as in the [invoice reader](https://invoices.tasti.io). From the rows on, it is arithmetic.

## Guards

1. **No model and no third party** in the request path. An open link costs nothing per visitor and cannot break because some other service is down.
2. **Read only.** Nothing is uploaded or stored. A test reads every file a request runs and fails on file writes, storage clients, network calls or unseeded randomness.
3. **Checked at the door.** `asOf` must be a real date between 2024 and 2099; a trace id is letters, digits and dashes, at most 40 characters. A bad request gets a 400 and one sentence, never a stack.
4. **Deterministic.** Seeded sample data and an injected clock: the same day always gives the same page.
5. **Cached at the edge.** Five minutes for today, a day for a pinned date.

## Decisions

<details>
<summary><b>Integer cents, over dollars as floats</b></summary>

We chose integer cents for every amount from the moment a row exists, over dollars, because a reconciliation is a chain of sums compared for equality, and `0.1 + 0.2` is not `0.3`. `assertCents()` throws on any non-integer while the sample is built, the response schema rejects a float where cents belong, and a test walks the whole result and fails on any `*Cents` field that is not a safe integer. Percentages are basis points, an integer ratio of two integer sums.
</details>

<details>
<summary><b>The app's order number as the join key, over amount and time</b></summary>

We chose to join orders to tickets by the order number the tablet writes onto each delivery ticket, over fuzzy matching on amount and time, because two $42.50 orders ten minutes apart are common and a wrong pairing is invisible. Where the key is missing the row goes to the set-aside list, which is how the two orders never rung up and the one ticket on no statement are found.
</details>

<details>
<summary><b>Exact deposits first across everything, then the nearest leftover</b></summary>

We chose two passes, over pairing each statement with its nearest deposit, because a short deposit could otherwise take the deposit that belongs to the statement next to it and turn one problem into two wrong ones. Pass one claims every deposit within one cent, for the same app and site, 0 to 6 days after issue. Pass two pairs what is left by date and states the difference. A test plants exactly that collision.
</details>

<details>
<summary><b>Each statement checked against its own orders, not only against the bank</b></summary>

We chose to add up every statement's own orders and compare them with the total it prints, because the bank pays what the statement says. A statement that is wrong about its own orders reconciles perfectly with the bank and is never caught there. The sample plants one, $12.00 over.
</details>

<details>
<summary><b>Exceptions explained in words, over codes</b></summary>

We chose a full sentence per finding ("Statement UBP-HAR-20261201 says $2,188.43. Deposit BNK-88113 on Dec 7 brought $2,151.03, $37.40 short."), over a status code and a number, because the person who acts on it is a bookkeeper writing to an app's support, and the sentence is what they paste. The sentence is built in the core from the same rows as the number, so it cannot disagree with it.
</details>

<details>
<summary><b>A visible set-aside list, over quiet best guesses</b></summary>

We chose to list every row that does not fit cleanly, and count it in no total, over folding it into a finding or dropping it. A reconciliation that quietly drops the rows it cannot place agrees with itself and nobody else.
</details>

<details>
<summary><b>The tunables in one object, over constants in the code</b></summary>

We chose to put the banking lag (4 days), the match window (6 days) and the tolerance (1 cent) in one `RULES` object that the matcher takes as a parameter, over literals in the code, so they are arguable instead of buried, and a test can show what changes when one moves.
</details>

<details>
<summary><b>Harbour & Co from harbour-data, terms kept local</b></summary>

We chose to take the sites and each app's label and commission rate from the shared harbour-data, over a private copy, so the commission on this page is the commission the menu-pricing demo uses. Payment days and bank descriptors stay here because no other demo needs them. A test proves the v2 port reproduces the v1 output row for row, so the move changed no number.
</details>

<details>
<summary><b>Vite and Vercel Functions, over Next.js</b></summary>

We chose a static Vite build plus two `api/*.ts` functions with Web `Request`/`Response`, over a framework, because the page needs no server rendering and each function is a single handler. `dev/vite-api.ts` serves the same handlers in-process during `npm run dev` and `vite preview`.
</details>

## Run it locally

Node 22 or newer. No keys, no environment variables.

```bash
npm ci
npm run dev        # http://localhost:3040, page and /api/* together
```

To refresh the vendored data after a change in harbour-data: `npm run harbour:sync` (and `npm run harbour:check` to verify).

## Tests

```bash
npm run typecheck  # tsc, strict + noUncheckedIndexedAccess
npm run lint       # Biome
npm test           # Vitest: 141 tests in 7 files, no network, no key
npm run e2e        # builds, then Playwright: 9 smoke tests x desktop 1440 px and phone 375 px
npm run media      # re-captures docs/media and public/og.png from the running app
```

What is covered:

- **Matching rules** (`src/core/match.test.ts`): tables of near misses and real problems for both rules: ten refund cases (partial, subtotal only, reversed, over-reversed, goodwill credit, one cent reversed) and sixteen deposit cases (same day, window edges, one cent either way, other app, other site, before issue, lag boundary), plus the neighbour collision, nearest-first, one deposit per payout and an adjustable tolerance.
- **Reconciliation** (`src/core/reconcile.test.ts`): the sample finds exactly what was planted and nothing else; every total is the sum of its rows; statements say = landed + in transit + missing + short for the whole, every app and every week; determinism across dates including a leap day; every money field is a safe integer; a hand-built three-row world; and the v2 port matches the v1 JavaScript output (`src/core/testdata/v1-2026-10-06.json`) row for row and word for word.
- **Traces** (`src/core/trace.test.ts`): eleven journeys, from a clean order to the missing payout, with the state of each step and the verdict's tone.
- **Purity and words** (`src/core/purity.test.ts`): the dependency rule, no clock or network in the core, `.js` specifiers in function code, no model, storage or unseeded randomness in the request path, no em dashes anywhere a visitor reads.
- **Money and dates** (`src/core/money.test.ts`), **schemas** (`src/app/api.test.ts`: the page's zod schemas accept exactly what the server sends and reject a float).
- **Endpoints** (`api/recon.test.ts`): pinned and live dates, cache headers, every bad input answered with a 400 or 404 sentence, and each exception's attached trace equal to what `/api/trace` returns.
- **End to end** (`e2e/smoke.spec.ts`): against the built app at 1440 and 375 px, the planted findings render, filters narrow the list, each exception's journey opens, ids can be traced, the matching plays once and replays, the theme persists, nothing overflows.

## Project layout

```
src/
  core/        pure domain: fixtures, ledger, match, reconcile, trace, money, dates (+ tests)
  harbour/     vendored Harbour & Co data (node ../harbour-data/sync.mjs .), never edited here
  ui/          tokens.css (vendored), fonts, Frame, Button, Card, Chip/Dot, Money, Logo, icons
  app/         Recon, Matching, Summary, Apps, Exceptions, Journey, Aside, HowItWorks, api client
api/           recon.ts, trace.ts: Vercel functions (+ tests)
server/        http.ts: the query schema, the clock, JSON responses
dev/           vite-api.ts: serves api/*.ts in-process for dev and preview
e2e/           Playwright smoke test and media capture
docs/          architecture.md, media/
```

---

Part of the [Tasti.io demos](https://demo.tasti.io). The data is the fictional Harbour & Co from [harbour-data](https://github.com/Tasti-io/harbour-data); the product these demos come from is [Tasti Desk](https://desk.tasti.io). The app names are real companies; the data and the commission rates are invented, and nothing here is a claim about what any app charges anyone. Harbour & Co is invented. The machinery is not.
