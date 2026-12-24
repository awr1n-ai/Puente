# Puente

Puente lets someone sending money across a border attach _rules_ to it, not
just an amount. A sender splits a transfer into labeled USDC buckets — rent,
school fees, medicine, free spending — and the Stellar smart contract, not a
spreadsheet or a promise, enforces how each bucket can be spent before the
recipient ever touches it.

It helps migrant workers and diaspora families sending remittances home, and
anyone else (an NGO funding a project, a parent funding a student abroad) who
needs the money to actually reach its intended purpose. Ordinary USDC transfer
gives the sender zero control once funds land in a wallet; Puente's contract
keeps that control programmable — down to locking spend to approved
merchants, or requiring the sender's sign-off on each payment — while still
settling instantly and for a fraction of a cent on Stellar.

> **Testnet status.** Everything described below as "implemented" has been
> verified against the real Testnet contract and tests. The wallet-signed
> transaction flow has not yet been exercised end-to-end through the browser
> UI — see [Current limitations](#current-limitations--manual-workarounds)
> and [`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md) before relying
> on any specific claim.

**Team DUNE DEV** — built for the **Build Your Bridge** hackathon (Stellar
Chile, Stellar Türkiye, Rise In), Payments & Remittances track.

---

## A. The problem

Cross-border remittances are expensive (commonly 5–7% in fees) and, once the
money lands, completely unaccountable. A sender funding a family member's
school fees or medical bills has no way to guarantee the funds are spent that
way — the money is simply gone from their control the moment it's sent. For
senders who want to fund something specific rather than hand over
unconditional cash, there is no middle ground between "wire it and hope" and
"don't send it at all."

## B. The solution

Puente deploys **PurposeVault**, an audited Soroban smart contract, as the
actual custodian of the funds. A sender doesn't send USDC to a wallet — they
escrow it into the contract, split across named buckets, each carrying its
own spending rule. The recipient can only move funds out of a bucket in the
way that bucket allows. Nothing here is a backend promise or a database flag;
every rule is enforced by the contract itself, on-chain, and is verifiable by
anyone with the bridge ID.

## C. Sender and recipient workflow

1. **Sender** connects a Stellar wallet (Freighter) and creates a bridge:
   a recipient address plus one or more buckets, each with an amount, a
   spending rule, and optionally an expiry date and a daily limit.
2. Creating the bridge is a single on-chain transaction that escrows the
   **full allocation** from the sender into the contract — the money moves
   immediately, not on each later spend.
3. **Recipient** connects their own wallet and spends from their buckets
   according to each bucket's rule (below). Every spend is its own signed,
   on-chain transaction from the recipient's wallet.
4. If a bucket has an expiry and still has a balance after that date, the
   **sender** (not the recipient) can reclaim what's left.

Every step requires the correct wallet's signature — the backend never holds
a user's keys and cannot sign or spend on anyone's behalf (see
[Architecture](#f-stellar-and-soroban-implementation)).

## D. The three bucket types

| Rule                 | Who can spend                           | How                                                                                                                                                                                                                                                                       |
| -------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Free**             | Recipient                               | Pays any destination address, up to the bucket's remaining balance and daily limit.                                                                                                                                                                                       |
| **MerchantLocked**   | Recipient                               | Pays only addresses on that bucket's merchant allowlist, which the recipient configures. An empty allowlist blocks all spending from the bucket.                                                                                                                          |
| **ApprovalRequired** | Recipient _requests_, sender _approves_ | The recipient creates a spend request (destination, amount, memo); the request sits until the **sender** signs a transaction to approve and execute it. There is no on-chain way to list pending requests, so the recipient must tell the sender the request ID directly. |

## E. Expiry and reclaim

Each bucket's `expiry` is optional. If it's set and has passed, the bucket's
**sender** can call `reclaim` to recover whatever remains unspent — this
closes the bucket permanently; a reclaimed bucket can never be spent from
again, even partially. **A bucket created with no expiry can never be
reclaimed by anyone** — funds inside it are only recoverable by the recipient
spending them. This is accounted-for, specified contract behavior, not a bug,
but it means senders who skip expiry are accepting that risk.

The contract enforces one invariant on every mutating call, and it has been
checked on-chain, not just in unit tests:

```
allocated == remaining + spent_total + reclaimed_total
```

## F. Stellar and Soroban implementation

- **Contract:** `PurposeVault`, Rust/Soroban, 10 exported entrypoints
  (`__constructor`, `create_bridge`, `get_bridge`, `spend`, `request_spend`,
  `approve_spend`, `set_allowlist`, `reclaim`, `quote_local`, `usdc_token`).
  89 unit tests. Audited (1 Medium + 4 Low findings, all fixed; no
  Critical/High).
- **Security model:** every mutating call checks `require_auth()` on a
  supplied address **and** that the address matches the bridge's stored
  sender/recipient — `require_auth()` alone only proves the caller controls
  the address they supplied, not that it's the right one for this bridge.
- **Deployment verification:** the deployed WASM's SHA-256 hash has been
  independently reproduced by rebuilding the committed source — it is
  byte-identical to what the network reports for the live instance. The
  deployment is not "trust us," it's checkable by anyone.
- **Signing model:** the backend builds and simulates every mutating call,
  returning an **unsigned** transaction. The user's own wallet signs it; the
  backend then submits the signed transaction and polls for the real network
  result. The backend holds no user keys at any point.
- **`quote_local` is deliberately non-functional on this deployment** — no
  price oracle is configured, so it always fails closed with
  `#15 MissingOraclePrice`. No exchange rate is invented anywhere in this
  codebase to paper over that; the UI shows it as explicitly unavailable.

```mermaid
graph TD
    subgraph Browser
        UI[Next.js app<br/>dashboard, create bridge, bucket actions]
        FW[Freighter wallet<br/>holds the user's keys, signs locally]
    end

    subgraph "Next.js server (same origin as the browser)"
        Proxy["/api/contract/* proxy<br/>allowlisted paths only<br/>attaches PUENTE_API_KEY server-side"]
        LinkProxy["/api/bridge/:id/link-onchain proxy"]
    end

    subgraph "Express backend"
        ContractRoutes["/api/contract routes<br/>build unsigned XDR, submit, poll"]
        BridgeRoutes["/api/bridge routes<br/>Supabase intent records + linking"]
        Bindings[("@puente/bindings<br/>generated TS client")]
    end

    Supabase[(Supabase<br/>off-chain intent records)]
    RPC[Soroban RPC<br/>soroban-testnet.stellar.org]
    Contract[["PurposeVault contract<br/>Stellar Testnet"]]

    UI -- "fetch /api/contract/..." --> Proxy
    UI -- "fetch /api/bridge/:id/link-onchain" --> LinkProxy
    Proxy -- "x-api-key" --> ContractRoutes
    LinkProxy -- "x-api-key" --> BridgeRoutes
    ContractRoutes --> Bindings
    Bindings --> RPC
    RPC --> Contract
    BridgeRoutes --> Supabase
    BridgeRoutes -- "verifies the real\ncreate_bridge transaction\nbefore trusting any hash" --> RPC

    UI -- "unsigned XDR" --> FW
    FW -- "signed XDR, back through the proxy to /api/contract/submit" --> Proxy
```

A Supabase bridge record (a UUID) and the contract's own bridge ID (a `u64`)
are two different identifiers and are never cast into each other. Linking
them happens only after the creating transaction is confirmed `SUCCESS`, and
the backend decodes that transaction's envelope to prove it actually invoked
`create_bridge` on the deployed contract — not merely "some transaction that
returned an integer" (`request_spend` also returns one). Full detail in
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## G. Architecture diagram

See the Mermaid diagram above, and the deeper breakdown — including the
off-chain-intent vs. confirmed-on-chain-bridge distinction and the
transaction-pending/failed states — in
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## H. Technology stack

| Layer           | Technology                                                       |
| --------------- | ---------------------------------------------------------------- |
| Smart contract  | Rust, Soroban SDK `=30.0.0`, target `wasm32v1-none`              |
| Blockchain      | Stellar Testnet                                                  |
| Token           | Circle USDC, Stellar Asset Contract, 7 decimals                  |
| Bindings        | TypeScript, generated via `stellar contract bindings typescript` |
| Backend         | Node.js 24, Express 5, `@stellar/stellar-sdk` 17.5.0             |
| Frontend        | Next.js 14, TypeScript (strict), Tailwind CSS                    |
| Wallet          | Freighter (`@stellar/freighter-api`)                             |
| Database        | Supabase (off-chain intent records only)                         |
| Package manager | pnpm workspaces, single root `pnpm-lock.yaml`                    |

## I. Deployed Testnet configuration

| Field                      | Value                                                              |
| -------------------------- | ------------------------------------------------------------------ |
| PurposeVault contract ID   | `CBMB2OCWSTAWBQ62AQ2MOE7QPPP22RTMETVB5E5DE6KIDUFA4U7UOS76`         |
| WASM SHA-256               | `4f5d65eb96c807bde004725aad593bdf47444071f8b3843b04607638609cd25e` |
| USDC SAC (Circle, Testnet) | `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`         |
| Network                    | Stellar Testnet                                                    |
| Network passphrase         | `Test SDF Network ; September 2015`                                |
| RPC                        | `https://soroban-testnet.stellar.org`                              |

Full on-chain deployment record, including the four independent checks used
to confirm the USDC SAC address (never trusted by asset code alone — Testnet
has many impostor "USDC" assets):
[`contracts/purpose-vault/DEPLOYMENT.md`](contracts/purpose-vault/DEPLOYMENT.md).

An older, weaker contract (`CCBMFGARYTTBOVXBZNUD6NMRLVFQ7MGXF5MOAXUK3CBZO75EL2NC5VBQ`)
is also live on Testnet from an earlier deploy. It accepts the token as a
caller-supplied parameter and has no authenticating-address checks — do not
point any client at it.

## J. Local development setup

Requires **Node.js 24** and **pnpm** (via `corepack enable`, or see
`packageManager` in `package.json`). From the repo root:

```bash
pnpm install

# Backend — boots with no database; /api/contract works immediately
cd server
cp .env.example .env            # fill in values as needed, see below
pnpm start                      # http://localhost:5000

# Frontend, in a second terminal
cd web
cp .env.local.example .env.local
pnpm dev                        # http://localhost:3000
```

Rust/Soroban tooling (only needed to rebuild or redeploy the contract itself,
not to run the backend/frontend) requires the `stellar` CLI `30.0.1` and
`cargo`/`rustc` `1.97.1` against `contracts/purpose-vault`.

## K. Environment configuration

No secret value is written anywhere in this repository. Every `.env.example`
is a template of variable _names_; see them for full documentation of each
variable's purpose:

- [`server/.env.example`](server/.env.example)
- [`web/.env.local.example`](web/.env.local.example)

The variables that matter most for understanding the security model:

- `PUENTE_API_KEY` — shared between `/server` and `/web`; attached
  server-side only, inside Next.js route handlers, to calls to protected
  backend endpoints. **Never** set as a `NEXT_PUBLIC_` variable — that would
  ship it into the browser bundle.
- `BACKEND_API_BASE_URL` (web, server-side only) — read at _runtime_, unlike
  `NEXT_PUBLIC_API_BASE_URL`, which is inlined into the JS bundle at _build_
  time and therefore cannot vary per deployment. Set this explicitly in any
  real deployment.
- `RELAYER_SECRET_KEY` (server, optional) — used only to fee-bump an
  already-user-signed transaction. A fee bump cannot alter the inner
  operations or impersonate the inner signer; the backend still never holds
  or uses a user's own key.
- `SUPABASE_URL` / `SUPABASE_SECRET_KEY` — optional for `/api/contract`,
  which needs no database. Without them the server still boots and the
  on-chain routes work normally; Supabase-backed routes return an explicit
  `503 SUPABASE_NOT_CONFIGURED` rather than a misleading success.

## L. Testing and build instructions

```bash
# From the repo root
pnpm -r --if-present run build     # builds packages/bindings and web
pnpm run format:check              # Prettier, repo-wide

# Server tests (Node's built-in test runner)
cd server && pnpm test             # 60/60 at last verification

# Web tests (Node's built-in test runner, native TS stripping)
cd web && pnpm test                # 25/25 at last verification
cd web && pnpm run type-check      # tsc --noEmit, strict mode
```

Contract tests require the Rust/Soroban toolchain described in
[Local development setup](#j-local-development-setup):
`cargo test --locked` inside `contracts/purpose-vault` — 89/89 at last
verification, reproducing the exact deployed WASM hash.

## M. Current limitations & manual workarounds

Full detail in [`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md).
Summary:

- **`quote_local` is unavailable by design** — no oracle is configured on
  this deployment; it always returns `#15 MissingOraclePrice`. The UI shows
  this honestly rather than inventing a rate.
- **ApprovalRequired needs a manual hand-off.** The contract has no way to
  list pending spend requests, so the recipient must share the request ID
  with the sender directly (displayed prominently, copyable, in the UI).
- **Wallet-signed transaction execution is unverified through the browser
  UI.** Every step up to and including building the unsigned transaction has
  been verified against the live contract; the actual Freighter sign →
  submit → confirm path has not yet been exercised end-to-end in a browser
  in this environment.
- A handful of legacy integrations (Trustless Work escrow, Gaian FX sandbox)
  remain from an earlier product direction and are unrelated to the
  on-chain PurposeVault flow described above; see
  [`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md) for what they
  actually do today.

## N. Repository

- **GitHub:** <https://github.com/awr1n-ai/Puente>
- **Default branch (`main`):** contains the complete implementation —
  the PurposeVault contract, the backend's `/api/contract` integration,
  the frontend's on-chain wiring, Task 10's security hardening, and this
  documentation. `integration/reconciled` was merged into `main` via
  [PR #3](https://github.com/awr1n-ai/Puente/pull/3) (merge commit
  `711c560`), reconciled with the independent frontend redesign that had
  landed on `main` separately via PR #2. Anyone reviewing the default
  branch now sees the full, current state of the project.

## O. Demo link

No live-deployed demo URL or recorded demo video has been verified to exist
at the time of writing. Do not treat any link in this repository's other
markdown files (`SUBMISSION.md`, `DEMO_SCRIPT.md`, `PITCH_DECK.md`) as
confirmed live without checking it yourself — several of those files predate
the PurposeVault bucket implementation described above and describe an
earlier product direction.

---

## Ownership

- **Aryan Choudhary** — Captain, smart contracts & technical lead —
  `/contracts`, `/packages/bindings`
- **Ankit Patel** — Frontend — `/web`
- **Ayush Prasad Sonar** — Backend & integrations — `/server`
- **`/packages/shared`** — anyone may propose a change; Aryan approves

Never duplicate a type from `@puente/shared` locally in `/web` or `/server`.
Never hard-code an RPC URL, asset code, or contract ID — import from
`@puente/shared/config`.
