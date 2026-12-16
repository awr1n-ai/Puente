'use client';

import Link from 'next/link';
import { formatUSDC } from '@/lib/formatting/currency';
import { formatDate, daysUntilExpiry } from '@/lib/formatting/date';
import { truncateAddress } from '@/lib/formatting/stellar';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import type { Bridge, BridgeStatus } from '@/types';
import { ArrowRight, Calendar, Layers } from 'lucide-react';

function statusVariant(s: BridgeStatus) {
  switch (s) {
    case 'active': return 'active';
    case 'pending': return 'pending';
    case 'completed': return 'completed';
    case 'expired': return 'expired';
    case 'reclaimed': return 'info';
  }
}

export function BridgeCard({ bridge }: { bridge: Bridge }) {
  const days = daysUntilExpiry(bridge.expiry_date);
  const totalSpent = bridge.buckets.reduce((s, b) => s + b.spent_amount, 0);
  const spentPct = bridge.amount > 0 ? Math.round((totalSpent / bridge.amount) * 100) : 0;

  return (
    <Card hover className="p-5">
      <div className="flex items-start justify-between mb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Badge variant={statusVariant(bridge.status)} dot>
              {bridge.status.charAt(0).toUpperCase() + bridge.status.slice(1)}
            </Badge>
            {bridge.buckets.length > 0 && (
              <span className="text-xs text-slate-500 flex items-center gap-1">
                <Layers className="h-3 w-3" />
                {bridge.buckets.length} bucket{bridge.buckets.length > 1 ? 's' : ''}
              </span>
            )}
          </div>
          <h3 className="font-semibold text-white text-sm mt-1">
            {bridge.recipient_name ?? truncateAddress(bridge.recipient_address, 6)}
          </h3>
          {bridge.destination_country && (
            <p className="text-xs text-slate-500">{bridge.destination_country} · {bridge.local_currency ?? bridge.asset_code}</p>
          )}
        </div>
        <div className="text-right">
          <p className="text-xl font-bold text-white">{formatUSDC(bridge.amount)}</p>
          <p className="text-xs text-slate-500">USDC</p>
        </div>
      </div>

      {/* Bucket mini-bars */}
      {bridge.buckets.length > 0 && (
        <div className="mb-4 space-y-1.5">
          {bridge.buckets.slice(0, 3).map((bucket, i) => {
            const pct = bucket.allocated_amount > 0
              ? Math.round((bucket.spent_amount / bucket.allocated_amount) * 100)
              : 0;
            const colors = ['bg-blue-500', 'bg-purple-500', 'bg-emerald-500', 'bg-amber-500'];
            return (
              <div key={bucket.id} className="flex items-center gap-2">
                <span className="text-xs text-slate-500 w-20 truncate">{bucket.name}</span>
                <div className="flex-1 h-1.5 rounded-full bg-white/[0.06]">
                  <div
                    className={`h-full rounded-full ${colors[i % colors.length]}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="text-xs text-slate-500 w-14 text-right">
                  {formatUSDC(bucket.allocated_amount, { compact: true })}
                </span>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex items-center justify-between pt-3 border-t border-white/[0.06]">
        <div className="flex items-center gap-3 text-xs text-slate-500">
          <span className="flex items-center gap-1">
            <Calendar className="h-3 w-3" />
            {formatDate(bridge.created_at)}
          </span>
          {days !== null && (
            <span className={days <= 3 ? 'text-amber-400' : ''}>
              {days === 0 ? 'Expired' : `${days}d left`}
            </span>
          )}
        </div>
        <Link
          href={`/dashboard/bridge/${bridge.id}`}
          className="flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 transition-colors font-medium"
        >
          View <ArrowRight className="h-3 w-3" />
        </Link>
      </div>
    </Card>
  );
}
