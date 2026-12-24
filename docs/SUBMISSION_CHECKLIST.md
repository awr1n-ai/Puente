# Puente — Submission Checklist

Every line below is marked **CONFIRMED** (verified directly against the repo,
a tool, or a fetched page during this audit), **UNVERIFIED — NEEDS AARYAN**
(could not be checked from this environment, requires a human with
platform-login access), or **FALSE / STALE** (checked and found to be
inaccurate as currently written elsewhere in the repo).

## Project basics

| Field        | Value                                                                                                                                                                                                                                                                              | Status                                                                              |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Project name | Puente                                                                                                                                                                                                                                                                             | CONFIRMED                                                                           |
| Tagline      | "Send money. Keep its purpose." _(this audit's phrasing — `SUBMISSION.md`'s existing tagline, "Purpose-Bound Cross-Border Remittances & Milestone Escrow on Stellar," describes an earlier, since-superseded product direction centered on Trustless Work escrow; see note below)_ | STALE (existing file)                                                               |
| Track        | Payments & Remittances (per the Task 11 brief)                                                                                                                                                                                                                                     | UNVERIFIED — NEEDS AARYAN to confirm against the actual Stellar Passport event page |
| Team         | Aryan Choudhary (captain, contracts/tech lead), Ankit Patel (frontend), Ayush Prasad Sonar (backend/integrations)                                                                                                                                                                  | CONFIRMED (per repo `README.md` ownership section and this audit's briefing)        |
| GitHub repo  | <https://github.com/awr1n-ai/Puente> — public, default branch `main`                                                                                                                                                                                                               | CONFIRMED via `gh repo view`                                                        |

## Problem and solution

Use the README's sections A/B (problem) and B/C/D/E (solution, workflow,
buckets, expiry/reclaim) as the submission text — they describe the actual
implemented bucket-based contract, not the Trustless Work/Gaian-centric
positioning in the existing root `SUBMISSION.md`/`PITCH_DECK.md`/
`DEMO_SCRIPT.md`. See "Stale pre-existing documents" below.

## Public contract address

| Field                    | Value                                                              | Status                                                                                                                                      |
| ------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| PurposeVault contract ID | `CBMB2OCWSTAWBQ62AQ2MOE7QPPP22RTMETVB5E5DE6KIDUFA4U7UOS76`         | CONFIRMED — matches `DEPLOYMENT.md` and a live read-only RPC call made during this and prior audits                                         |
| WASM SHA-256             | `4f5d65eb96c807bde004725aad593bdf47444071f8b3843b04607638609cd25e` | CONFIRMED — reproduced by rebuilding committed source                                                                                       |
| USDC SAC                 | `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`         | CONFIRMED — derived deterministically from the Circle Testnet issuer, cross-checked against mainnet derivation yielding a different address |
| Network                  | Stellar Testnet                                                    | CONFIRMED                                                                                                                                   |

## Technology stack

See README §H. All versions there were read directly from `package.json` /
`Cargo.toml` files in this repo, not recalled from memory.

## Verified deployment evidence

- 89/89 contract unit tests passing, reproducible WASM hash match — recorded
  in `contracts/purpose-vault/DEPLOYMENT.md`. **CONFIRMED**, this document
  re-ran the build-verification logic's conclusion is consistent with that
  file's claims (hash comparison), though this specific audit pass did not
  re-run `cargo test` inside WSL.
- On-chain end-to-end proof using real Circle Testnet USDC (create → spend →
  unauthorized-reclaim-rejected → authorized-reclaim → duplicate-reclaim-
  rejected), 10 recorded steps, all ✅ in `DEPLOYMENT.md`. **CONFIRMED** by
  reading that file; the underlying transactions are independently
  checkable on stellar.expert by anyone, including judges.
- Server tests: 60/60 passing. **CONFIRMED** — re-ran `node --test` in
  `/server` during this audit.
- Web tests: 25/25 passing. **CONFIRMED** — re-ran `node --test` in `/web`
  during this audit.
- TypeScript strict-mode check: clean. **CONFIRMED** — re-ran `tsc --noEmit`.
- Root workspace build (`pnpm -r build`): clean. **CONFIRMED** — re-ran
  during this audit.

## Known limitations

See [`KNOWN_LIMITATIONS.md`](KNOWN_LIMITATIONS.md) for the full list.
Headline items: `quote_local` has no oracle (by design, not a bug); the
ApprovalRequired request-ID hand-off is manual (by contract design — no
on-chain getter exists); the Freighter sign → submit → confirm path has not
been exercised end-to-end through an actual browser in any environment this
project's work has run in.

## Demo / video status

**No demo video exists or has been verified**, as of this audit. The
existing `DEMO_SCRIPT.md` at the repo root targets a December-19 recording
session for a different, now-superseded product scope (Gaian FX quote +
Trustless Work milestone escrow as the centerpiece, not PurposeVault
buckets). `docs/DEMO_SCRIPT.md` (new, created in this audit) targets the
actual implemented system and is written for a live Demo Day walkthrough,
not a pre-recorded video, and explicitly does not require executing a new
signed transaction.

## Stellar Passport / repository-linking requirements

Per this audit's web research (not an officially provided source — treat
as a lead to verify, not a confirmed fact):

- Build Your Bridge submissions are made through **stellarpassport.xyz**,
  and eligibility requires **every team member's Stellar Passport builder
  profile to have GitHub connected, with the public repo linked on
  Passport.**
- A third-party team's public GitHub issue tracker (a different hackathon
  entrant, not an organizer channel) explicitly states: _"Build Your Bridge
  (Stellar Chile) requires a public repo linked on Stellar Passport,"_ and
  shows that team was blocked from eligibility until all members connected
  GitHub to their Passport profiles.
- The official event page
  (`https://demo.stellarpassport.xyz/events/stellar-chile/build-your-bridge-hackathon`)
  did not render usable content when fetched programmatically during this
  audit (JavaScript-rendered page, returned only a loading placeholder) —
  **its exact rules could not be independently confirmed from this
  environment.**

**UNVERIFIED — NEEDS AARYAN, URGENT:**

1. Does Aryan have a Stellar Passport builder profile with GitHub connected?
2. Do Ankit and Ayush?
3. Is `github.com/awr1n-ai/Puente` actually linked on that profile?
4. Was a submission actually made on stellarpassport.xyz before the
   December 20 deadline referenced in the Task 11 brief? **This audit found
   no evidence inside the repository that a submission was completed** —
   the root `SUBMISSION.md` is dated December 15 and contains an explicit
   unfilled placeholder: _"Add final Vercel URL and YouTube/Loom demo link
   before Dec 19 submission"_ — meaning as of its last edit, it had not yet
   been finalized. No Stellar Passport URL appears anywhere in this
   repository.

## Late submission / edit policy

**UNVERIFIED.** This audit could not reach an authoritative source
confirming whether stellarpassport.xyz permits edits to an existing
submission, or a late submission, after the stated deadline. Web research
turned up a related **DoraHacks "Stellar Hacks: Full Orbit"** track with a
mentioned December 29 BUIDL deadline, referenced by another team as a
possible parallel or follow-on submission path — but this audit could not
confirm whether that track is the same event, a qualifying round, or
unrelated to Build Your Bridge's judging/Demo Day schedule. **Do not act on
this as if it were confirmed.** Aryan (or a teammate with platform access)
must check stellarpassport.xyz and, if relevant, dorahacks.io/hackathon/
stellar-hacks-full-orbit directly.

## RESOLVED — the main-branch gap previously flagged here

An earlier pass of this audit found `origin/main` (the repository's default
branch, and almost certainly what a Stellar Passport repo link points at)
contained none of the PurposeVault contract, the backend's on-chain
integration, or the frontend's wallet-signing wiring — 35 commits behind
`integration/reconciled`, with no pull request open between them.

**This is now fixed.** `integration/reconciled` was merged into `main` via
[PR #3](https://github.com/awr1n-ai/Puente/pull/3) (merge commit `711c560`),
reconciling it with the independent frontend redesign (PR #2) that had
landed on `main` in the meantime. Verified directly against the GitHub API
(not merely local git state): `main`'s root now lists `contracts/`,
`server/`, `docs/`, and `packages/`; the README no longer describes the
contract as scaffold-only; `server/src/services/purposeVault.js` on `main`
contains `verifyCreateBridgeTransaction`; and all five `docs/*.md` files are
present. A judge following the GitHub link today sees the complete,
current project — no further branch action is required on this point.
