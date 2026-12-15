'use client';

import { useEffect, useState } from 'react';
import { useWallet } from '@/lib/wallet/provider';
import { useBridges } from '@/lib/hooks/useBridges';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Progress } from '@/components/ui/Progress';
import { PageSpinner } from '@/components/ui/Spinner';
import { formatUSDC } from '@/lib/formatting/currency';
import { BUCKET_CATEGORIES } from '@/types';
import type { Bridge, Bucket } from '@/types';
import { ScanLine, Layers, AlertTriangle, ChevronRight, Unlock, Shield, CheckSquare } from 'lucide-react';
import Link from 'next/link';

const BUCKET_COLORS = ['bg-blue-500', 'bg-purple-500', 'bg-emerald-500', 'bg-amber-500'];

function RuleIcon({ rule }: { rule: Bucket['rule'] }) {
  switch (rule) {
    case 'Free': return <Unlock className="h-3.5 w-3.5" />;
    case 'MerchantLocked': return <Shield className="h-3.5 w-3.5" />;
    case 'ApprovalRequired': return <CheckSquare className="h-3.5 w-3.5" />;
  }
}

function RecipientBucketCard({ bucket, colorClass }: { bucket: Bucket; colorClass: string }) {
  const cat = BUCKET_CATEGORIES.find((c) => c.value === bucket.category);
  const pct = bucket.allocated_amount > 0
    ? Math.round((bucket.spent_amount / bucket.allocated_amount) * 100)
    : 0;

  return (
    <div className={`rounded-2xl border border-white/[0.07] bg-surface-1 overflow-hidden`}>
      <div className={`h-1.5 ${colorClass}`} />
      <div className="p-5">
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <span className="text-2xl">{cat?.emoji ?? '📦'}</span>
            <div>
              <p className="font-semibold text-white">{bucket.name}</p>
              <p className="text-xs text-slate-500">{cat?.label ?? bucket.category}</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-xl font-bold text-white">{formatUSDC(bucket.remaining_amount)}</p>
            <p className="text-xs text-slate-500">available</p>
          </div>
        </div>

        <Progress value={bucket.spent_amount} max={bucket.allocated_amount} />
        <div className="flex justify-between text-xs text-slate-500 mt-1.5">
          <span>Spent: {formatUSDC(bucket.spent_amount)}</span>
          <span>of {formatUSDC(bucket.allocated_amount)}</span>
        </div>

        <div className="mt-4 p-3 rounded-xl bg-white/[0.03] border border-white/[0.05]">
          <div className="flex items-center gap-2 text-xs">
            <RuleIcon rule={bucket.rule} />
            <span className="text-slate-300 font-medium">
              {bucket.rule === 'Free' && 'Free spending — pay anywhere'}
              {bucket.rule === 'MerchantLocked' && `Approved merchants only (${bucket.merchants.length})`}
              {bucket.rule === 'ApprovalRequired' && 'Requires sender approval'}
            </span>
          </div>
          {bucket.daily_limit && (
            <p className="text-xs text-slate-500 mt-1">Daily limit: {formatUSDC(bucket.daily_limit)}</p>
          )}
        </div>

        <Link
          href="/recipient/scan"
          className="mt-4 w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors"
        >
          <ScanLine className="h-4 w-4" />
          Pay from this bucket
        </Link>
      </div>
    </div>
  );
}

export default function RecipientPage() {
  const { connected, publicKey, connect, connecting } = useWallet();
  const { bridges, loading } = useBridges();

  // For recipient, show bridges where recipient_address matches wallet
  const myBridges = bridges.filter(
    (b) => !publicKey || b.recipient_address === publicKey
  );
  const totalAvailable = myBridges.reduce((s, b) =>
    s + b.buckets.reduce((bs, bk) => bs + bk.remaining_amount, 0), 0
  );

  if (!connected) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[70vh] px-6 text-center">
        <div className="h-16 w-16 rounded-2xl bg-blue-500/15 flex items-center justify-center mx-auto mb-5">
          <Layers className="h-8 w-8 text-blue-400" />
        </div>
        <h2 className="text-xl font-bold text-white mb-2">Connect your wallet</h2>
        <p className="text-sm text-slate-400 mb-6 max-w-xs">
          Connect your Freighter wallet to see the funds that have been sent to you.
        </p>
        <Button onClick={connect} loading={connecting} size="lg">
          Connect Wallet
        </Button>
      </div>
    );
  }

  if (loading) return <PageSpinner />;

  return (
    <div className="px-4 py-6">
      {/* Balance summary */}
      <div className="rounded-2xl bg-gradient-to-br from-blue-600/20 to-blue-800/10 border border-blue-500/20 p-6 mb-6">
        <p className="text-sm text-blue-300 mb-1">Total available to spend</p>
        <p className="text-4xl font-bold text-white mb-1">{formatUSDC(totalAvailable)}</p>
        <p className="text-sm text-blue-400/70">
          across {myBridges.reduce((s, b) => s + b.buckets.length, 0)} bucket{myBridges.reduce((s, b) => s + b.buckets.length, 0) !== 1 ? 's' : ''}
        </p>

        <Link
          href="/recipient/scan"
          className="mt-5 inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm transition-colors"
        >
          <ScanLine className="h-4 w-4" />
          Scan & Pay
        </Link>
      </div>

      {myBridges.length === 0 ? (
        <div className="text-center py-12">
          <div className="h-14 w-14 rounded-2xl bg-white/[0.04] flex items-center justify-center mx-auto mb-4">
            <AlertTriangle className="h-7 w-7 text-slate-500" />
          </div>
          <p className="font-semibold text-white mb-1">No funds received yet</p>
          <p className="text-sm text-slate-500 max-w-xs mx-auto">
            Ask the person sending you money to create a Bridge with your wallet address.
          </p>
        </div>
      ) : (
        <>
          <h2 className="text-sm font-semibold text-white mb-4">Your spending buckets</h2>
          <div className="space-y-4">
            {myBridges.flatMap((bridge) =>
              bridge.buckets.map((bucket, bi) => (
                <RecipientBucketCard
                  key={bucket.id}
                  bucket={bucket}
                  colorClass={BUCKET_COLORS[bi % BUCKET_COLORS.length]}
                />
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}
