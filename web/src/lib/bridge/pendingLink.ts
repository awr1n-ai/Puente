// Recovery state for the dangerous case: the on-chain create_bridge
// transaction SUCCEEDED, but linking it to the Supabase record did not.
//
// Without this, the dashboard looks like nothing happened and the user is
// tempted to create another bridge — escrowing a second lot of real USDC for a
// bridge they already own. The successful transaction hash is therefore
// persisted locally the moment the network confirms, before any linking is
// attempted, so a refresh or a crash cannot lose it.
//
// Retrying a pending link calls ONLY the link endpoint. It never rebuilds or
// resubmits a contract transaction.

const STORAGE_KEY = "puente_pending_onchain_links";

export interface PendingLink {
  /** Supabase bridge record UUID, or null when the record was never created. */
  recordId: string | null;
  /** The confirmed create_bridge transaction. This is the thing worth keeping. */
  txHash: string;
  /** Bridge id reported by the transaction, when known. */
  bridgeId: string | null;
  /** Why the link did not complete, for display. */
  reason: string;
  /** ISO timestamp, so stale entries are identifiable. */
  savedAt: string;
}

function read(): PendingLink[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p): p is PendingLink =>
        typeof p === "object" &&
        p !== null &&
        typeof (p as PendingLink).txHash === "string" &&
        /^[0-9a-f]{64}$/i.test((p as PendingLink).txHash),
    );
  } catch {
    return [];
  }
}

function write(links: PendingLink[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(links));
  } catch {
    // A full or unavailable localStorage must not break the flow; the hash is
    // still shown on screen for the user to copy.
  }
}

export function savePendingLink(entry: Omit<PendingLink, "savedAt">): void {
  const existing = read().filter((p) => p.txHash.toLowerCase() !== entry.txHash.toLowerCase());
  write([{ ...entry, savedAt: new Date().toISOString() }, ...existing]);
}

export function getPendingLinks(): PendingLink[] {
  return read();
}

export function clearPendingLink(txHash: string): void {
  write(read().filter((p) => p.txHash.toLowerCase() !== txHash.toLowerCase()));
}
