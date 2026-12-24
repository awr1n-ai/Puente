// Wallet authorization and recovery-state tests.
// No real wallet, no signing, no network.

import test from "node:test";
import assert from "node:assert/strict";

import { walletAuthorizationError } from "../src/lib/wallet/authorization.ts";
import {
  clearPendingLink,
  getPendingLinks,
  savePendingLink,
} from "../src/lib/bridge/pendingLink.ts";

const SENDER = "GAM2NCUTORBSS5IBZUEDXSUV3A6OPHCWRUGCPJJVPUDG34QQRK5ZA5OK";
const RECIPIENT = "GBM7FMMKPIL62E6H6SQFC2DA3AJOUSHIHBSRAPFGF67EXTCPBSQLGTQM";
const HASH = "a33fd5bf4dbbfffd15f6526338a3192438180aafe7ba444a77f686edbcf44056";
const HASH2 = "5d7c8418935553ee6a4edf5b678798c91e3721476ed66ad5ee19d8422c0a69d4";

// ---- Authorization -----------------------------------------------------

test("a disconnected wallet cannot authorize anything", () => {
  const err = walletAuthorizationError(null, SENDER);
  assert.notEqual(err, null);
  assert.match(err as string, /not connected/i);
});

test("the matching wallet is allowed", () => {
  assert.equal(walletAuthorizationError(SENDER, SENDER), null);
  assert.equal(walletAuthorizationError(RECIPIENT, RECIPIENT), null);
});

test("sender and recipient roles are not interchangeable", () => {
  // The recipient may not authorize a sender-only action (reclaim/approve)…
  const asSender = walletAuthorizationError(RECIPIENT, SENDER);
  assert.notEqual(asSender, null);
  assert.match(asSender as string, new RegExp(SENDER));

  // …nor the sender a recipient-only action (spend/allowlist).
  const asRecipient = walletAuthorizationError(SENDER, RECIPIENT);
  assert.notEqual(asRecipient, null);
  assert.match(asRecipient as string, new RegExp(RECIPIENT));
});

test("the error names the required wallet so the user can switch accounts", () => {
  const err = walletAuthorizationError(RECIPIENT, SENDER) as string;
  assert.match(err, new RegExp(SENDER), "names the wallet that is required");
  assert.match(err, new RegExp(RECIPIENT), "names the wallet that is connected");
  assert.match(err, /Freighter/);
});

test("a near-miss address is rejected, not fuzzy-matched", () => {
  const almost = SENDER.slice(0, -1) + "X";
  assert.notEqual(walletAuthorizationError(almost, SENDER), null);
});

// ---- Pending-link recovery state ---------------------------------------

function withLocalStorage(fn: () => void) {
  const store = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
  (globalThis as { window?: unknown }).window = globalThis;
  try {
    fn();
  } finally {
    delete (globalThis as { localStorage?: unknown }).localStorage;
    delete (globalThis as { window?: unknown }).window;
  }
}

test("a confirmed-but-unlinked transaction is persisted for recovery", () => {
  withLocalStorage(() => {
    savePendingLink({
      recordId: "rec-1",
      txHash: HASH,
      bridgeId: "1",
      reason: "link failed",
    });

    const links = getPendingLinks();
    assert.equal(links.length, 1);
    assert.equal(links[0].txHash, HASH);
    assert.equal(links[0].bridgeId, "1");
    assert.equal(typeof links[0].savedAt, "string");
  });
});

test("saving the same transaction twice does not duplicate it", () => {
  withLocalStorage(() => {
    savePendingLink({ recordId: "rec-1", txHash: HASH, bridgeId: "1", reason: "first" });
    savePendingLink({ recordId: "rec-1", txHash: HASH, bridgeId: "1", reason: "second" });

    const links = getPendingLinks();
    assert.equal(links.length, 1);
    assert.equal(links[0].reason, "second", "the newest reason wins");
  });
});

test("multiple distinct pending links are kept", () => {
  withLocalStorage(() => {
    savePendingLink({ recordId: "a", txHash: HASH, bridgeId: "1", reason: "x" });
    savePendingLink({ recordId: "b", txHash: HASH2, bridgeId: "2", reason: "y" });
    assert.equal(getPendingLinks().length, 2);
  });
});

test("clearing removes only the resolved transaction", () => {
  withLocalStorage(() => {
    savePendingLink({ recordId: "a", txHash: HASH, bridgeId: "1", reason: "x" });
    savePendingLink({ recordId: "b", txHash: HASH2, bridgeId: "2", reason: "y" });

    clearPendingLink(HASH);
    const left = getPendingLinks();
    assert.equal(left.length, 1);
    assert.equal(left[0].txHash, HASH2);
  });
});

test("corrupt stored data degrades to empty rather than throwing", () => {
  withLocalStorage(() => {
    localStorage.setItem("puente_pending_onchain_links", "not json at all");
    assert.deepEqual(getPendingLinks(), []);

    localStorage.setItem("puente_pending_onchain_links", JSON.stringify([{ nope: true }]));
    assert.deepEqual(getPendingLinks(), [], "entries without a valid hash are dropped");
  });
});

test("a pending link can be recorded with no Supabase record at all", () => {
  withLocalStorage(() => {
    savePendingLink({ recordId: null, txHash: HASH, bridgeId: "3", reason: "db down" });
    const links = getPendingLinks();
    assert.equal(links[0].recordId, null);
    assert.equal(links[0].bridgeId, "3", "the on-chain id is still preserved");
  });
});
