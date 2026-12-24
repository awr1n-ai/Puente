"use client";

// Live PurposeVault state for one on-chain bridge, plus the actions the
// connected wallet is actually allowed to authorize.
//
// Everything shown here is read from the deployed contract. Nothing is mocked,
// no balance is invented, and local-currency amounts are shown as unavailable
// because this deployment has no oracle configured.

import { useCallback, useEffect, useState } from "react";
import {
  buildApproveSpend,
  buildReclaim,
  buildRequestSpend,
  buildSetAllowlist,
  buildSpend,
  getOnChainBridge,
  getQuoteLocal,
} from "@/lib/api/contract";
import { useWallet } from "@/lib/wallet/provider";
import { useContractAction } from "@/lib/wallet/useContractAction";
import { TransactionStatus } from "./TransactionStatus";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { PageSpinner } from "@/components/ui/Spinner";
import { displayUsdc, isValidUsdcAmount } from "@/lib/formatting/money";
import { truncateAddress } from "@/lib/formatting/stellar";
import type { OnChainBridge, OnChainBucket, QuoteLocalResponse } from "@puente/shared";
import { AlertCircle, Check, Copy, RefreshCw, ShieldCheck, ShieldAlert, Info } from "lucide-react";

type ActionKind = "spend" | "request_spend" | "approve_spend" | "set_allowlist" | "reclaim";

export function OnChainBridgePanel({ onChainBridgeId }: { onChainBridgeId: string }) {
  const { publicKey, connected } = useWallet();
  const [bridge, setBridge] = useState<OnChainBridge | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<{ bucketId: number; kind: ActionKind } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getOnChainBridge(onChainBridgeId);
      setBridge(res.bridge);
    } catch (err) {
      // An RPC failure must stay visible, not be swallowed into an empty state.
      setError(err instanceof Error ? err.message : "Failed to read the contract");
    } finally {
      setLoading(false);
    }
  }, [onChainBridgeId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <PageSpinner />;

  if (error || !bridge) {
    return (
      <div className="p-4 rounded-xl border border-red-500/20 bg-red-500/10 flex gap-3">
        <AlertCircle className="h-4 w-4 text-red-400 flex-shrink-0 mt-0.5" />
        <div className="text-sm text-red-300">
          <p className="font-medium">Could not read bridge {onChainBridgeId} from the contract.</p>
          <p className="text-xs mt-1 text-red-400/80">{error}</p>
          <button onClick={() => void load()} className="mt-2 text-xs underline hover:no-underline">
            Retry
          </button>
        </div>
      </div>
    );
  }

  const isSender = connected && publicKey === bridge.meta.sender;
  const isRecipient = connected && publicKey === bridge.meta.recipient;
  const allInvariantsHold = bridge.buckets.every((b) => b.invariant_holds);

  return (
    <div className="space-y-4">
      {/* On-chain header */}
      <div className="rounded-2xl border border-white/[0.07] bg-surface-1 p-5">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-white">On-chain state</h2>
              <Badge variant="info">Testnet</Badge>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Read live from PurposeVault · contract bridge id{" "}
              <span className="font-mono text-slate-400">{bridge.meta.bridge_id}</span>
            </p>
          </div>
          <button
            onClick={() => void load()}
            className="p-2 rounded-lg text-slate-500 hover:text-white hover:bg-white/[0.05] transition-colors"
            aria-label="Refresh on-chain state"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 text-xs">
          <Field
            label="Sender (can reclaim)"
            value={bridge.meta.sender}
            highlight={Boolean(isSender)}
          />
          <Field
            label="Recipient (can spend)"
            value={bridge.meta.recipient}
            highlight={Boolean(isRecipient)}
          />
          <Field label="Escrowed token" value={bridge.meta.token} />
          <Field label="Buckets" value={String(bridge.meta.bucket_count)} mono={false} />
        </div>

        <div
          className={`mt-4 flex gap-2.5 p-3 rounded-xl border text-xs ${
            allInvariantsHold
              ? "border-emerald-500/20 bg-emerald-500/5 text-emerald-300"
              : "border-red-500/20 bg-red-500/10 text-red-300"
          }`}
        >
          {allInvariantsHold ? (
            <ShieldCheck className="h-4 w-4 flex-shrink-0 mt-0.5" />
          ) : (
            <ShieldAlert className="h-4 w-4 flex-shrink-0 mt-0.5" />
          )}
          <div>
            <strong>
              {allInvariantsHold ? "Accounting invariant holds" : "INVARIANT VIOLATED"}
            </strong>
            <span className="block mt-0.5 opacity-80 font-mono text-[11px]">
              allocated == remaining + spent_total + reclaimed_total
            </span>
          </div>
        </div>

        {!connected && (
          <p className="mt-3 text-xs text-slate-500">
            Connect the sender or recipient wallet to act on this bridge.
          </p>
        )}
        {connected && !isSender && !isRecipient && (
          <p className="mt-3 text-xs text-amber-400/90">
            The connected wallet is neither the sender nor the recipient of this bridge, so it
            cannot authorize any action on it.
          </p>
        )}
      </div>

      {/* Buckets */}
      {bridge.buckets.map((bucket) => (
        <OnChainBucketCard
          key={bucket.bucket_id}
          bridgeId={onChainBridgeId}
          bucket={bucket}
          isSender={Boolean(isSender)}
          isRecipient={Boolean(isRecipient)}
          senderAddress={bridge.meta.sender}
          recipientAddress={bridge.meta.recipient}
          open={open?.bucketId === bucket.bucket_id ? open.kind : null}
          onOpen={(kind) =>
            setOpen(
              open?.bucketId === bucket.bucket_id && open.kind === kind
                ? null
                : { bucketId: bucket.bucket_id, kind },
            )
          }
          onDone={() => void load()}
        />
      ))}
    </div>
  );
}

function Field({
  label,
  value,
  highlight,
  mono = true,
}: {
  label: string;
  value: string;
  highlight?: boolean;
  mono?: boolean;
}) {
  return (
    <div>
      <p className="text-slate-500 mb-1">
        {label}
        {highlight && <span className="ml-1.5 text-emerald-400">· your wallet</span>}
      </p>
      <p className={`text-slate-200 break-all ${mono ? "font-mono text-[11px]" : ""}`}>
        {mono ? truncateAddress(value, 8) : value}
      </p>
    </div>
  );
}

// ---- One bucket --------------------------------------------------------

function OnChainBucketCard({
  bridgeId,
  bucket,
  isSender,
  isRecipient,
  senderAddress,
  recipientAddress,
  open,
  onOpen,
  onDone,
}: {
  bridgeId: string;
  bucket: OnChainBucket;
  isSender: boolean;
  isRecipient: boolean;
  senderAddress: string;
  recipientAddress: string;
  open: ActionKind | null;
  onOpen: (kind: ActionKind) => void;
  onDone: () => void;
}) {
  const expired = bucket.expiry !== null && Number(bucket.expiry) * 1000 < Date.now();

  const ruleVariant =
    bucket.rule === "Free" ? "free" : bucket.rule === "MerchantLocked" ? "locked" : "approval";

  return (
    <div className="rounded-2xl border border-white/[0.07] bg-surface-1 p-5">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm font-semibold text-white">
              {bucket.name || `Bucket ${bucket.bucket_id}`}
            </h3>
            <Badge variant={ruleVariant}>{bucket.rule}</Badge>
            {bucket.reclaimed && <Badge variant="expired">Reclaimed</Badge>}
            {expired && !bucket.reclaimed && <Badge variant="expired">Expired</Badge>}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            bucket_id {bucket.bucket_id}
            {bucket.category ? ` · ${bucket.category}` : ""}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
        <Amount label="Allocated" value={bucket.allocated} />
        <Amount label="Remaining" value={bucket.remaining} accent />
        <Amount label="Spent" value={bucket.spent_total} />
        <Amount label="Reclaimed" value={bucket.reclaimed_total} />
      </div>

      <div className="text-xs text-slate-500 space-y-1 mb-4">
        <p>
          Daily limit:{" "}
          <span className="text-slate-300">
            {bucket.daily_limit === null ? "none" : displayUsdc(bucket.daily_limit)}
          </span>
          {bucket.daily_limit !== null && (
            <span> · spent today {displayUsdc(bucket.daily_spent)}</span>
          )}
        </p>
        <p>
          Expiry:{" "}
          <span className="text-slate-300">
            {bucket.expiry === null
              ? "never (cannot be reclaimed)"
              : new Date(Number(bucket.expiry) * 1000).toISOString().replace("T", " ").slice(0, 16)}
          </span>
        </p>
        {bucket.rule === "MerchantLocked" && (
          <p>
            Allowlist:{" "}
            <span className="text-slate-300">
              {bucket.merchant_allowlist.length === 0
                ? "empty — all spending is blocked"
                : `${bucket.merchant_allowlist.length} merchant(s)`}
            </span>
          </p>
        )}
        {!bucket.invariant_holds && (
          <p className="text-red-400">Invariant violated for this bucket.</p>
        )}
      </div>

      <LocalQuote bridgeId={bridgeId} bucketId={bucket.bucket_id} />

      {/* Actions */}
      <div className="mt-4 flex flex-wrap gap-2">
        {bucket.rule !== "ApprovalRequired" && (
          <ActionButton
            label="Spend"
            requiredWallet="recipient"
            enabled={isRecipient && !bucket.reclaimed && !expired}
            active={open === "spend"}
            onClick={() => onOpen("spend")}
          />
        )}
        {bucket.rule === "ApprovalRequired" && (
          <>
            <ActionButton
              label="Request spend"
              requiredWallet="recipient"
              enabled={isRecipient && !bucket.reclaimed && !expired}
              active={open === "request_spend"}
              onClick={() => onOpen("request_spend")}
            />
            <ActionButton
              label="Approve request"
              requiredWallet="sender"
              enabled={isSender && !bucket.reclaimed}
              active={open === "approve_spend"}
              onClick={() => onOpen("approve_spend")}
            />
          </>
        )}
        {bucket.rule === "MerchantLocked" && (
          <ActionButton
            label="Set allowlist"
            requiredWallet="recipient"
            enabled={isRecipient && !bucket.reclaimed}
            active={open === "set_allowlist"}
            onClick={() => onOpen("set_allowlist")}
          />
        )}
        <ActionButton
          label="Reclaim"
          requiredWallet="sender"
          enabled={isSender && !bucket.reclaimed && expired}
          active={open === "reclaim"}
          onClick={() => onOpen("reclaim")}
        />
      </div>

      {open && (
        <ActionForm
          kind={open}
          bridgeId={bridgeId}
          bucket={bucket}
          senderAddress={senderAddress}
          recipientAddress={recipientAddress}
          onDone={onDone}
        />
      )}
    </div>
  );
}

function Amount({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div>
      <p className="text-[11px] text-slate-500 mb-0.5">{label}</p>
      <p className={`text-sm font-semibold ${accent ? "text-emerald-400" : "text-white"}`}>
        {displayUsdc(value, false)}
      </p>
    </div>
  );
}

function ActionButton({
  label,
  requiredWallet,
  enabled,
  active,
  onClick,
}: {
  label: string;
  requiredWallet: "sender" | "recipient";
  enabled: boolean;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      disabled={!enabled}
      title={
        enabled
          ? `Authorized by the ${requiredWallet} wallet`
          : `Requires the ${requiredWallet} wallet (and an eligible bucket)`
      }
      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
        active
          ? "bg-blue-600 border-blue-500 text-white"
          : enabled
            ? "bg-white/[0.04] border-white/[0.1] text-slate-200 hover:bg-white/[0.08]"
            : "bg-white/[0.02] border-white/[0.05] text-slate-600 cursor-not-allowed"
      }`}
    >
      {label}
      <span className="ml-1.5 opacity-60">· {requiredWallet}</span>
    </button>
  );
}

// ---- quote_local -------------------------------------------------------

function LocalQuote({ bridgeId, bucketId }: { bridgeId: string; bucketId: number }) {
  const [quote, setQuote] = useState<QuoteLocalResponse | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getQuoteLocal(bridgeId, bucketId)
      .then((q) => !cancelled && setQuote(q))
      .catch((e) => !cancelled && setFailed(e instanceof Error ? e.message : "Quote failed"));
    return () => {
      cancelled = true;
    };
  }, [bridgeId, bucketId]);

  if (failed) {
    return (
      <div className="flex gap-2.5 p-3 rounded-xl border border-red-500/20 bg-red-500/5 text-xs text-red-300">
        <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5" />
        <div>Could not reach the contract for a local-currency quote: {failed}</div>
      </div>
    );
  }

  if (!quote) return null;

  // The deployed contract has no oracle, so this is the expected branch.
  if (!quote.available) {
    return (
      <div className="flex gap-2.5 p-3 rounded-xl border border-slate-500/20 bg-white/[0.02] text-xs text-slate-400">
        <Info className="h-4 w-4 flex-shrink-0 mt-0.5" />
        <div>
          <strong className="text-slate-300">Local currency unavailable.</strong> The contract has
          no price oracle configured, so it returns{" "}
          <span className="font-mono">#{quote.contract_error_code}</span> and no rate is shown. We
          do not estimate or substitute an exchange rate.
        </div>
      </div>
    );
  }

  return (
    <div className="p-3 rounded-xl border border-blue-500/20 bg-blue-500/5 text-xs text-blue-300">
      Oracle quote: <span className="font-mono">{JSON.stringify(quote.quote)}</span>
    </div>
  );
}

// ---- Action forms ------------------------------------------------------

function ActionForm({
  kind,
  bridgeId,
  bucket,
  senderAddress,
  recipientAddress,
  onDone,
}: {
  kind: ActionKind;
  bridgeId: string;
  bucket: OnChainBucket;
  senderAddress: string;
  recipientAddress: string;
  onDone: () => void;
}) {
  const action = useContractAction();
  const [destination, setDestination] = useState("");
  const [amount, setAmount] = useState("");
  const [memo, setMemo] = useState("");
  const [requestId, setRequestId] = useState("");
  const [merchants, setMerchants] = useState<string>(bucket.merchant_allowlist.join("\n"));

  const needsAmount = kind === "spend" || kind === "request_spend";
  const amountValid = !needsAmount || (amount !== "" && isValidUsdcAmount(amount));

  async function submit() {
    const result = await action.run(() => {
      switch (kind) {
        case "spend":
          return buildSpend(bridgeId, {
            recipient_address: recipientAddress,
            bucket_id: bucket.bucket_id,
            destination,
            amount,
          });
        case "request_spend":
          return buildRequestSpend(bridgeId, {
            recipient_address: recipientAddress,
            bucket_id: bucket.bucket_id,
            destination,
            amount,
            memo,
          });
        case "approve_spend":
          return buildApproveSpend(bridgeId, {
            sender_address: senderAddress,
            request_id: requestId,
          });
        case "set_allowlist":
          return buildSetAllowlist(bridgeId, {
            recipient_address: recipientAddress,
            bucket_id: bucket.bucket_id,
            merchants: merchants
              .split(/[\s,]+/)
              .map((m) => m.trim())
              .filter(Boolean),
          });
        case "reclaim":
          return buildReclaim(bridgeId, {
            sender_address: senderAddress,
            bucket_id: bucket.bucket_id,
          });
      }
    });

    if (result && result.status === "SUCCESS") onDone();
  }

  return (
    <div className="mt-4 p-4 rounded-xl border border-white/[0.08] bg-white/[0.02] space-y-3">
      {needsAmount && (
        <>
          <LabelledInput
            label="Destination address"
            placeholder="G… or C… address to pay"
            value={destination}
            onChange={setDestination}
            hint={
              bucket.rule === "MerchantLocked"
                ? "Must be on this bucket’s merchant allowlist, or the contract rejects with #13 InvalidMerchant."
                : undefined
            }
          />
          <LabelledInput
            label="Amount (USDC)"
            placeholder="e.g. 4 or 0.5"
            value={amount}
            onChange={setAmount}
            hint={`Remaining in this bucket: ${displayUsdc(bucket.remaining)}. Up to 7 decimal places.`}
            error={
              amount !== "" && !isValidUsdcAmount(amount)
                ? "Use a number with at most 7 decimal places."
                : undefined
            }
          />
        </>
      )}

      {kind === "request_spend" && (
        <LabelledInput
          label="Memo"
          placeholder="What is this for?"
          value={memo}
          onChange={setMemo}
          hint="Max 140 bytes."
        />
      )}

      {kind === "approve_spend" && (
        <LabelledInput
          label="Request id"
          placeholder="e.g. 1"
          value={requestId}
          onChange={setRequestId}
          hint="The recipient must send you this id — the contract has no way to list pending requests, so it cannot be discovered automatically."
        />
      )}

      {kind === "set_allowlist" && (
        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">
            Merchant addresses (one per line, max 20)
          </label>
          <textarea
            value={merchants}
            onChange={(e) => setMerchants(e.target.value)}
            rows={4}
            className="w-full px-3 py-2 rounded-xl bg-white/[0.03] border border-white/[0.08] text-white text-xs font-mono placeholder:text-slate-700 focus:outline-none focus:border-blue-500/50"
            placeholder="GABC…"
          />
          <p className="mt-1 text-[11px] text-slate-500">
            Replaces the current list entirely. An empty list blocks all spending from this bucket.
          </p>
        </div>
      )}

      {kind === "reclaim" && (
        <p className="text-xs text-slate-400">
          Returns this bucket’s full remaining balance ({displayUsdc(bucket.remaining)}) to the
          sender and closes it permanently. Only possible after expiry.
        </p>
      )}

      <div className="flex items-center gap-3">
        <Button
          onClick={() => void submit()}
          loading={action.busy}
          disabled={!amountValid}
          size="sm"
        >
          Sign &amp; submit
        </Button>
        <span className="text-[11px] text-slate-500">Requires a Freighter signature</span>
      </div>

      <TransactionStatus outcome={action} />

      {/* The real request id only exists once the request transaction is
          confirmed. The sender cannot look it up, so the recipient has to
          pass it on manually. */}
      {kind === "request_spend" && action.phase === "success" && action.returnValue && (
        <RequestIdHandoff requestId={action.returnValue} />
      )}
    </div>
  );
}

function RequestIdHandoff({ requestId }: { requestId: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <div className="p-3 rounded-xl border border-blue-500/30 bg-blue-500/10">
      <p className="text-xs font-semibold text-blue-200">Spend request created</p>
      <div className="mt-2 flex items-center gap-2">
        <span className="text-[11px] text-blue-300/70">Request id</span>
        <span className="px-2 py-0.5 rounded-md bg-blue-500/20 font-mono text-base font-bold text-white">
          {requestId}
        </span>
        <button
          onClick={() => {
            void navigator.clipboard.writeText(requestId);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
          className="p-1 rounded hover:bg-blue-500/20 text-blue-300"
          aria-label="Copy request id"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-emerald-400" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
        </button>
      </div>
      <p className="mt-2 text-[11px] text-blue-300/80 leading-relaxed">
        Send this id to the <strong>sender</strong>. They must enter it under “Approve request” and
        sign with the sender wallet. The contract provides no way to list pending requests, so this
        hand-off is manual.
      </p>
    </div>
  );
}

function LabelledInput({
  label,
  placeholder,
  value,
  onChange,
  hint,
  error,
}: {
  label: string;
  placeholder?: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  error?: string;
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-300 mb-1.5">{label}</label>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full px-3 py-2 rounded-xl bg-white/[0.03] border border-white/[0.08] text-white text-xs placeholder:text-slate-700 focus:outline-none focus:border-blue-500/50"
      />
      {error ? (
        <p className="mt-1 text-[11px] text-red-400">{error}</p>
      ) : hint ? (
        <p className="mt-1 text-[11px] text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
}
