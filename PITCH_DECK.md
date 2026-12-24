# Puente — Hackathon Pitch Deck Outline & Speaker Notes

**Tagline:** Purpose-Bound Cross-Border Remittances & Milestone Escrow on Stellar  
**Team:** Aryan (Soroban Contracts & Tech Lead) · Ankit (Next.js Frontend & UX) · Ayush (Backend, Integrations & Pitch)  
**Target Submission:** December 19, 2026

---

## Slide 1: Title & Hook
- **Visual:** Puente logo + live mobile/web preview (`puente` = "bridge" in Spanish).
- **Headline:** **Puente: Programmable, Purpose-Bound Remittances on Stellar**
- **Subheadline:** Turning blind cross-border transfers into verifiable, milestone-locked disbursements in seconds.
- **Speaker Notes:** Cross-border remittances lose billions to 5–7% fees and zero post-transfer accountability. When families or donors send money for tuition, medical bills, or freelancer milestones, funds often get diverted before reaching the intended purpose. Puente fixes both cost and trust on Stellar.

---

## Slide 2: The Problem
- **High Fees & Slow Rails:** Traditional remittance corridors charge 5–7% and take 2–5 business days to settle.
- **Zero Spend Accountability:** Once cash or stablecoins land in a recipient's wallet, senders have no programmable guarantee the money goes to school fees, healthcare, or project milestones.
- **Crypto UX Friction:** Managing seed phrases, trustlines, and raw Soroban contract calls blocks everyday remittance users.
- **Speaker Notes:** Senders want low-cost instant settlement *and* assurance that funds are used as intended—without forcing non-technical recipients to learn DeFi mechanics.

---

## Slide 3: The Solution — Puente
- **Purpose-Bound Vaults (`PurposeVault` on Soroban):** Locks USDC with explicit purpose metadata, beneficiary rules, and release conditions.
- **Milestone Escrow (Trustless Work Integration):** Enables multi-stage verification and approval before funds unlock.
- **Local Fiat On/Off-Ramp Rail (Gaian Integration):** Instant INR ↔ USDC quoting and order routing for seamless local settlement.
- **Frictionless Wallet Experience:** Freighter / Stellar Wallet Kit signing with clean status tracking across every rail.

---

## Slide 4: How It Works (User Flow)
1. **Quote & Lock:** Sender selects corridor (e.g., INR → USDC), previews live FX via Gaian/Reflector, and defines the remittance purpose or milestone.
2. **On-Chain Custody:** Funds lock into Soroban `PurposeVault` / Trustless Work escrow contract on Stellar Testnet.
3. **Verify & Release:** Approver or milestone condition verifies delivery; USDC unlocks directly to the recipient or local off-ramp rail.
4. **Unified Ledger:** Every bridge intent, escrow state, and on/off-ramp order is indexed in real time.

---

## Slide 5: System Architecture
- **Smart Contracts (Soroban / Rust):** `PurposeVault` contract + Reflector oracle FX rates on Stellar Testnet.
- **Backend & Integrations (Node.js / Express on Railway):**
  - `/api/escrow` — Trustless Work Testnet escrow lifecycle + Supabase persistence
  - `/api/bridge` — Cross-rail bridge intent tracking
  - `/api/gaian` — INR/USDC FX quoting and order execution with resilient sandbox fallback
  - `/api/transactions` & `/api/wallet` — Unified audit trail, Stellar SDK balance/relayer info, and `x-api-key` authentication
- **Database (Supabase Postgres):** Normalized `bridges`, `escrows`, and `transactions` tables.
- **Frontend (Next.js / TypeScript):** Responsive web app with Freighter wallet connection and QR payment flow.

---

## Slide 6: Live Product Demo (90-Second Walkthrough)
1. Connect Stellar wallet in Next.js frontend.
2. Fetch live INR → USDC quote (`POST /api/gaian/quote`).
3. Create a milestone-locked USDC escrow (`POST /api/escrow/create`) and show the live Soroban `contractId` on Stellar Testnet.
4. Inspect unified transaction history (`GET /api/transactions`) updating in real time.

---

## Slide 7: Why Stellar & Ecosystem Fit
- **Sub-5-Second Finality & Fraction-of-a-Cent Fees:** Makes micro-remittances ($10–$200) economically viable.
- **Native USDC + Soroban Composability:** Combines regulated stablecoin liquidity with programmable Rust smart contracts.
- **Composable Stack:** Built directly on Stellar ecosystem primitives—Soroban, Reflector price feeds, and Trustless Work escrow infrastructure.

---

## Slide 8: Roadmap & Next Steps
- **Completed (Dec 8–14):** `PurposeVault` Soroban contract, Express API deployed on Railway, Trustless Work & Gaian integrations, Supabase ledger, API key security hardening, and Next.js frontend integration.
- **Pre-Submission Polish (Dec 15–19):** End-to-end demo video, edge-case hardening, and final documentation.
- **Post-Hackathon:** Mainnet USDC rollout, passkey smart-wallet onboarding, and direct UPI/bank off-ramp partnerships in India and LATAM corridors.
