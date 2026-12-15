# Puente

**Purpose-Bound Cross-Border Remittances & Milestone Escrow on Stellar**

Puente turns cross-border remittances into programmable, milestone-locked
disbursements on Stellar — combining a Soroban smart contract
(`PurposeVault`), Trustless Work milestone escrows, Gaian FX quoting/on-off-ramp
rails, and a unified Supabase transaction ledger. Built for the Stellar
"Build Your Bridge" hackathon (team DUNE DEV).

## Status (as of this integration merge)

- **Backend (`/server`)** — implemented and deployed. A working Express API
  (health, wallet relayer, Trustless Work escrow, Supabase-backed bridge
  records, Gaian QR quote/order) is live at
  https://puente-production-795b5cac.up.railway.app. See `server/API.md`
  for the endpoint reference.
- **Frontend (`/web`)** — implemented, not yet deployed. A Next.js app
  (dashboard, bridge/escrow views, Freighter wallet integration) exists but
  currently talks to its own local type definitions (`web/src/types`)
  rather than `@puente/shared`, and does not yet call the backend's live
  API end-to-end.
- **Contract (`/contracts/purpose-vault`)** — scaffold only. No storage, no
  logic, no deployment. The 8-function interface (`create_bridge`, `spend`,
  `request_spend`, `approve_spend`, `set_allowlist`, `reclaim`,
  `get_bridge`, `quote_local`) is the approved target but none of it exists
  in code or on testnet yet.
- **Shared types/config (`/packages/shared`)** — placeholders only
  (`export type Bucket = unknown`, `PURPOSE_VAULT_CONTRACT_ID = undefined`,
  etc). Neither the frontend nor backend currently import from this
  package; it's reserved for once the contract is real.
- **Bindings (`/packages/bindings`)** — placeholder only (`export {}`).
  Cannot be generated until the contract is compiled and deployed.

This README was reconciled on `integration/reconciled` from three previously
separate branches (`backend`, `frontend`, `contracts-tech`) that had no
common history prior to this merge, so **no contract logic, deployment, or
test suite was added by this merge**; only the repository structure was
combined.

## Architecture Overview

- **Smart Contract:** Rust / Soroban (`PurposeVault`) — scaffold only
- **Backend & Integrations:** Node.js, Express, `@stellar/stellar-sdk`, deployed on Railway
- **Database:** Supabase (`bridges`, `escrows`, `transactions`)
- **Frontend:** Next.js, TypeScript, Freighter Wallet

## Key Backend Endpoints

- `GET /api/health` — Live service health check
- `POST /api/escrow/create` — Create Trustless Work milestone escrow (`x-api-key` required)
- `POST /api/bridge/create` & `GET /api/bridge/:id` — Record and query bridge intents (`x-api-key` required on create)
- `POST /api/gaian/quote` & `POST /api/gaian/order` — INR/USDC FX quotes and orders
- `GET /api/transactions` — Unified ledger across escrow, bridge, and Gaian rails
- `GET /api/wallet/relayer-info` — Relayer public key & network configuration (`POST /api/wallet/relay` disabled by default, returns 503)

## Quick Start & Live Verification

```bash
cd server && npm install && cp .env.example .env && npm start
PUENTE_API_KEY=<your_api_key> node server/scripts/demo-check.js
```

`/server` still installs with `npm` (see "Package manager" below) — this is
intentional for now, not an oversight.

## Structure

```
contracts/purpose-vault/   Soroban contract crate (Aryan) — scaffold only, no logic yet
packages/bindings/         Generated TS bindings (Aryan) — placeholder only
packages/shared/           Shared types.ts + config.ts (Aryan-approved edits) — placeholders only
web/                        Frontend (Ankit) — implemented, not yet wired to the live backend or contract
server/                     Backend (Ayush) — implemented and deployed to Railway
```

## Ownership

- **Aryan** — `/contracts`, `/packages/bindings`, Tech Lead
- **Ankit** — `/web`
- **Ayush** — `/server`
- **`/packages/shared`** — anyone may propose, but only Aryan approves

Never duplicate a type from `@puente/shared` locally in `/web` or `/server`.
Never hard-code RPC URLs, asset codes, or contract IDs — they belong in
`@puente/shared`'s `config.ts`. (`/server`'s current implementation predates
this rule and still hardcodes Stellar network defaults directly in its route
files; migrating those to `@puente/shared/config.ts` is tracked as follow-up
work, not done in this merge.)

## Tooling

- **pnpm workspaces only** — `/server` has been converted from npm to pnpm.
  Its real runtime dependencies (`@stellar/stellar-sdk`, `@supabase/supabase-js`,
  `axios`, `cors`, `dotenv`, `express`, `nodemon`) all resolve from the root
  `pnpm-lock.yaml`; this was verified with a full `pnpm install --frozen-lockfile`
  from a clean `node_modules`, a dependency-resolution check, and an actual
  server boot + `/api/health` request before `server/package-lock.json` was
  removed. There is now exactly one JS lockfile in the repo.
- **Express 5** is the confirmed backend standard (not the `express@4.22.3`
  the original contract scaffold had pinned). The real, deployed backend was
  already written against Express 5, and its actual routes were inspected
  directly: no wildcard/regex/optional-param routes (the pattern types that
  changed between Express 4 and 5's `path-to-regexp`), no reliance on
  Express 5's new auto-forwarded async-rejection behavior (every handler
  already try/catches its own errors), and only flat (non-nested) query
  params are read. No code changes were needed for compatibility.
- Node (see `.nvmrc`).
- TypeScript strict mode in `/web`. `/server` is currently plain JavaScript
  (`"type": "commonjs"`), not TypeScript.
- Rust workspace at the repo root; `contracts/purpose-vault` is its only
  member for now. `soroban-sdk` is pinned at `=30.0.0`.

## Pending decisions (need Aryan)

- Stellar CLI version used for `stellar contract bindings typescript`
  (needed once the contract is actually implemented and deployed).
- Migrating `/server`'s hardcoded RPC URL / network passphrase defaults into
  `@puente/shared/config.ts`.
- Wiring `/web` to import real types from `@puente/shared` once the contract
  exists (it currently maintains its own local `web/src/types/index.ts`
  duplicate by design, see that file's header comment).

Resolved since the original scaffold: `soroban-sdk` is pinned
(`contracts/purpose-vault/Cargo.toml`), root TypeScript/ESLint/Prettier
versions are pinned in the root `package.json`, `/server` runs on pnpm with
Express 5 confirmed, and only one JS lockfile exists in the repo.

### Known pre-existing issues (not fixed here — teammate review needed)

- `server/src/routes/gaian.js` imports its Supabase config without
  destructuring (`const supabase = require('../config/supabase')` instead of
  `const { supabase } = ...`), so the local `supabase` binding there is
  actually `{ supabase: <client> }`, not the client. Currently inert — that
  file never calls `.from()` on it — but worth fixing before it's used.
- `server/src/routes/health.js` is an empty, unused file. The real
  `GET /api/health` route is defined inline in `server/src/index.js`.

## Scripts (root)

```
pnpm build          # pnpm -r --if-present run build
pnpm test           # pnpm -r --if-present run test
pnpm lint           # pnpm -r --if-present run lint
pnpm format         # prettier --write .
pnpm format:check   # prettier --check .
```

These no-op for packages that don't yet define the corresponding script
(this currently includes `/server`, whose own `test` script is a stub that
always exits non-zero — see "Build and test results" in the integration
report for this merge).

## Team

- **Aryan** — Tech Lead & Soroban Smart Contract (`PurposeVault`)
- **Ankit** — Frontend & UX (Next.js, Freighter Wallet Integration)
- **Ayush** — Backend, Integrations (Express API, Supabase, Trustless Work, Gaian, Railway)
