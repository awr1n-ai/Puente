"use client";

// Recovery UI for "the bridge exists on-chain, but the dashboard link failed".
//
// The headline point this component has to make is that the money already
// moved and the bridge already exists — so the user must NOT create another
// one. Retrying here calls only the link endpoint; it never rebuilds or
// resubmits a contract transaction.

import { useCallback, useEffect, useState } from "react";
import { linkOnChainBridge } from "@/lib/api/contract";
import { clearPendingLink, getPendingLinks, type PendingLink } from "@/lib/bridge/pendingLink";
import { Button } from "@/components/ui/Button";
import { AlertTriangle, CheckCircle2, Copy, ExternalLink } from "lucide-react";

const EXPLORER = "https://stellar.expert/explorer/testnet/tx";

export function PendingLinkRecovery({ onLinked }: { onLinked?: () => void }) {
  const [links, setLinks] = useState<PendingLink[]>([]);

  useEffect(() => {
    setLinks(getPendingLinks());
  }, []);

  const refresh = useCallback(() => setLinks(getPendingLinks()), []);

  if (links.length === 0) return null;

  return (
    <div className="space-y-3 mb-6">
      {links.map((link) => (
        <PendingLinkCard
          key={link.txHash}
          link={link}
          onResolved={() => {
            refresh();
            onLinked?.();
          }}
        />
      ))}
    </div>
  );
}

function PendingLinkCard({ link, onResolved }: { link: PendingLink; onResolved: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [linkedId, setLinkedId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function retry() {
    if (!link.recordId) {
      setError(
        "There is no saved bridge record to link this to. Keep the transaction hash below — the bridge exists on-chain and can be opened directly by its on-chain id.",
      );
      return;
    }
    setBusy(true);
    setError(null);
    try {
      // ONLY the link call. No build-create, no submit, no second transaction.
      const res = await linkOnChainBridge(link.recordId, link.txHash);
      setLinkedId(res.onchain_bridge_id);
      clearPendingLink(link.txHash);
      onResolved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Linking failed again.");
    } finally {
      setBusy(false);
    }
  }

  function copyHash() {
    void navigator.clipboard.writeText(link.txHash);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (linkedId) {
    return (
      <div className="p-4 rounded-xl border border-emerald-500/20 bg-emerald-500/5 flex gap-3">
        <CheckCircle2 className="h-4 w-4 text-emerald-400 flex-shrink-0 mt-0.5" />
        <p className="text-xs text-emerald-300">
          Linked. On-chain bridge id <span className="font-mono font-bold">{linkedId}</span>.
        </p>
      </div>
    );
  }

  return (
    <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10">
      <div className="flex gap-3">
        <AlertTriangle className="h-5 w-5 text-amber-400 flex-shrink-0 mt-0.5" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-amber-200">
            Your bridge was created on-chain — do not create it again
          </p>
          <p className="text-xs text-amber-300/90 mt-1 leading-relaxed">
            The Stellar Testnet transaction succeeded and your USDC is already escrowed in the
            contract. Only the dashboard link failed, so the bridge does not appear in your list
            yet. Retrying below just records the link — it will <strong>not</strong> send another
            transaction or move any more funds.
          </p>

          <p className="text-[11px] text-amber-300/70 mt-2">Reason: {link.reason}</p>

          <div className="mt-3 space-y-1.5 text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-amber-300/70">Transaction:</span>
              <span className="font-mono text-amber-200 break-all">
                {link.txHash.slice(0, 20)}…{link.txHash.slice(-8)}
              </span>
              <button
                onClick={copyHash}
                className="p-1 rounded hover:bg-amber-500/20 text-amber-300"
                aria-label="Copy transaction hash"
              >
                {copied ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
              <a
                href={`${EXPLORER}/${link.txHash}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200"
              >
                View <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            {link.bridgeId && (
              <p className="text-amber-300/70">
                On-chain bridge id:{" "}
                <span className="font-mono font-bold text-amber-200">{link.bridgeId}</span>
              </p>
            )}
          </div>

          {error && <p className="mt-2 text-xs text-red-300">{error}</p>}

          <div className="mt-3 flex items-center gap-3">
            <Button size="sm" onClick={() => void retry()} loading={busy}>
              Retry linking only
            </Button>
            <button
              onClick={() => {
                clearPendingLink(link.txHash);
                onResolved();
              }}
              className="text-[11px] text-amber-300/70 underline hover:no-underline"
            >
              Dismiss (keep a copy of the hash first)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
