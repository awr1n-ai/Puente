"use client";

import Link from "next/link";
import { useWallet } from "@/lib/wallet/provider";
import { useBridges } from "@/lib/hooks/useBridges";
import { PendingLinkRecovery } from "@/components/contract/PendingLinkRecovery";
import { StatsCard } from "@/components/dashboard/StatsCard";
import { BridgeCard } from "@/components/bridge/BridgeCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { Button } from "@/components/ui/Button";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { formatUSDC } from "@/lib/formatting/currency";
import { truncateAddress } from "@/lib/formatting/stellar";
import { PlusCircle, Layers, DollarSign, Clock, Bell } from "lucide-react";

export default function DashboardPage() {
  const { publicKey } = useWallet();
  const { bridges, loading, error, refresh } = useBridges();

  const activeBridges = bridges.filter((b) => b.status === "active" || b.status === "pending");
  const totalSent = bridges.reduce((s, b) => s + b.amount, 0);
  const totalBuckets = bridges.reduce((s, b) => s + b.buckets.length, 0);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
      {/* A bridge that exists on-chain but is not linked yet. Shown here so a
          refresh or navigation cannot hide it and prompt a duplicate create. */}
      <PendingLinkRecovery onLinked={() => void refresh()} />

      {/* Welcome */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white mb-1">
          Welcome back
          {publicKey && (
            <span className="text-slate-400 font-normal text-lg ml-2">
              · {truncateAddress(publicKey, 5)}
            </span>
          )}
        </h1>
        <p className="text-sm text-slate-500">
          Manage your bridges and track how your funds are being used.
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatsCard
          label="Total Sent"
          value={formatUSDC(totalSent)}
          icon={<DollarSign className="h-5 w-5" />}
          color="blue"
          loading={loading}
        />
        <StatsCard
          label="Active Bridges"
          value={activeBridges.length}
          icon={<Layers className="h-5 w-5" />}
          color="emerald"
          loading={loading}
        />
        <StatsCard
          label="Total Buckets"
          value={totalBuckets}
          icon={<Clock className="h-5 w-5" />}
          color="purple"
          loading={loading}
        />
        <StatsCard
          label="Approvals"
          value="—"
          icon={<Bell className="h-5 w-5" />}
          sub="Approval API pending"
          color="amber"
          loading={loading}
        />
      </div>

      {/* Bridges */}
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-base font-semibold text-white">Your Bridges</h2>
        <Link
          href="/dashboard/create"
          className="inline-flex items-center gap-2 px-3 py-1.5 text-sm h-8 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium transition-colors"
        >
          <PlusCircle className="h-4 w-4" />
          Create Bridge
        </Link>
      </div>

      {error && (
        <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-sm text-red-400">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid sm:grid-cols-2 gap-4">
          {[1, 2, 3].map((i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : bridges.length === 0 ? (
        <EmptyState
          icon={<Layers className="h-8 w-8" />}
          title="No bridges yet"
          description="Create your first bridge to send purpose-based funds to a family member."
          action={{
            label: "Create a Bridge",
            onClick: () => {},
          }}
        />
      ) : (
        <div className="grid sm:grid-cols-2 gap-4">
          {bridges.map((bridge) => (
            <BridgeCard key={bridge.id} bridge={bridge} />
          ))}
        </div>
      )}

      {/* Backend gap notice */}
      <div className="mt-8 p-4 rounded-xl border border-blue-500/20 bg-blue-500/5 text-sm text-blue-300">
        <span className="font-medium">Dev note:</span> Bridges are loaded from localStorage IDs.{" "}
        Once Ayush adds{" "}
        <code className="text-xs bg-white/[0.06] px-1 py-0.5 rounded">
          GET /api/bridges?sender=:address
        </code>
        , this will auto-populate from the backend.
      </div>
    </div>
  );
}
