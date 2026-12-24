// A Supabase UUID and a contract u64 bridge id are different identifiers.
// These tests pin that they are never conflated or converted.

import test from "node:test";
import assert from "node:assert/strict";

import {
  getOnChainBridgeId,
  getOnChainTxHash,
  isLinkedOnChain,
  isOnChainBridgeId,
  isSupabaseBridgeId,
} from "../src/lib/bridge/onchainId.ts";

const UUID = "3f2c1a4e-9b7d-4c21-8f3a-1d2e3f4a5b6c";
const HASH = "a33fd5bf4dbbfffd15f6526338a3192438180aafe7ba444a77f686edbcf44056";

test("the two id formats are recognised separately", () => {
  assert.equal(isSupabaseBridgeId(UUID), true);
  assert.equal(isOnChainBridgeId(UUID), false, "a UUID is never an on-chain id");

  assert.equal(isOnChainBridgeId("1"), true);
  assert.equal(isOnChainBridgeId("42"), true);
  assert.equal(isSupabaseBridgeId("1"), false);
});

test("an unlinked record yields null, not a guessed id", () => {
  assert.equal(getOnChainBridgeId({ metadata: null }), null);
  assert.equal(getOnChainBridgeId({ metadata: {} }), null);
  assert.equal(isLinkedOnChain({ metadata: {} }), false);
});

test("a linked record returns the stored contract id", () => {
  const metadata = { onchain_bridge_id: "7", onchain_tx_hash: HASH };
  assert.equal(getOnChainBridgeId({ metadata }), "7");
  assert.equal(getOnChainTxHash({ metadata }), HASH);
  assert.equal(isLinkedOnChain({ metadata }), true);
});

test("a non-numeric stored value is rejected rather than passed through", () => {
  // Guards against a UUID having been written into the mapping field.
  assert.equal(getOnChainBridgeId({ metadata: { onchain_bridge_id: UUID } }), null);
  assert.equal(getOnChainBridgeId({ metadata: { onchain_bridge_id: "" } }), null);
  assert.equal(getOnChainBridgeId({ metadata: { onchain_bridge_id: "abc" } }), null);
});

test("a malformed transaction hash is not reported as a link", () => {
  assert.equal(getOnChainTxHash({ metadata: { onchain_tx_hash: "nope" } }), null);
  assert.equal(getOnChainTxHash({ metadata: { onchain_tx_hash: HASH.slice(0, 32) } }), null);
});
