// Resolving a Supabase bridge record to its on-chain PurposeVault bridge.
//
// These are two DIFFERENT identifiers:
//
//   Supabase `bridges.id`  — a UUID, e.g. "3f2c…-…"
//   Contract  `bridge_id`  — a u64 counter, e.g. "1"
//
// They are not interchangeable and neither can be computed from the other. A
// UUID is never cast to a number, and an on-chain id is never guessed from a
// bridge count — two records created in the same block would collide, and any
// failed creation would silently shift every subsequent guess.
//
// The mapping is written by the backend only after the creating transaction is
// confirmed SUCCESS, reading the id from that transaction's own return value.

import type { Bridge, BridgeMetadata } from "@/types";

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isSupabaseBridgeId(value: string): boolean {
  return UUID_RE.test(value);
}

export function isOnChainBridgeId(value: string): boolean {
  return /^\d+$/.test(value);
}

/**
 * The on-chain bridge id for a record, or null when it has not been linked.
 *
 * Null means "this bridge record has no confirmed on-chain bridge yet" — the
 * UI must show it as off-chain rather than inventing an id.
 */
export function getOnChainBridgeId(
  bridge: Pick<Bridge, "metadata"> | { metadata: BridgeMetadata | null },
): string | null {
  const id = bridge.metadata?.onchain_bridge_id;
  if (typeof id !== "string" || !isOnChainBridgeId(id)) return null;
  return id;
}

export function getOnChainTxHash(
  bridge: Pick<Bridge, "metadata"> | { metadata: BridgeMetadata | null },
): string | null {
  const hash = bridge.metadata?.onchain_tx_hash;
  return typeof hash === "string" && /^[0-9a-f]{64}$/i.test(hash) ? hash : null;
}

/** True once the record points at a confirmed on-chain bridge. */
export function isLinkedOnChain(
  bridge: Pick<Bridge, "metadata"> | { metadata: BridgeMetadata | null },
): boolean {
  return getOnChainBridgeId(bridge) !== null;
}
