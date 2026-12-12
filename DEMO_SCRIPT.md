# Puente — 3-Minute Demo Video Script & Recording Checklist

**Target Length:** 2:30 – 3:00 minutes  
**Live Backend:** `https://puente-production-795b5cac.up.railway.app`  
**Network:** Stellar Testnet (Soroban + Trustless Work + Gaian Sandbox)

---

## Pre-Recording Checklist (2 Minutes Before Recording)
1. Run `PUENTE_API_KEY=<key> node server/scripts/demo-check.js` and confirm all 6 checks return `[PASS]`.
2. Open Freighter wallet on **Stellar Testnet** funded with Testnet XLM + USDC (`GC4FBLJRP5PVOPY72VXHWSO3A5VMQHFOORIZF2UE6VI6FISOOJ6EFAUC`).
3. Open 3 browser tabs side-by-side:
   - **Tab 1:** Puente Next.js Frontend
   - **Tab 2:** Stellar Expert (Testnet) ready to paste contract/tx hashes
   - **Tab 3:** Supabase Table Editor (`bridges`, `escrows`, `transactions`)

---

## Scene-by-Scene Script

### Scene 1: Problem & Hook (0:00 – 0:30)
- **On Screen:** Puente landing screen + Slide 1–2 visual.
- **Voiceover:** "Cross-border remittances cost 5 to 7 percent in fees and offer zero accountability once money arrives. When families send money for tuition, medical bills, or freelance work, there is no guarantee funds go to their intended purpose. Puente solves both on Stellar."

### Scene 2: Live FX Quote via Gaian (0:30 – 1:00)
- **On Screen:** Connect Freighter wallet → enter `10 INR → USDC` → trigger quote (`POST /api/gaian/quote`).
- **Voiceover:** "First, the sender connects their Stellar wallet and previews an instant INR-to-USDC conversion quote routed through our Gaian integration."

### Scene 3: Purpose-Bound Milestone Escrow (1:00 – 1:50)
- **On Screen:** Create a milestone-locked USDC escrow (`POST /api/escrow/create`), show the returned Soroban `contractId` (`CBB6...`), and open it on Stellar Expert Testnet.
- **Voiceover:** "Instead of a blind transfer, Puente locks the USDC into a Soroban PurposeVault and Trustless Work milestone escrow on Stellar Testnet. Funds only release when the recipient's milestone is verified and approved."

### Scene 4: Unified Ledger & Security Hardening (1:50 – 2:25)
- **On Screen:** Open Puente Activity / History (`GET /api/transactions`) and show the synced Supabase `escrows`, `bridges`, and `transactions` rows.
- **Voiceover:** "Every bridge intent, escrow contract, and on/off-ramp order is indexed in real time in our unified ledger, protected by server-side API key authentication and non-custodial client signing."

### Scene 5: Closing & Impact (2:25 – 2:45)
- **On Screen:** Puente architecture & roadmap slide.
- **Voiceover:** "Built on Stellar, Soroban, Trustless Work, and Gaian—Puente turns cross-border remittances into fast, verifiable, purpose-bound disbursements. Thank you."
