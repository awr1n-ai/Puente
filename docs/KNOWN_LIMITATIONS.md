# Puente — Known Limitations

Every item here was confirmed by reading the actual code or test output
during this audit (Task 11), not carried forward from memory of earlier
tasks. Where a limitation is by design rather than a gap, that's stated
explicitly — conflating the two would either make the project look more
broken than it is, or hide a real gap as if it were intentional.

## Contract-level

### `quote_local` is permanently unavailable on this deployment — by design

No price oracle is configured anywhere in this deployment. Every call to
`quote_local` fails closed with `#15 MissingOraclePrice`. This is not a bug
to "finish" with more time on the current scope — it needs a real decision
and real integration work: the Reflector oracle's contract address, its
per-currency feed IDs, confirmation of its price-decimals convention (the
contract's conversion logic assumes "local smallest-units per whole USDC," a
documented but **unverified** placeholder), and a staleness-threshold
decision (currently a placeholder 300 seconds).
**No exchange rate is invented anywhere in this codebase** — the UI shows
this as an explicit "unavailable" state with the real contract error code,
never a substituted number.

### A bucket created with no expiry can never be reclaimed

Specified, tested contract behavior, not a bug. If the recipient never
spends it, the funds inside are permanently unrecoverable by anyone. The UI
surfaces a warning on bucket creation when no expiry is set, but does not
block it — that's a product decision each sender makes, not something the
software should silently override.

### `daily_limit: 0` makes a bucket permanently unspendable

If combined with no expiry, the funds are also unreclaimable. Specified
behavior; the UI warns but does not block.

### Fixed-window daily limit allows a double-spend burst across the window

boundary
Spending the full daily limit at `t=86399` and again at `t=86400` is allowed
by the fixed-window design — the overall bucket allocation still bounds the
total, so funds cannot exceed what was escrowed, but the daily limit itself
can be burst past at a window edge.

## Approval flow

### ApprovalRequired has no on-chain request discovery — by design

The contract provides no getter that lists pending spend requests. The
recipient must communicate the request ID to the sender out-of-band (shown
prominently and made copyable in the UI specifically so this hand-off is as
painless as a manual process can be). This is not a missing feature the UI
is working around with a fake getter — there genuinely is no such getter in
the contract, and the UI does not pretend otherwise.

## Frontend / integration

### Wallet-signed transaction execution is unverified in a real browser

Every step up to producing the unsigned transaction has been verified
against the live contract: address validation, amount conversion, bucket
construction, simulation, the contract's own error responses. The actual
Freighter `signTransaction` → `/api/contract/submit` → network-confirmation
path, performed by a human clicking through a real browser extension, has
not been exercised end-to-end in any environment this project's automated
work has run in. Treat it as implemented-but-unrehearsed, not as proven.

### The mobile and desktop layout has not been visually inspected

Every verification of the frontend in this project's history has been
either a `tsc`/test-runner pass or a server-rendered HTTP fetch check (status
code, absence of an error marker). No agent working on this project has
opened these pages in an actual rendered browser at any viewport width.
Responsive behavior is unverified, not confirmed-working.

### A handful of legacy, non-PurposeVault integrations remain, in varying states

These predate the bucket-based PurposeVault contract and are unrelated to
the on-chain remittance flow this project's differentiator rests on:

- **Trustless Work milestone escrow** (`/api/escrow`, `/dashboard/escrow`)
  — a real integration against the Trustless Work Testnet API, independent
  of PurposeVault. Functional on its own terms, but not part of the
  purpose-based-bucket story.
- **Gaian FX quoting** (`/api/gaian`) — sandbox/fallback FX quoting, not a
  real settlement rail.
- **The global "Approvals" dashboard page** (`/dashboard/approvals`) does
  not and cannot show a live cross-bridge list of pending requests, because
  no such on-chain getter exists (see above). As of this audit, that page's
  copy was corrected to say so explicitly and point to the real,
  per-bridge location of the ApprovalRequired flow — it previously, and
  incorrectly, told users the feature needed backend work that had, in
  fact, already been built elsewhere.
- **`server/src/routes/health.js`** is an empty, unused file; the real
  `GET /api/health` is defined inline in `server/src/index.js`. Harmless,
  but dead code.

## Repository / submission-process

### ~~`origin/main` does not contain this project's real work~~ — RESOLVED

This was true as of an earlier audit pass. It no longer is:
`integration/reconciled` was merged into `main` via
[PR #3](https://github.com/awr1n-ai/Puente/pull/3), reconciled with the
independent frontend redesign (PR #2). `main` now contains the PurposeVault
contract, the backend's `/api/contract` integration, the frontend's
on-chain wiring, and this documentation — verified directly against the
GitHub API. See
[`SUBMISSION_CHECKLIST.md`](SUBMISSION_CHECKLIST.md#resolved--the-main-branch-gap-previously-flagged-here)
for the verification detail.

### Submission status on stellarpassport.xyz is unverified

No evidence of a completed submission was found inside this repository.
See `SUBMISSION_CHECKLIST.md` for what could and could not be confirmed.

## What is _not_ a limitation (confirmed working, stated here to avoid

under-claiming)

- The deployed WASM hash has been independently reproduced from committed
  source — this is not "trust us," it's checkable.
- The bridge-linking endpoint decodes real transaction envelopes and
  verifies the invoked contract and function before trusting any hash —
  this closed a real, previously-exploitable gap (a `request_spend`
  transaction's return value could otherwise have been accepted as a
  bridge ID) and is covered by regression tests.
- The server boots and `/api/contract` works correctly with zero Supabase
  configuration; Supabase-dependent routes fail with an explicit `503`,
  never a silent no-op.
- The proxy's API key, the backend's internal URL, and Supabase credentials
  are all confirmed absent from the production browser bundle.
