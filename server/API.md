# Puente Backend API Reference

**Live Base URL:** `https://puente-production-795b5cac.up.railway.app`

## Health & Config
- `GET /api/health` — Service status
- `GET /api/wallet/relayer-info` — Stellar/Soroban testnet relayer configuration
- `GET /api/escrow/health` — Trustless Work escrow service health
- `GET /api/escrow/config` — Escrow integration status

## Bridge (Supabase `bridges`)
- `POST /api/bridge/create`
  - Body: `{ "sender_address": "G...", "recipient_address": "G...", "amount": 25 }`
- `GET /api/bridge/:id` — Fetch bridge record by UUID

## Gaian QR Payments (Sandbox / Fallback)
- `POST /api/gaian/quote`
  - Body: `{ "amount": 100, "currency": "INR", "asset_code": "USDC" }`
- `POST /api/gaian/order`
  - Body: `{ "quote_id": "q_...", "amount": 100, "currency": "INR", "asset_code": "USDC", "recipient_address": "G..." }`

## Escrow (Trustless Work + Supabase `escrows`)
- `POST /api/escrow/create` — Create and persist testnet escrow

## Escrow Create (POST /api/escrow/create)
- Payload requires signer, engagementId, title, description, roles (approver, serviceProvider, platformAddress, releaseSigner, disputeResolver), platformFee, milestones (with receiver), and trustline (address, symbol).

## Transactions (GET /api/transactions, POST /api/transactions)
- GET supports optional query param limit (default 50, max 200).
- POST inserts into public.transactions (unique 	x_hash; required fields include direction, plus optional ridge_id, escrow_id, 	x_hash, ail, mount, sset_code, status, aw_payload).

- POST /api/escrow/create automatically inserts a public.transactions row (ail: 'stellar_soroban', direction: 'outbound') when an escrow row is persisted, returning 	ransaction and 	xError.

- POST /api/bridge automatically inserts a public.transactions row (ail: 'bridge', direction: 'outbound') when a bridge row is persisted, returning 	ransaction and 	xError.
- POST /api/gaian/order automatically inserts a public.transactions row (ail: 'gaian', direction: 'inbound', status: 'pending') for sandbox orders, returning 	ransaction and 	xError.

## PurposeVault — real on-chain contract (`/api/contract`)

These endpoints talk to the audited PurposeVault deployed on Stellar Testnet
(`CBMB2OCWSTAWBQ62AQ2MOE7QPPP22RTMETVB5E5DE6KIDUFA4U7UOS76`, WASM
`4f5d65eb…c25e`). They are **not** the Supabase `/api/bridge` routes above,
which remain off-chain intent records.

### Signing model — the backend cannot act for a user

The contract requires `require_auth()` on the sender/recipient address **and**
that it matches the bridge's stored sender/recipient. This backend holds no
user keys. Every mutating operation is therefore two steps:

1. `POST .../build-*` → returns an **unsigned** `xdr` plus `authorizing_address`
2. the wallet belonging to `authorizing_address` signs it in the browser
3. `POST /api/contract/submit` with `{ signedXdr }` → submitted and polled

`RELAYER_SECRET_KEY`, if set, is used only to fee-bump an already-user-signed
transaction. A fee bump cannot alter the inner operations or impersonate the
inner signer.

All amounts are **decimal USDC strings** ("10", "0.5"); the server converts to
i128 base units (7 decimals) via BigInt. Amounts with more than 7 decimal
places are rejected, never truncated.

### Read (public, real simulation against the live contract)
- `GET /api/contract/info` — config plus a live `usdc_token()` read and
  `usdc_token_matches_config`
- `GET /api/contract/bridge/:bridgeId` — real bridge + bucket state, each
  bucket carrying both decimal and base-unit amounts and an
  `invariant_holds` check
- `GET /api/contract/bridge/:bridgeId/bucket/:bucketId/quote-local`
- `GET /api/contract/transaction/:hash`

### Build unsigned (requires `x-api-key`)
- `POST /api/contract/bridge/build-create` — `{ sender_address, recipient_address, buckets[] }`.
  Escrows the full allocation from the sender in the same transaction, so the
  sender needs that much real USDC and a trustline. Returns `warnings` for
  buckets with no expiry (never reclaimable) or `daily_limit: 0` (unspendable).
- `POST /api/contract/bridge/:bridgeId/build-spend` — `{ recipient_address, bucket_id, destination, amount }`
- `POST /api/contract/bridge/:bridgeId/build-request-spend` — adds `memo` (≤140 bytes)
- `POST /api/contract/bridge/:bridgeId/build-approve-spend` — `{ sender_address, request_id }`
- `POST /api/contract/bridge/:bridgeId/build-set-allowlist` — `{ recipient_address, bucket_id, merchants[] }` (≤20, unique)
- `POST /api/contract/bridge/:bridgeId/build-reclaim` — `{ sender_address, bucket_id }`

### Submit (requires `x-api-key`)
- `POST /api/contract/submit` — `{ signedXdr }`. Returns the real network
  status and hash. A transaction that has not reached a ledger within the
  polling window is reported as `PENDING` with its hash — never as success.

### Status codes
- `400` malformed request, rejected before any chain work
- `422` the **contract** rejected the call; includes `contract_error_code`
  (frozen wire codes 1–21) and `contract_error_name`
- `502` Soroban RPC/network failure — explicitly *not* a contract rejection

### `quote_local` is deliberately unavailable
This deployment has **no oracle configured**, so the contract fails closed with
`#15 MissingOraclePrice` on every call. The endpoint reports
`{ available: false, contract_error_code: 15 }` and returns no rate, price or
converted amount. No FX rate is substituted anywhere. Wiring it up needs the
Reflector contract address, its per-currency feed IDs, confirmation of its
price-decimals convention, and a staleness-threshold decision.

## Bridge id mapping (`POST /api/bridge/:id/link-onchain`)

Requires `x-api-key`. Body: `{ "tx_hash": "<64 hex>" }`.

A Supabase `bridges.id` is a **UUID**; a PurposeVault `bridge_id` is a **u64**.
They are different identifiers, are never interchangeable, and neither is
derived from the other.

This endpoint takes only a transaction hash. It asks Soroban RPC for that
transaction and:
- refuses unless the network reports `SUCCESS` (`409` otherwise),
- reads the on-chain `bridge_id` from the transaction's own **return value**,
  never from the client,
- writes `metadata.onchain_bridge_id`, `onchain_tx_hash`,
  `onchain_contract_id` and `onchain_confirmed_ledger`, and sets
  `status: 'active'`.

So a record can never advertise an on-chain bridge that is not confirmed. No
schema migration is needed — `bridges.metadata` is an existing JSON column.

## Running without Supabase

`src/config/supabase.js` creates its client **lazily**. The server starts with
no Supabase credentials, and `/api/contract/*` (which needs no database) works
normally. Supabase-backed endpoints return:

```
503 { "ok": false, "code": "SUPABASE_NOT_CONFIGURED", "error": "…" }
```

They never return a misleading success. Behaviour with valid credentials is
unchanged.

## Security & Authentication (PR #1 Audit)
- `POST /api/escrow/create` and `POST /api/bridge/create` require `x-api-key: <PUENTE_API_KEY>` (or `Authorization: Bearer <PUENTE_API_KEY>`).
- `POST /api/wallet/relay` is disabled by default (`503 Service Unavailable`) unless `ENABLE_PUBLIC_RELAY=true` and `x-api-key` matches `INTERNAL_API_KEY`. `GET /api/wallet/relayer-info` remains public.
- `POST /api/bridge/create` persists a Supabase off-chain bridge intent record (`mode: "supabase_record_only"`) rather than invoking the on-chain PurposeVault contract directly.
