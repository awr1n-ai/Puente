"use client";

import Link from "next/link";
import { Bell, CheckCircle, XCircle, Info } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";

// The real ApprovalRequired flow is implemented on-chain (request_spend /
// approve_spend via /api/contract) and lives on each bridge's detail page,
// inside its ApprovalRequired buckets — see
// web/src/components/contract/OnChainBridgePanel.tsx. There is no contract
// getter that lists pending requests across bridges, so a global inbox like
// this page cannot be built honestly without inventing one. This page
// explains that and links to where the real flow actually is, rather than
// claiming the feature needs backend work it does not.

export default function ApprovalsPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white">Approval Requests</h1>
        <p className="text-sm text-slate-500 mt-1">
          Review and approve payment requests from your recipients.
        </p>
      </div>

      {/* Honest limitation notice — the feature IS implemented, just not as
          a cross-bridge inbox. */}
      <div className="mb-6 p-4 rounded-xl border border-blue-500/20 bg-blue-500/5 flex gap-3">
        <Info className="h-4 w-4 text-blue-400 flex-shrink-0 mt-0.5" />
        <div>
          <p className="text-sm text-blue-300 font-medium">
            Approvals happen per bridge, not in a global inbox
          </p>
          <p className="text-xs text-blue-400/80 mt-0.5 leading-relaxed">
            The PurposeVault contract has no way to list pending requests across all bridges, so
            this page cannot show a live feed without inventing one. The real flow is fully
            implemented: open a bridge with an <strong>ApprovalRequired</strong> bucket, and you
            will see &ldquo;Request spend&rdquo; (recipient) and &ldquo;Approve request&rdquo;
            (sender) actions there, each requiring the correct wallet&apos;s signature. The
            recipient must share the resulting request id with the sender manually — the contract
            provides no automatic discovery.
          </p>
          <Link
            href="/dashboard"
            className="inline-block mt-2 text-xs text-blue-300 underline hover:no-underline"
          >
            Go to your bridges →
          </Link>
        </div>
      </div>

      {/* Illustrative mock of what a request looks like at the per-bridge
          location described above. Explicitly labelled and disabled so it
          can never be mistaken for a real pending request. */}
      <div className="mb-4">
        <div className="flex items-center gap-2 mb-4">
          <h2 className="text-sm font-semibold text-white">Example (not real data)</h2>
          <span className="text-xs text-slate-600 ml-auto italic">
            illustration only — see a bridge&apos;s detail page for the real flow
          </span>
        </div>

        {/* Mock card — fabricated name/amount/merchant, never fetched from anywhere */}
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
                <Button
                  size="sm"
                  variant="primary"
                  leftIcon={<CheckCircle className="h-3.5 w-3.5" />}
                >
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
        title="This page does not list live requests"
        description="Open the relevant bridge's detail page to see and act on its real ApprovalRequired requests."
      />
    </div>
  );
}
