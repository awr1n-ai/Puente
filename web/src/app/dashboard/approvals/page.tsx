'use client';

import { Bell, CheckCircle, XCircle, Info } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';

// Approval endpoints are not yet implemented in the backend.
// This page renders a correct UI structure but shows a clear gap notice.
// The UI is ready to integrate once Ayush adds the approval workflow.

export default function ApprovalsPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white">Approval Requests</h1>
        <p className="text-sm text-slate-500 mt-1">
          Review and approve payment requests from your recipients.
        </p>
      </div>

      {/* API gap notice */}
      <div className="mb-6 p-4 rounded-xl border border-amber-500/20 bg-amber-500/5 flex gap-3">
        <Info className="h-4 w-4 text-amber-400 flex-shrink-0 mt-0.5" />
        <div>
          <p className="text-sm text-amber-300 font-medium">Backend integration pending</p>
          <p className="text-xs text-amber-400/80 mt-0.5 leading-relaxed">
            The approval workflow requires new backend endpoints from Ayush:
            <code className="ml-1 bg-white/[0.08] px-1 py-0.5 rounded text-amber-300">GET /api/approvals/:bridgeId</code> and{' '}
            <code className="bg-white/[0.08] px-1 py-0.5 rounded text-amber-300">POST /api/approvals/:id/approve</code>.
            The UI is ready to wire up once these are available.
          </p>
        </div>
      </div>

      {/* Example of how approval cards will look (UI demo only) */}
      <div className="mb-4">
        <div className="flex items-center gap-2 mb-4">
          <h2 className="text-sm font-semibold text-white">Pending</h2>
          <Badge variant="pending">0</Badge>
          <span className="text-xs text-slate-600 ml-auto italic">(UI preview — no live data)</span>
        </div>

        {/* Demo card */}
        <Card className="p-5 opacity-40 pointer-events-none">
          <div className="flex items-start gap-4">
            <div className="h-10 w-10 rounded-xl bg-purple-500/15 flex items-center justify-center flex-shrink-0 text-lg">
              👩
            </div>
            <div className="flex-1">
              <div className="flex items-start justify-between mb-1">
                <div>
                  <p className="text-sm font-semibold text-white">Mẹ wants to pay</p>
                  <p className="text-xs text-slate-500">Hanoi General Hospital</p>
                </div>
                <div className="text-right">
                  <p className="text-lg font-bold text-white">$85.00</p>
                  <p className="text-xs text-slate-500">USDC</p>
                </div>
              </div>
              <div className="flex items-center gap-2 mt-2">
                <Badge variant="approval">Medicine bucket</Badge>
                <span className="text-xs text-slate-500">Requested 2 mins ago</span>
              </div>
              <div className="flex gap-2 mt-4">
                <Button size="sm" variant="primary" leftIcon={<CheckCircle className="h-3.5 w-3.5" />}>
                  Approve
                </Button>
                <Button size="sm" variant="danger" leftIcon={<XCircle className="h-3.5 w-3.5" />}>
                  Decline
                </Button>
              </div>
            </div>
          </div>
        </Card>
      </div>

      <EmptyState
        icon={<Bell className="h-8 w-8" />}
        title="No pending approvals"
        description="When a recipient requests an approval-required payment, it will appear here."
      />
    </div>
  );
}
