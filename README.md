# Puente

**Purpose-Bound Cross-Border Remittances & Milestone Escrow on Stellar**

Puente turns cross-border remittances into programmable, milestone-locked disbursements on Stellar—combining Soroban smart contracts (PurposeVault), Trustless Work milestone escrows, Gaian FX quoting/on-off-ramp rails, and a unified Supabase transaction ledger.

## Live Deployment

- **Backend API (Railway):** https://puente-production-795b5cac.up.railway.app
- **Network:** Stellar Testnet (Soroban RPC + Horizon Testnet)
- **API Reference:** server/API.md
- **Pitch Deck Outline:** PITCH_DECK.md
- **Demo Video Script:** DEMO_SCRIPT.md

## Architecture Overview

- **Smart Contracts:** Rust / Soroban (PurposeVault), Reflector Oracle
- **Backend & Integrations:** Node.js, Express, @stellar/stellar-sdk on Railway
- **Database:** Supabase (ridges, escrows, 	ransactions)
- **Frontend:** Next.js, TypeScript, Freighter Wallet

## Key Backend Endpoints

- GET /api/health — Live service health check
- POST /api/escrow/create — Create Trustless Work milestone escrow (x-api-key required)
- POST /api/bridge/create & GET /api/bridge/:id — Record and query bridge intents (x-api-key required on create)
- POST /api/gaian/quote & POST /api/gaian/order — INR/USDC FX quotes and orders
- GET /api/transactions — Unified ledger across escrow, bridge, and Gaian rails
- GET /api/wallet/relayer-info — Relayer public key & network configuration (POST /api/wallet/relay disabled by default with 503)

## Quick Start & Live Verification

`ash
cd server && npm install && cp .env.example .env && npm start
PUENTE_API_KEY=<your_api_key> node server/scripts/demo-check.js
`

## Team

- **Aryan** — Tech Lead & Soroban Smart Contracts (PurposeVault, Reflector Oracle)
- **Ankit** — Frontend & UX (Next.js, Freighter Wallet Integration, Demo Video)
- **Ayush** — Backend, Integrations & Pitch (Express API, Supabase, Trustless Work, Gaian, Railway)
