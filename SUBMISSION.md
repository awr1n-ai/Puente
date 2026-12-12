# Puente — Hackathon Submission Copy

## Project Name
Puente

## Tagline
Purpose-Bound Cross-Border Remittances & Milestone Escrow on Stellar

## Problem Statement
Cross-border remittances often incur 5-7% fees, take days to settle, and offer zero post-transfer accountability. When families, donors, or businesses send funds for tuition, medical care, or milestone deliverables, senders have no programmable way to verify or enforce that funds are used for their intended purpose.

## Solution
Puente combines Stellar low-cost settlement with programmable purpose locks:
- **PurposeVault (Soroban):** Locks USDC with explicit purpose rules and release conditions on Stellar Testnet.
- **Milestone Escrow (Trustless Work):** Multi-stage escrow creation and verification before funds release.
- **Fiat On/Off-Ramp Rail (Gaian):** Real-time INR/USDC FX quoting and order routing.
- **Unified Ledger & Non-Custodial Flow:** Express API on Railway backed by Supabase (ridges, escrows, 	ransactions), API-key route protection, and client-side Freighter wallet signing.

## How We Built It
- **Smart Contracts:** Rust & Soroban (PurposeVault) with Reflector oracle FX feeds on Stellar Testnet.
- **Backend & Integrations:** Node.js, Express, @stellar/stellar-sdk, Trustless Work Testnet API, Gaian Sandbox API, and Supabase PostgreSQL deployed on Railway (https://puente-production-795b5cac.up.railway.app).
- **Frontend:** Next.js, TypeScript, and Freighter Wallet integration.

## Challenges & Solutions
- **ESM/CommonJS Interop:** Resolved @stellar/stellar-sdk ERR_REQUIRE_ESM issues in Node.js by introducing a lazy dynamic import() loader.
- **Security Hardening:** Locked down sensitive state-mutating endpoints with x-api-key authentication, strict payload validation, and disabled public transaction relaying (503) in favor of non-custodial client signing.
- **Sandbox Resilience:** Built deterministic fallback quoting and unified Supabase transaction logging across bridge, escrow, and Gaian rails.

## Links
- **GitHub Repository:** https://github.com/awr1n-ai/Puente
- **Live Backend API:** https://puente-production-795b5cac.up.railway.app
- **Pitch Deck Outline:** PITCH_DECK.md
- **Demo Script:** DEMO_SCRIPT.md
- **Frontend URL & Demo Video:** *(Add final Vercel URL and YouTube/Loom demo link before Dec 19 submission)*
