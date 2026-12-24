# Puente — Demo Day Script (≈3 minutes)

**Honesty constraint governing this entire document:** the wallet-signed
transaction flow (Freighter sign → submit → on-chain confirmation) has been
verified at every layer _except_ an actual human clicking through Freighter
in a browser. Nothing below claims that click-through has happened. Where a
step would normally show a brand-new signed transaction, it instead shows
real, already-confirmed on-chain data from the verified end-to-end run
recorded in
[`contracts/purpose-vault/DEPLOYMENT.md`](../contracts/purpose-vault/DEPLOYMENT.md)
(bridge ID 1), or shows the unsigned-transaction step and stops there. This
script requires **no new signed transaction and no new USDC movement** to
deliver.

Each step lists: the screen to show, what the audience should notice, a
speaking script, the expected outcome, and any limitation to state out loud
rather than paper over.

---

## 1. Problem and introduction (0:00–0:25)

**Show:** Landing page (`/`).

**Notice:** The hero statement — "Send money. Keep its purpose." — and the
three-bucket visual if present on screen.

**Script:**

> "Remittances cost 5 to 7 percent and, once they land, the sender has zero
> say in how the money gets used. Puente fixes both: it settles on Stellar
> for a fraction of a cent, and it keeps the sender's rules enforced by a
> smart contract, not a promise."

**Outcome:** Audience understands the core differentiator before any UI
detail.

**Limitation to state:** None — this is framing, not a functionality claim.

---

## 2. Puente's purpose-based approach (0:25–0:50)

**Show:** Landing page, scrolled to the "How it works" / bucket-types
section, or the `/dashboard/create` wizard's Step 3 (Buckets) with example
data filled in.

**Notice:** The three bucket types listed with their one-line descriptions —
Free, MerchantLocked, ApprovalRequired.

**Script:**

> "A sender splits a transfer into labeled buckets instead of one lump sum.
> Rent might be free-spend. Medicine might be locked to approved merchants.
> Big one-off purchases might require the sender's explicit sign-off before
> they execute."

**Outcome:** Audience has the mental model for everything that follows.

**Limitation to state:** None.

---

## 3. Show the actual application (0:50–1:10)

**Show:** `/dashboard` (connect Freighter first, any funded Testnet wallet),
then `/dashboard/create`.

**Notice:** The persistent amber "Stellar Testnet" banner at the top of every
dashboard page — real transactions, test-network USDC, no monetary value.
Point it out explicitly so nobody mistakes this for a mainnet claim.

**Script:**

> "This is the real app, running against our deployed contract on Stellar
> Testnet — not a mockup. Every page you'll see either reads live from that
> contract or builds a real transaction against it."

**Outcome:** Audience knows they're watching live infrastructure, not slides.

**Limitation to state:** None, provided the Testnet banner is visible on
screen — don't crop it out.

---

## 4. Bucket allocation and restrictions, walked through live (1:10–1:40)

**Show:** `/dashboard/create`, Steps 1–3, filling in a recipient address and
two or three buckets with different rules (e.g., one Free, one
MerchantLocked with a merchant address typed in).

**Notice:** The live "Balanced / remaining / over" indicator as amounts are
typed, and the MerchantLocked bucket's merchant-address input appearing only
for that rule.

**Script:**

> "Here's a sender configuring a bridge: two hundred dollars total, split
> into a Free bucket for general spending and a MerchantLocked bucket that
> can only pay a specific pharmacy's wallet address. Every rule you're
> seeing here is enforced by the contract when the recipient tries to spend
> — not just checked by our UI."

**Outcome:** Audience sees real input validation and the bucket model
concretely, without needing to submit anything.

**Limitation to state:** **Stop before clicking "Create Bridge on
Testnet."** State explicitly: _"I'm not going to submit this live — signing
through Freighter on stage is unverified in our testing and I don't want to
risk it failing in front of you. I'll show you a bridge that's already
confirmed instead."_ This is the single most important sentence in the
script — do not skip it or imply otherwise.

---

## 5. Sender and recipient authorization model (1:40–2:05)

**Show:** A bridge detail page for an existing on-chain bridge (bridge ID 1
— see §6), scrolled to the bucket action buttons.

**Notice:** Each action button is labeled with which wallet role must
authorize it ("· recipient" / "· sender"), and buttons are visibly disabled
when the connected wallet doesn't match that role.

**Script:**

> "Every action here is gated by wallet identity, not by our UI asking
> nicely. The contract checks that the address signing the transaction is
> the one it actually stored for this bridge — the sender can't spend, and
> the recipient can't reclaim. If you connect the wrong wallet, the button
> is disabled before you'd ever be asked to sign anything."

**Outcome:** Audience sees the authorization model enforced visibly, not
just described.

**Limitation to state:** None — this UI behavior (button disabling, wallet
comparison) is implemented and does not depend on submitting a transaction.

---

## 6. Real read-only on-chain bridge information (2:05–2:35)

**Show:** The bridge detail page for **bridge ID 1**, the real bridge created
during contract verification (10 USDC allocated, 4 spent, 6 reclaimed — see
`DEPLOYMENT.md`). Point at the "On-chain state" panel.

**Notice:**

- The accounting invariant banner (`allocated == remaining + spent_total +
reclaimed_total`) showing green/holds.
- The exact figures matching what's recorded in `DEPLOYMENT.md`.
- The explorer link on any transaction hash shown, which judges can click
  themselves on stellar.expert to verify independently.

**Script:**

> "This bucket's numbers aren't from our database — this is a live
> simulation against the deployed contract, right now. Ten USDC was
> escrowed, four was spent to the recipient, six was reclaimed by the
> sender after expiry, and the contract's own accounting invariant holds.
> You can click through to Stellar Expert and verify every one of these
> numbers yourselves."

**Outcome:** Judges see genuine, independently-verifiable on-chain state,
not a static screenshot.

**Limitation to state:** None — this is a live read against the real
network and is exactly as verifiable as claimed.

---

## 7. Approval and reclaim — to the extent genuinely implemented (2:35–2:50)

**Show:** Scroll to an `ApprovalRequired` bucket's action area (any bucket
with that rule — can be a second, separately-created bridge, or described
verbally if none is handy), and the `reclaim` button/state on bridge 1's
expired bucket.

**Script:**

> "Approval-required buckets work like this: the recipient requests a
> spend, gets back a request ID — shown right here, copyable — and has to
> send that ID to the sender directly, because the contract itself has no
> way to list pending requests. The sender enters it and approves with
> their own wallet. And reclaim — you can see this bucket shows
> 'Reclaimed,' meaning after expiry the sender pulled back the six USDC
> that was never spent."

**Outcome:** Audience understands both mechanisms and sees the honest
manual hand-off for ApprovalRequired rather than a claim of automatic
discovery.

**Limitation to state:** _"The request-ID hand-off is manual by contract
design, not a gap we haven't gotten to — there's genuinely no on-chain
getter for pending requests."_ State this plainly if asked, and don't claim
a live approval was executed in this demo unless you have, in fact,
rehearsed and confirmed that specific click-through beforehand.

---

## 8. Close: why programmable remittances matter (2:50–3:00)

**Show:** Back to the landing page or a static slide.

**Script:**

> "This isn't a wrapped bank transfer. It's a contract that lets a sender's
> intent survive contact with the recipient's wallet — verifiably, on
> Stellar, for a fraction of a cent. That's Puente."

**Outcome:** Clean close inside the time budget.

---

## Pre-demo checklist

- [ ] Confirm which wallet(s) will be connected on stage and that they hold
      Testnet XLM (and, only if attempting a live submission beyond what
      this script requires, a USDC trustline + balance).
- [ ] Load `/dashboard/bridge/<id>` for a known, already-confirmed bridge
      (bridge 1, or a later one if created before the event) so step 6
      doesn't depend on live network latency.
- [ ] Have the stellar.expert tab pre-opened to the same transaction hash so
      the "click through yourself" offer in step 6 doesn't require typing
      anything live.
- [ ] Rehearse stating the Step 4 and Step 7 limitations verbatim — they are
      the difference between a credible technical demo and an overclaim.
- [ ] If a live signed transaction _will_ be attempted (beyond this
      script's scope), that must be rehearsed and confirmed working in a
      real browser beforehand — this script does not assume or require it.

---

## Wallet rehearsal checklist — for Aryan to perform before relying on a live signed transaction

Nothing below has been performed by any automated process that built this
project — no Freighter extension was available in that environment, and no
real USDC transaction was submitted at any point. This is the precise,
ordered checklist for a human to actually exercise the sign → submit →
confirm path for the first time, well before Demo Day, not live on stage.

1. **Connect Freighter** — install the extension if needed, open it against
   the app's `/login` page.
2. **Verify Stellar Testnet** — in Freighter's own network selector, confirm
   it reads Testnet, not Mainnet or Futurenet. The app will refuse to
   proceed with a signature request if this doesn't match (`WrongNetworkError`),
   but confirm it directly in the wallet first regardless.
3. **Verify the sender's Testnet USDC balance and trustline** — the sender
   account needs an established trustline to the USDC SAC
   (`CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`, issuer
   `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`) and a real
   balance large enough to cover the bucket allocations about to be created.
4. **Verify the recipient's trustline** — the recipient account needs the
   same USDC trustline established before it can ever receive a `spend`.
5. **Create a bridge** — fill in the `/dashboard/create` wizard with the
   sender's own address, a real recipient address, and at least one bucket.
6. **Build unsigned XDR** — click "Create Bridge on Testnet." Confirm the
   app shows the real escrow-amount warning before anything is signed.
7. **Confirm the authorized wallet identity** — before Freighter's prompt
   appears, confirm the app is requesting a signature from the sender's own
   connected address, not a mismatched one — the UI should never let this
   get as far as a mismatched prompt, but verify it anyway the first time.
8. **Sign using Freighter** — approve the prompt.
9. **Submit and poll** — confirm the UI moves through `submitting` and
   lands on either a `pending` or `success` state, never silently closing
   or jumping straight to a claimed success with no hash shown.
10. **Verify the confirmed transaction hash** — copy it and open it directly
    on stellar.expert Testnet to independently confirm `SUCCESS` and the
    `create_bridge` return value, rather than trusting the app's own report
    alone.
11. **Refresh and verify bridge details** — reload the bridge detail page
    and confirm the on-chain panel reads the same allocated/remaining
    figures the transaction just established.
12. **Test approval and reclaim as appropriate** — for an `ApprovalRequired`
    bucket, have the recipient request a spend, copy the request ID, and
    have the sender approve it with their own wallet; for reclaim, this
    requires a bucket whose expiry has already passed.

This checklist was prepared, not executed. Until a human completes it,
treat the live signed-transaction path as implemented-but-unrehearsed, not
proven — see `docs/KNOWN_LIMITATIONS.md`.
