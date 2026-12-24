"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { getBridge } from "@/lib/api/bridges";
import { OnChainBridgePanel } from "@/components/contract/OnChainBridgePanel";
import { getOnChainBridgeId } from "@/lib/bridge/onchainId";
import { BucketCard } from "@/components/bridge/BucketCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { PageSpinner } from "@/components/ui/Spinner";
import { formatUSDC } from "@/lib/formatting/currency";
import { formatDate } from "@/lib/formatting/date";
import { truncateAddress, stellarExpertUrl } from "@/lib/formatting/stellar";
import type { Bridge } from "@/types";
import {
  ChevronLeft,
  ExternalLink,
  Copy,
  CheckCircle,
  Calendar,
  ArrowRightLeft,
  Info,
} from "lucide-react";

export default function BridgeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [bridge, setBridge] = useState<Bridge | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    getBridge(id)
      .then(setBridge)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load bridge"))
      .finally(() => setLoading(false));
  }, [id]);

  function copyId() {
    if (!bridge) return;
    navigator.clipboard.writeText(bridge.id);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (loading)
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        <PageSpinner />
      </div>
    );

  if (error || !bridge) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        <div className="p-6 rounded-2xl border border-red-500/20 bg-red-500/10 text-red-300">
          {error ?? "Bridge not found"}
        </div>
      </div>
    );
  }

  // The contract's u64 id, or null when this record has no confirmed on-chain
  // bridge. Never derived from the Supabase UUID.
  const onChainBridgeId = getOnChainBridgeId(bridge);

  const spentTotal = bridge.buckets.reduce((s, b) => s + b.spent_amount, 0);
  const remaining = bridge.amount - spentTotal;
  const spentPct = bridge.amount > 0 ? Math.round((spentTotal / bridge.amount) * 100) : 0;

  const statusVariant =
    bridge.status === "active"
      ? "active"
      : bridge.status === "pending"
        ? "pending"
        : bridge.status === "completed"
          ? "completed"
          : bridge.status === "expired"
            ? "expired"
            : "info";

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
      {/* Header */}
      <div className="mb-8">
        <button
          onClick={() => router.back()}
          className="flex items-center gap-1.5 text-sm text-slate-400 hover:text-white mb-4 transition-colors"
        >
          <ChevronLeft className="h-4 w-4" />
          Back to dashboard
        </button>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <h1 className="text-2xl font-bold text-white">
                {bridge.recipient_name ?? truncateAddress(bridge.recipient_address, 6)}
              </h1>
              <Badge variant={statusVariant} dot>
                {bridge.status.charAt(0).toUpperCase() + bridge.status.slice(1)}
              </Badge>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono text-slate-500">{bridge.id.slice(0, 16)}…</span>
              <button
                onClick={copyId}
                className="p-1 rounded hover:bg-white/[0.07] text-slate-500 hover:text-white transition-colors"
              >
                {copied ? (
                  <CheckCircle className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>

          <div className="text-right">
            <p className="text-3xl font-bold text-white">{formatUSDC(bridge.amount)}</p>
            <p className="text-sm text-slate-500 mt-0.5">USDC · {bridge.asset_code}</p>
          </div>
        </div>
      </div>

      {/* Real on-chain state, when this record has a confirmed on-chain bridge */}
      <div className="mb-8">
        {onChainBridgeId ? (
          <OnChainBridgePanel onChainBridgeId={onChainBridgeId} />
        ) : (
          <div className="p-4 rounded-xl border border-amber-500/20 bg-amber-500/5 flex gap-3">
            <Info className="h-4 w-4 text-amber-400 flex-shrink-0 mt-0.5" />
            <div className="text-xs text-amber-300 leading-relaxed">
              <p className="font-medium">This bridge record is not linked to an on-chain bridge.</p>
              <p className="mt-1 text-amber-300/80">
                The figures below come from the Supabase record only — they are an intent, not
                on-chain state. A bridge is linked once its{" "}
                <code className="font-mono">create_bridge</code> transaction is confirmed on Stellar
                Testnet.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Off-chain record (Supabase) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {[
          { label: "Total amount", value: formatUSDC(bridge.amount), color: "text-white" },
          { label: "Spent", value: formatUSDC(spentTotal), color: "text-amber-400" },
          { label: "Remaining", value: formatUSDC(remaining), color: "text-emerald-400" },
          {
            label: `${spentPct}% spent`,
            value: `${bridge.buckets.length} buckets`,
            color: "text-blue-400",
          },
        ].map(({ label, value, color }) => (
          <div key={label} className="rounded-2xl border border-white/[0.07] bg-surface-1 p-4">
            <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">{label}</p>
            <p className={`text-lg font-bold ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      {/* Bridge metadata */}
      <div className="rounded-2xl border border-white/[0.07] bg-surface-1 p-6 mb-8">
        <h2 className="text-sm font-semibold text-white mb-4">Bridge details</h2>
        <div className="grid sm:grid-cols-2 gap-4 text-sm">
          <div>
            <p className="text-xs text-slate-500 mb-1">Sender</p>
            <p className="font-mono text-slate-300">{truncateAddress(bridge.sender_address)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500 mb-1">Recipient</p>
            <p className="font-mono text-slate-300">{truncateAddress(bridge.recipient_address)}</p>
          </div>
          <div className="flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 text-slate-500" />
            <div>
              <p className="text-xs text-slate-500">Created</p>
              <p className="text-slate-300">{formatDate(bridge.created_at)}</p>
            </div>
          </div>
          {bridge.expiry_date && (
            <div className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-slate-500" />
              <div>
                <p className="text-xs text-slate-500">Expires</p>
                <p className="text-slate-300">{formatDate(bridge.expiry_date)}</p>
              </div>
            </div>
          )}
          {bridge.destination_country && (
            <div>
              <p className="text-xs text-slate-500 mb-1">Destination</p>
              <p className="text-slate-300">
                {bridge.destination_country} · {bridge.local_currency}
              </p>
            </div>
          )}
          <div className="flex items-center gap-1.5">
            <ArrowRightLeft className="h-3.5 w-3.5 text-slate-500" />
            <div>
              <p className="text-xs text-slate-500">Chain</p>
              <p className="text-slate-300">
                {bridge.source_chain} → {bridge.destination_chain}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Buckets */}
      <div className="mb-8">
        <h2 className="text-base font-semibold text-white mb-4">
          Spending buckets ({bridge.buckets.length})
        </h2>

        {bridge.buckets.length === 0 ? (
          <div className="p-6 rounded-2xl border border-white/[0.07] bg-surface-1 text-center text-sm text-slate-500">
            No bucket data available. Buckets are set at bridge creation.
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-4">
            {bridge.buckets.map((bucket, i) => (
              <BucketCard key={bucket.id} bucket={bucket} index={i} />
            ))}
          </div>
        )}
      </div>

      {/* On-chain notice */}
      <div className="p-4 rounded-xl border border-blue-500/20 bg-blue-500/5 flex gap-3">
        <Info className="h-4 w-4 text-blue-400 flex-shrink-0 mt-0.5" />
        <div>
          <p className="text-xs text-blue-300 font-medium mb-1">Off-chain record (testnet)</p>
          <p className="text-xs text-blue-400/70 leading-relaxed">
            This bridge is currently stored in Supabase only. On-chain enforcement via PurposeVault
            will be available once the smart contract is deployed by Aryan. Spent amounts shown are
            from off-chain records.
          </p>
        </div>
      </div>
    </div>
  );
}
