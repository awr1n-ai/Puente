"use client";

// Honest status reporting for a wallet-signed contract transaction.
//
// Deliberately distinguishes, and never conflates:
//   building            — asking the backend to simulate and build
//   awaiting-signature  — waiting on Freighter (nothing submitted yet)
//   submitting          — sent to the network, polling
//   pending             — accepted but not yet in a ledger (NOT success)
//   success             — the network reported SUCCESS
//   error               — rejected, with the contract code where there is one

import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  PenLine,
  XCircle,
} from "lucide-react";
import type { ActionOutcome } from "@/lib/wallet/useContractAction";

const EXPLORER = "https://stellar.expert/explorer/testnet/tx";

export function TransactionStatus({
  outcome,
  idleHint,
}: {
  outcome: ActionOutcome;
  idleHint?: string;
}) {
  const { phase } = outcome;

  if (phase === "idle") {
    return idleHint ? <p className="text-xs text-slate-500">{idleHint}</p> : null;
  }

  if (phase === "building" || phase === "submitting") {
    return (
      <Row tone="info" icon={<Loader2 className="h-4 w-4 animate-spin" />}>
        {phase === "building"
          ? "Simulating against the contract and building the transaction…"
          : "Submitting to Stellar Testnet and waiting for confirmation…"}
      </Row>
    );
  }

  if (phase === "awaiting-signature") {
    return (
      <Row tone="info" icon={<PenLine className="h-4 w-4" />}>
        Approve the transaction in Freighter. Nothing has been submitted yet.
      </Row>
    );
  }

  if (phase === "cancelled") {
    return (
      <Row tone="warn" icon={<XCircle className="h-4 w-4" />}>
        {outcome.error ?? "Cancelled in Freighter."} Nothing was submitted and no funds moved.
      </Row>
    );
  }

  if (phase === "pending") {
    return (
      <div className="space-y-2">
        <Row tone="warn" icon={<Clock className="h-4 w-4" />}>
          Submitted but <strong>not yet confirmed</strong>. {outcome.error}
        </Row>
        {outcome.hash && <HashLink hash={outcome.hash} />}
      </div>
    );
  }

  if (phase === "success") {
    return (
      <div className="space-y-2">
        <Row tone="ok" icon={<CheckCircle2 className="h-4 w-4" />}>
          Confirmed on Stellar Testnet
          {outcome.ledger !== null && (
            <span className="text-emerald-500/70"> · ledger {outcome.ledger}</span>
          )}
          {outcome.returnValue !== null && (
            <span className="text-emerald-500/70"> · returned {outcome.returnValue}</span>
          )}
        </Row>
        {outcome.hash && <HashLink hash={outcome.hash} />}
        {outcome.warnings.map((w) => (
          <Row key={w} tone="warn" icon={<AlertCircle className="h-4 w-4" />}>
            {w}
          </Row>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <Row tone="error" icon={<AlertCircle className="h-4 w-4" />}>
        {outcome.error ?? "The transaction failed."}
        {outcome.contractErrorCode !== null && (
          <span className="block mt-1 font-mono text-[11px] text-red-400/80">
            Contract error #{outcome.contractErrorCode}
            {outcome.contractErrorName ? ` · ${outcome.contractErrorName}` : ""}
          </span>
        )}
      </Row>
      {outcome.hash && <HashLink hash={outcome.hash} />}
    </div>
  );
}

function HashLink({ hash }: { hash: string }) {
  return (
    <a
      href={`${EXPLORER}/${hash}`}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 text-xs font-mono text-blue-400 hover:text-blue-300 transition-colors break-all"
    >
      {hash.slice(0, 16)}…{hash.slice(-8)}
      <ExternalLink className="h-3 w-3 flex-shrink-0" />
    </a>
  );
}

const TONES = {
  info: "border-blue-500/20 bg-blue-500/5 text-blue-300",
  ok: "border-emerald-500/20 bg-emerald-500/5 text-emerald-300",
  warn: "border-amber-500/20 bg-amber-500/5 text-amber-300",
  error: "border-red-500/20 bg-red-500/10 text-red-300",
} as const;

function Row({
  tone,
  icon,
  children,
}: {
  tone: keyof typeof TONES;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className={`flex gap-2.5 p-3 rounded-xl border text-xs leading-relaxed ${TONES[tone]}`}>
      <span className="flex-shrink-0 mt-0.5">{icon}</span>
      <div>{children}</div>
    </div>
  );
}
