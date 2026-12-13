'use client';

import { useEffect, useState } from 'react';
import { getTransactions } from '@/lib/api/transactions';
import { PageSpinner } from '@/components/ui/Spinner';
import { EmptyState } from '@/components/ui/EmptyState';
import { Badge } from '@/components/ui/Badge';
import { formatDateTime } from '@/lib/formatting/date';
import { formatUSDC } from '@/lib/formatting/currency';
import { stellarExpertUrl } from '@/lib/formatting/stellar';
import type { Transaction, TransactionStatus } from '@/types';
import { Activity, ExternalLink, ArrowUpRight, ArrowDownLeft } from 'lucide-react';

function statusVariant(s: TransactionStatus) {
  switch (s) {
    case 'confirmed': return 'active';
    case 'pending': return 'pending';
    case 'failed': return 'error';
  }
}

function railLabel(rail: Transaction['rail']) {
  switch (rail) {
    case 'bridge': return 'Bridge';
    case 'gaian': return 'Gaian';
    case 'stellar_soroban': return 'On-chain';
    case 'direct': return 'Direct';
  }
}

export default function ActivityPage() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getTransactions(100)
      .then(setTransactions)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load activity'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white">Activity</h1>
        <p className="text-sm text-slate-500 mt-1">All transactions across your bridges and escrows.</p>
      </div>

      {loading && <PageSpinner />}

      {error && (
        <div className="p-4 rounded-xl border border-red-500/20 bg-red-500/10 text-sm text-red-300">
          {error}
        </div>
      )}

      {!loading && transactions.length === 0 && !error && (
        <EmptyState
          icon={<Activity className="h-8 w-8" />}
          title="No activity yet"
          description="Transactions will appear here as you create bridges and make payments."
        />
      )}

      {!loading && transactions.length > 0 && (
        <div className="space-y-2">
          {transactions.map((tx) => (
            <div
              key={tx.id}
              className="flex items-center gap-4 p-4 rounded-2xl border border-white/[0.07] bg-surface-1 hover:bg-surface-2 transition-colors"
            >
              <div className={`h-9 w-9 rounded-xl flex items-center justify-center flex-shrink-0 ${
                tx.direction === 'outbound' ? 'bg-red-500/10 text-red-400' : 'bg-emerald-500/10 text-emerald-400'
              }`}>
                {tx.direction === 'outbound'
                  ? <ArrowUpRight className="h-4.5 w-4.5" />
                  : <ArrowDownLeft className="h-4.5 w-4.5" />
                }
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="text-sm font-medium text-white capitalize">
                    {tx.direction} · {railLabel(tx.rail)}
                  </span>
                  <Badge variant={statusVariant(tx.status)}>{tx.status}</Badge>
                </div>
                <p className="text-xs text-slate-500">
                  {formatDateTime(tx.created_at)}
                  {tx.bridge_id && (
                    <span className="ml-2 font-mono text-slate-600">
                      Bridge: {tx.bridge_id.slice(0, 8)}…
                    </span>
                  )}
                </p>
              </div>

              <div className="text-right flex-shrink-0">
                {tx.amount != null && (
                  <p className={`text-sm font-bold ${tx.direction === 'outbound' ? 'text-red-400' : 'text-emerald-400'}`}>
                    {tx.direction === 'outbound' ? '−' : '+'}{formatUSDC(tx.amount)}
                  </p>
                )}
                {tx.tx_hash ? (
                  <a
                    href={stellarExpertUrl(tx.tx_hash)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 text-xs text-blue-400 hover:text-blue-300 transition-colors mt-0.5"
                  >
                    View <ExternalLink className="h-3 w-3" />
                  </a>
                ) : (
                  <p className="text-xs text-slate-600 mt-0.5">No on-chain hash</p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
