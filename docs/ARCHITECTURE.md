# Puente — Architecture

This document explains how a request actually travels through the system,
what each layer is and isn't allowed to do, and the specific distinctions
that matter for judging this project honestly: off-chain intent vs.
confirmed on-chain state, and the four states a submitted transaction can
be in.

## 1. The layers

```mermaid
graph TD
    subgraph Browser["Browser (user's machine)"]
        UI["Next.js UI<br/>dashboard, create-bridge wizard,<br/>OnChainBridgePanel bucket actions"]
        FW["Freighter extension<br/>holds the user's secret key"]
    end

    subgraph NextServer["Next.js server (same origin as the browser)"]
        ContractProxy["/api/contract/[...path]<br/>explicit path+method allowlist<br/>attaches PUENTE_API_KEY"]
        LinkProxy["/api/bridge/[id]/link-onchain<br/>attaches PUENTE_API_KEY"]
        BridgeProxy["/api/bridge, /api/escrow, ...<br/>existing Supabase-record proxies"]
    end

    subgraph Express["Express backend"]
        ContractRoutes["routes/contract.js<br/>request validation boundary"]
        PurposeVaultSvc["services/purposeVault.js<br/>build / submit / verify"]
        BridgeRoutes["routes/bridge.js<br/>Supabase intent CRUD + linking"]
        Bindings["@puente/bindings<br/>generated TS client"]
    end

    Supabase[("Supabase<br/>bridges, escrows, transactions")]
    RPC["Soroban RPC<br/>soroban-testnet.stellar.org"]
    Contract[["PurposeVault<br/>Stellar Testnet"]]

    UI -->|fetch| ContractProxy
    UI -->|fetch| LinkProxy
    UI -->|fetch| BridgeProxy
    ContractProxy -->|"x-api-key"| ContractRoutes
    LinkProxy -->|"x-api-key"| BridgeRoutes
    BridgeProxy --> BridgeRoutes
    ContractRoutes --> PurposeVaultSvc
    PurposeVaultSvc --> Bindings
    Bindings --> RPC
    RPC --> Contract
    BridgeRoutes --> Supabase
    BridgeRoutes -->|verify tx before trusting it| PurposeVaultSvc

    UI <-->|"sign(xdr, passphrase)"| FW
```

### Browser

Owns the user's keys (via Freighter) and nothing else sensitive. It never
sees `PUENTE_API_KEY`, `RELAYER_SECRET_KEY`, or any Supabase credential — all
confirmed absent from the production JS bundle by grepping the built
`.next/` output.

### Next.js server (the proxy layer)

Same-origin route handlers under `web/src/app/api/**`. Two things make this
more than a transparent passthrough:

- **Explicit allowlist, not a blanket relay.** `/api/contract/[...path]`
  matches the requested path and HTTP method against a fixed list of
  regexes before forwarding anything. A path outside that list — including
  path-traversal attempts, plain and percent-encoded — gets a `404` without
  the backend ever being contacted.
- **The secret lives here, not in the browser.** `PUENTE_API_KEY` is read
  from a server-side environment variable and attached to the outbound
  request. `BACKEND_API_BASE_URL` is read the same way, deliberately
  _not_ as `NEXT_PUBLIC_API_BASE_URL` — `NEXT_PUBLIC_*` values are inlined
  into the client bundle at build time, so they cannot vary per deployment
  at runtime, and using one for the backend address accidentally leaked it
  through 502 error bodies until this was fixed (see
  [`KNOWN_LIMITATIONS.md`](KNOWN_LIMITATIONS.md) history / Task 10 report).

### Express backend

- `routes/contract.js` is the **validation boundary**: every address,
  amount, and bucket shape is checked and converted to contract types here,
  before any RPC call. A malformed request costs no round-trip and is
  unit-testable without a network.
- `services/purposeVault.js` holds all contract interaction: building and
  simulating unsigned transactions, submitting signed ones, polling for a
  result, and mapping the contract's frozen error codes (1–21) back to
  readable names by reading them out of the contract's own embedded spec at
  runtime — nothing about those codes is hard-coded here.
- `routes/bridge.js` owns the Supabase-backed off-chain records and the
  linking endpoint described in §3.

### Soroban RPC and the contract

The only network boundary this project doesn't control. Every read against
it in this codebase is a genuine simulation against the live contract —
`get_bridge`, `usdc_token`, `quote_local` all return real chain state, not
fixtures.

## 2. The signing model: build unsigned → wallet signs → submit

The contract enforces `require_auth()` on a supplied address **and** checks
that address against the bridge's stored sender/recipient. That second check
is why the backend cannot act on a user's behalf even if it wanted to:
proving you control _an_ address isn't the same as proving you're the
address this specific bridge expects.

```mermaid
sequenceDiagram
    participant U as User's wallet (Freighter)
    participant W as Next.js UI
    participant P as Next.js proxy
    participant B as Express backend
    participant S as Soroban RPC

    W->>P: POST /api/contract/bridge/:id/build-spend
    P->>B: forward + x-api-key
    B->>S: simulate spend({recipient, ...})
    S-->>B: simulation result + unsigned XDR
    B-->>P: { xdr, authorizing_address, simulated_result }
    P-->>W: same
    W->>W: compare authorizing_address to connected wallet
    Note over W: refuses to proceed on a mismatch —<br/>no signature request is ever sent
    W->>U: signTransaction(xdr, networkPassphrase)
    U-->>W: signed XDR (or user cancels)
    W->>P: POST /api/contract/submit { signedXdr }
    P->>B: forward + x-api-key
    B->>S: sendTransaction + pollTransaction
    S-->>B: SUCCESS | PENDING (NOT_FOUND after polling) | error
    B-->>P: real status, hash, ledger, return value
    P-->>W: same
    W->>W: render SUCCESS / PENDING / error —<br/>never "success" for a build or a pending tx
```

Before prompting for a signature, the frontend also calls Freighter's
`getNetwork()` and refuses if the wallet isn't on the same network passphrase
the transaction was built for — signing a Testnet transaction from a
Mainnet-connected wallet would otherwise either silently fail or, worse,
succeed against the wrong network.

A user dismissing the Freighter prompt is surfaced as a distinct `cancelled`
state, never as a transaction failure — nothing was submitted, nothing
failed.

## 3. Off-chain intent vs. confirmed on-chain bridge

These are two different objects, and the UI is written to never blur them:

|                        | Off-chain intent (Supabase `bridges` row) | Confirmed on-chain bridge                           |
| ---------------------- | ----------------------------------------- | --------------------------------------------------- |
| Identified by          | UUID                                      | contract `u64`, read from the chain                 |
| Created by             | `POST /api/bridge/create`                 | a confirmed `create_bridge` transaction             |
| Means                  | "a sender intends to create this"         | "this exists, right now, in the contract's storage" |
| Can disappear/be wrong | Yes — it's a database row                 | No — it's consensus state                           |

**They are never cast into each other.** The UUID is not parsed as a number,
and the on-chain ID is never guessed from a bridge count (a second bridge
created in the same ledger, or any earlier failed creation, would make a
guessed count wrong). The only way a record acquires an `onchain_bridge_id`
is through the linking flow below.

### Linking: `POST /api/bridge/:id/link-onchain`

The browser sends **only a transaction hash** — never a bridge ID. The
backend:

1. Asks Soroban RPC for that transaction.
2. Refuses unless it reports `SUCCESS` (`409`, retryable, otherwise).
3. **Decodes the transaction envelope** and checks that it invoked the
   _deployed PurposeVault contract address_ and specifically the
   `create_bridge` function — not merely "a successful transaction that
   returned an integer." This distinction matters because `request_spend`
   also returns a `u64` (a request ID); a naive "status SUCCESS + got a
   number back" check would have accepted a `request_spend` hash and written
   its request ID into the database as if it were a bridge ID. This was a
   real bug found and fixed during Task 10's security review
   (`verifyCreateBridgeTransaction` in `services/purposeVault.js`), verified
   against five real Testnet transactions — only the genuine `create_bridge`
   passes.
4. Reads the bridge ID from that transaction's own **return value**, never
   from anything the client supplied.
5. Cross-checks the transaction's sender/recipient against the Supabase
   record's intent before writing anything.
6. Is **idempotent**: re-submitting the same hash for the same record is a
   no-op `200`. A record that is already linked to a _different_ transaction
   refuses the new one with `409` — **a linked record can never be silently
   overwritten.**
7. Refuses to let one transaction be linked to two different records.

### Transaction states the UI distinguishes

| State                | Meaning                                                                                                                                       | Shown as                                                            |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `building`           | Backend is simulating, nothing sent to the network yet                                                                                        | spinner, "simulating…"                                              |
| `awaiting-signature` | Waiting on Freighter                                                                                                                          | spinner, "approve in Freighter"                                     |
| `submitting`         | Signed XDR sent, polling for a result                                                                                                         | spinner, "submitting…"                                              |
| `cancelled`          | User dismissed Freighter                                                                                                                      | neutral — nothing happened, not an error                            |
| `pending`            | Accepted by the network but not yet in a ledger after the polling window                                                                      | explicit "not yet confirmed," never rendered as success             |
| `success`            | Network reported `SUCCESS`                                                                                                                    | confirmed, with hash/ledger/return value shown                      |
| `error`              | Contract rejected it (`422`, with its frozen error code and name) or RPC/infrastructure failed (`502`) — these two causes are never conflated | the real cause, including the contract error code when there is one |

### Recovery: the bridge exists on-chain but linking failed

This is the dangerous case the system is specifically designed not to
mishandle: the `create_bridge` transaction succeeds — real USDC is already
escrowed — but the subsequent link-to-Supabase step fails for any reason
(network blip, Supabase down). Letting the dashboard simply look empty would
tempt the user into creating a _second_ bridge, escrowing a second lot of
real funds for something they already own on-chain.

The confirmed transaction hash is persisted to `localStorage` **before**
linking is even attempted, so a crash or a refresh cannot lose it. A
recovery card then offers "Retry linking only," which calls _only_ the link
endpoint — never `build-create`, never `submit` — so no second transaction
can be triggered from the recovery path. The Create Bridge button itself is
disabled once a creation has succeeded, with its own direct link to the
recovery card.

## 4. Why the bindings are trustworthy

`packages/bindings` is generated by `stellar contract bindings typescript`
run against the **deployed** contract ID, not against local source. To
confirm the deployed contract actually is the audited source (not something
else uploaded under the same ID), the committed `contracts/purpose-vault`
source was rebuilt independently and its SHA-256 compared against the hash
the network reports for the live instance — they match exactly
(`4f5d65eb…c25e`). See
[`contracts/purpose-vault/DEPLOYMENT.md`](../contracts/purpose-vault/DEPLOYMENT.md)
for the full verification record.
