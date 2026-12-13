# Architecture

Delivery money is a static React page and two Vercel functions. The page draws; the
functions answer; a pure core does every piece of arithmetic in between.

## The dependency rule

```
src/app  ──┐
           ├──> src/core   (pure: no I/O, no clock, no network, no env)
api/     ──┤        └──> src/harbour  (vendored Harbour & Co data, never edited here)
           └──> server/    (the clock, the query schema, JSON responses)
```

- `src/core` imports nothing but its own files and `src/harbour`. A test
  (`src/core/purity.test.ts`) reads every core file and fails on any other import, on
  `Date.now`, `new Date()`, `Math.random`, `fetch` or `process.env`.
- `server/http.ts` holds what only the functions need: the `asOf` schema, `today(now)`,
  JSON and cache headers.
- `api/recon.ts` and `api/trace.ts` are each `createHandler({ now })` plus an exported
  `GET`. The clock is injected, so tests pin the date.
- `src/app` validates every response with zod (`src/app/api.ts`) and only formats it. The
  page does no arithmetic except the size of a bar.

## The core, file by file

| File           | What it does                                                                                      |
| -------------- | ------------------------------------------------------------------------------------------------- |
| `types.ts`     | The three sources (`AppOrder`, `PosTicket`, `Payout`, `Deposit`) and the result shapes.           |
| `fixtures.ts`  | Four weeks of seeded sample rows for the two Harbour & Co rooms on the apps, problems planted.    |
| `ledger.ts`    | Indexes the sources once: orders, tickets, statements, each statement's own net, deposit matches. |
| `match.ts`     | `RULES`, `refundedCommission()`, `matchDeposits()`: the three findings' rules.                    |
| `reconcile.ts` | Findings, the set-aside list, per-app and per-week sums, the summary, the exceptions list.        |
| `trace.ts`     | One order's, ticket's or statement's journey: till, statement, bank, with a verdict in words.     |
| `money.ts`     | Integer cents, sums, basis points, formatting.                                                    |
| `dates.ts`     | ISO dates and whole-day arithmetic in UTC, with no clock.                                         |

## One request

1. The page calls `GET /api/recon` (with `?asOf=` if the address pins a date).
2. The function checks the query with zod, takes today from the injected clock, and builds
   the sample sources with `load({ asOf })`.
3. `reconcile()` builds the ledger, matches orders to tickets by the app's order number,
   adds each statement's own orders up against its printed total, then matches statements to
   deposits: exact amounts first across everything, then whatever is left by app, site and
   a date window, nearest first.
4. The three findings, the set-aside rows and every sum come back as one JSON document, each
   exception with its trace attached. Cached at the edge for five minutes (a day if pinned).
5. The page checks the shape, plays the matching sequence on a first visit, and draws.
6. "Trace any order" calls `GET /api/trace?id=...`, which runs the same `load` and `trace()`.
   A test checks that the trace attached to each exception is byte for byte what this
   endpoint returns.

## Local development

`dev/vite-api.ts` is a small Vite plugin that serves `api/*.ts` in-process for both `vite`
(dev) and `vite preview` (the built app the end-to-end test runs against). It turns the Node
request into a Web `Request`, calls the exported `GET`, and streams the Web `Response` back,
the same contract Vercel uses. No `vercel dev`, no second port.

## Import specifiers

Code that runs inside a function (`api/`, `server/`, `src/core/`, `src/harbour/`) imports
with a `.js` extension, which TypeScript maps to `.ts` and which still resolves after Vercel
compiles each file to ESM on its own. Browser-only code (`src/app/`, `src/ui/`) is bundled by
Vite and imports without extensions.

## Harbour & Co data

`src/harbour/` and `src/ui/tokens.css` are written by `node ../harbour-data/sync.mjs .` and
never edited here. The sites (Harbour Street and Lonsdale, the two rooms with `onApps`) and
each app's label and commission rate come from there; payment terms and bank descriptors are
local to this demo. CI checks out `Tasti-io/harbour-data` and runs `sync.mjs . --check`.
