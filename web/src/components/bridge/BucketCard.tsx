'use client';

import { formatUSDC } from '@/lib/formatting/currency';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Progress } from '@/components/ui/Progress';
import type { Bucket } from '@/types';
import { BUCKET_CATEGORIES } from '@/types';
import { Shield, Unlock, CheckSquare, TrendingDown } from 'lucide-react';

function ruleIcon(rule: Bucket['rule']) {
  switch (rule) {
    case 'Free': return <Unlock className="h-3.5 w-3.5" />;
    case 'MerchantLocked': return <Shield className="h-3.5 w-3.5" />;
    case 'ApprovalRequired': return <CheckSquare className="h-3.5 w-3.5" />;
  }
}

function ruleBadge(rule: Bucket['rule']): 'free' | 'locked' | 'approval' {
  switch (rule) {
    case 'Free': return 'free';
    case 'MerchantLocked': return 'locked';
    case 'ApprovalRequired': return 'approval';
  }
}

const BUCKET_COLORS = ['bg-blue-500', 'bg-purple-500', 'bg-emerald-500', 'bg-amber-500'];

interface BucketCardProps {
  bucket: Bucket;
  index: number;
}

export function BucketCard({ bucket, index }: BucketCardProps) {
  const categoryInfo = BUCKET_CATEGORIES.find((c) => c.value === bucket.category);
  const pct =
    bucket.allocated_amount > 0
      ? Math.round((bucket.spent_amount / bucket.allocated_amount) * 100)
      : 0;
  const color = BUCKET_COLORS[index % BUCKET_COLORS.length];

  return (
    <Card className="overflow-hidden">
      <div className={`h-1 ${color}`} />
      <div className="p-5">
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className={`h-9 w-9 rounded-xl ${color}/15 flex items-center justify-center text-lg`}>
              {categoryInfo?.emoji ?? '📦'}
            </div>
            <div>
              <h3 className="font-semibold text-white text-sm">{bucket.name}</h3>
              <p className="text-xs text-slate-500 capitalize">{categoryInfo?.label ?? bucket.category}</p>
            </div>
          </div>
          <Badge variant={ruleBadge(bucket.rule)}>
            {ruleIcon(bucket.rule)}
            {bucket.rule === 'MerchantLocked' ? 'Locked' :
             bucket.rule === 'ApprovalRequired' ? 'Approval' : 'Free'}
          </Badge>
        </div>

        {/* Amount breakdown */}
        <div className="grid grid-cols-3 gap-3 mb-4">
          <div className="text-center p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.05]">
            <p className="text-xs text-slate-500 mb-1">Allocated</p>
            <p className="text-sm font-bold text-white">{formatUSDC(bucket.allocated_amount)}</p>
          </div>
          <div className="text-center p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.05]">
            <p className="text-xs text-slate-500 mb-1">Spent</p>
            <p className="text-sm font-bold text-amber-400">{formatUSDC(bucket.spent_amount)}</p>
          </div>
          <div className="text-center p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.05]">
            <p className="text-xs text-slate-500 mb-1">Remaining</p>
            <p className="text-sm font-bold text-emerald-400">{formatUSDC(bucket.remaining_amount)}</p>
          </div>
        </div>

        {/* Progress */}
        <div>
          <div className="flex justify-between text-xs text-slate-500 mb-1.5">
            <span className="flex items-center gap-1">
              <TrendingDown className="h-3 w-3" />
              Spent
            </span>
            <span>{pct}%</span>
          </div>
          <Progress
            value={bucket.spent_amount}
            max={bucket.allocated_amount}
            color={pct > 90 ? 'red' : pct > 70 ? 'amber' : 'emerald'}
          />
        </div>

        {/* Meta */}
        {(bucket.daily_limit || bucket.merchants.length > 0) && (
          <div className="mt-4 pt-4 border-t border-white/[0.06] space-y-1.5">
            {bucket.daily_limit && (
              <p className="text-xs text-slate-500">
                Daily limit: <span className="text-slate-300">{formatUSDC(bucket.daily_limit)}</span>
              </p>
            )}
            {bucket.merchants.length > 0 && (
              <p className="text-xs text-slate-500">
                {bucket.merchants.length} approved merchant{bucket.merchants.length > 1 ? 's' : ''}
              </p>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}
