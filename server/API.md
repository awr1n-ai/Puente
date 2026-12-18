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

## Security & Authentication (PR #1 Audit)
- `POST /api/escrow/create` and `POST /api/bridge/create` require `x-api-key: <PUENTE_API_KEY>` (or `Authorization: Bearer <PUENTE_API_KEY>`).
- `POST /api/wallet/relay` is disabled by default (`503 Service Unavailable`) unless `ENABLE_PUBLIC_RELAY=true` and `x-api-key` matches `INTERNAL_API_KEY`. `GET /api/wallet/relayer-info` remains public.
- `POST /api/bridge/create` persists a Supabase off-chain bridge intent record (`mode: "supabase_record_only"`) rather than invoking the on-chain PurposeVault contract directly.
