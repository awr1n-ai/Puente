'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useWallet } from '@/lib/wallet/provider';
import { createBridge } from '@/lib/api/bridges';
import { saveBridgeId } from '@/lib/hooks/useBridges';
import { validateBuckets } from '@/lib/validation/bridge';
import { isValidStellarAddress } from '@/lib/formatting/stellar';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { SUPPORTED_COUNTRIES, BUCKET_CATEGORIES } from '@/types';
import type { BucketInput, SpendingRule, BucketCategory } from '@/types';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  CheckCircle,
  AlertCircle,
  Info,
} from 'lucide-react';

type Step = 1 | 2 | 3 | 4;

interface FormState {
  recipient_address: string;
  recipient_name: string;
  destination_country: string;
  local_currency: string;
  amount: string;
  expiry_date: string;
  buckets: BucketInput[];
}

const defaultBucket = (): BucketInput => ({
  name: '',
  category: 'other',
  allocated_amount: 0,
  rule: 'Free',
  daily_limit: null,
  expiry_date: null,
  local_currency: null,
  merchants: [],
});

const RULE_LABELS: Record<SpendingRule, string> = {
  Free: 'Free spending',
  MerchantLocked: 'Merchant locked',
  ApprovalRequired: 'Approval required',
};

const RULE_DESCS: Record<SpendingRule, string> = {
  Free: 'Recipient can spend anywhere within bucket balance.',
  MerchantLocked: 'Only approved merchant addresses can receive payment.',
  ApprovalRequired: 'Each payment requires your approval before it proceeds.',
};

const BUCKET_COLORS = ['bg-blue-500', 'bg-purple-500', 'bg-emerald-500', 'bg-amber-500'];

export default function CreateBridgePage() {
  const router = useRouter();
  const { publicKey } = useWallet();

  const [step, setStep] = useState<Step>(1);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [form, setForm] = useState<FormState>({
    recipient_address: '',
    recipient_name: '',
    destination_country: '',
    local_currency: '',
    amount: '',
    expiry_date: '',
    buckets: [defaultBucket(), defaultBucket()],
  });

  const [bucketErrors, setBucketErrors] = useState<string[]>([]);

  function updateForm(fields: Partial<FormState>) {
    setForm((f) => ({ ...f, ...fields }));
  }

  function updateBucket(i: number, fields: Partial<BucketInput>) {
    setForm((f) => {
      const updated = [...f.buckets];
      updated[i] = { ...updated[i], ...fields };
      return { ...f, buckets: updated };
    });
  }

  function addBucket() {
    if (form.buckets.length >= 4) return;
    setForm((f) => ({ ...f, buckets: [...f.buckets, defaultBucket()] }));
  }

  function removeBucket(i: number) {
    if (form.buckets.length <= 2) return;
    setForm((f) => ({ ...f, buckets: f.buckets.filter((_, idx) => idx !== i) }));
  }

  const totalAmount = parseFloat(form.amount) || 0;
  const allocatedSum = form.buckets.reduce((s, b) => s + (b.allocated_amount || 0), 0);
  const remaining = totalAmount - allocatedSum;

  const countryOptions = SUPPORTED_COUNTRIES.map((c) => ({
    value: c.code,
    label: `${c.name} (${c.currency})`,
  }));

  const categoryOptions = BUCKET_CATEGORIES.map((c) => ({
    value: c.value,
    label: `${c.emoji} ${c.label}`,
  }));

  const ruleOptions: { value: SpendingRule; label: string }[] = [
    { value: 'Free', label: RULE_LABELS.Free },
    { value: 'MerchantLocked', label: RULE_LABELS.MerchantLocked },
    { value: 'ApprovalRequired', label: RULE_LABELS.ApprovalRequired },
  ];

  function validateStep1(): boolean {
    return (
      isValidStellarAddress(form.recipient_address) &&
      form.recipient_name.trim().length > 0
    );
  }

  function validateStep2(): boolean {
    return totalAmount > 0 && totalAmount <= 100_000;
  }

  function validateStep3(): boolean {
    const errors = validateBuckets(form.buckets, totalAmount);
    setBucketErrors(errors.map((e) => e.message));
    return errors.length === 0;
  }

  function handleNext() {
    if (step === 1 && !validateStep1()) return;
    if (step === 2 && !validateStep2()) return;
    if (step === 3 && !validateStep3()) return;
    setStep((s) => Math.min(4, s + 1) as Step);
  }

  async function handleSubmit() {
    if (!publicKey) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const bridge = await createBridge({
        sender_address: publicKey,
        recipient_address: form.recipient_address,
        amount: totalAmount,
        metadata: {
          recipient_name: form.recipient_name,
          destination_country: form.destination_country || undefined,
          local_currency: form.local_currency || undefined,
          expiry_date: form.expiry_date || undefined,
          buckets: form.buckets.map((b) => ({
            ...b,
            local_currency: form.local_currency || null,
          })),
        },
      });
      saveBridgeId(bridge.id);
      router.push(`/dashboard/bridge/${bridge.id}`);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to create bridge');
    } finally {
      setSubmitting(false);
    }
  }

  const stepLabels: Record<Step, string> = {
    1: 'Recipient',
    2: 'Amount',
    3: 'Buckets',
    4: 'Review',
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8">
      {/* Header */}
      <div className="mb-8">
        <button
          onClick={() => step > 1 ? setStep((s) => (s - 1) as Step) : router.back()}
          className="flex items-center gap-1.5 text-sm text-slate-400 hover:text-white mb-4 transition-colors"
        >
          <ChevronLeft className="h-4 w-4" />
          Back
        </button>
        <h1 className="text-2xl font-bold text-white">Create a Bridge</h1>
        <p className="text-sm text-slate-500 mt-1">
          Send purpose-based USDC to a recipient.
        </p>
      </div>

      {/* Step indicator */}
      <div className="flex items-center gap-2 mb-8">
        {([1, 2, 3, 4] as Step[]).map((s) => (
          <div key={s} className="flex items-center gap-2">
            <div
              className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold border transition-all ${
                step === s
                  ? 'bg-blue-600 border-blue-500 text-white'
                  : step > s
                  ? 'bg-emerald-600/20 border-emerald-500/50 text-emerald-400'
                  : 'bg-white/[0.04] border-white/[0.1] text-slate-500'
              }`}
            >
              {step > s ? <CheckCircle className="h-3.5 w-3.5" /> : s}
            </div>
            <span className={`text-xs font-medium hidden sm:block ${step === s ? 'text-white' : 'text-slate-500'}`}>
              {stepLabels[s]}
            </span>
            {s < 4 && <div className="flex-1 h-px bg-white/[0.07] w-6" />}
          </div>
        ))}
      </div>

      {/* Step 1: Recipient */}
      {step === 1 && (
        <div className="space-y-5 animate-fade-in">
          <div className="rounded-2xl border border-white/[0.07] bg-surface-1 p-6">
            <h2 className="text-base font-semibold text-white mb-5">Recipient details</h2>
            <div className="space-y-4">
              <Input
                label="Recipient wallet address"
                placeholder="GABC…XYZ"
                value={form.recipient_address}
                onChange={(e) => updateForm({ recipient_address: e.target.value })}
                error={
                  form.recipient_address && !isValidStellarAddress(form.recipient_address)
                    ? 'Invalid Stellar address'
                    : undefined
                }
                hint="A valid Stellar G... address"
              />
              <Input
                label="Recipient name"
                placeholder="e.g. Mẹ, Mum, Linh's Mother"
                value={form.recipient_name}
                onChange={(e) => updateForm({ recipient_name: e.target.value })}
                hint="For display purposes only"
              />
              <Select
                label="Destination country"
                options={countryOptions}
                placeholder="Select country"
                value={form.destination_country}
                onChange={(e) => {
                  const country = SUPPORTED_COUNTRIES.find((c) => c.code === e.target.value);
                  updateForm({
                    destination_country: e.target.value,
                    local_currency: country?.currency ?? '',
                  });
                }}
                hint="Used for local currency display"
              />
            </div>
          </div>
        </div>
      )}

      {/* Step 2: Amount */}
      {step === 2 && (
        <div className="space-y-5 animate-fade-in">
          <div className="rounded-2xl border border-white/[0.07] bg-surface-1 p-6">
            <h2 className="text-base font-semibold text-white mb-5">Bridge amount</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1.5">
                  Total amount (USDC)
                </label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-medium">$</span>
                  <input
                    type="number"
                    min="1"
                    max="100000"
                    step="1"
                    placeholder="0.00"
                    value={form.amount}
                    onChange={(e) => updateForm({ amount: e.target.value })}
                    className="w-full pl-8 pr-16 py-3 rounded-xl bg-white/[0.03] border border-white/[0.08] focus:border-blue-500/60 focus:ring-1 focus:ring-blue-500/20 text-white text-2xl font-bold placeholder:text-slate-700 focus:outline-none"
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-slate-500 font-medium">USDC</span>
                </div>
                {totalAmount > 0 && (
                  <p className="mt-2 text-sm text-slate-400">
                    You are sending <strong className="text-white">{totalAmount.toLocaleString()} USDC</strong>
                    {form.destination_country && (
                      <span className="text-slate-500"> to {SUPPORTED_COUNTRIES.find(c => c.code === form.destination_country)?.name}</span>
                    )}
                  </p>
                )}
              </div>

              <Input
                label="Expiry date (optional)"
                type="date"
                value={form.expiry_date}
                onChange={(e) => updateForm({ expiry_date: e.target.value })}
                hint="After this date, unspent funds can be reclaimed"
                min={new Date().toISOString().split('T')[0]}
              />
            </div>
          </div>

          <div className="p-4 rounded-xl border border-blue-500/20 bg-blue-500/5 flex gap-3">
            <Info className="h-4 w-4 text-blue-400 flex-shrink-0 mt-0.5" />
            <p className="text-xs text-blue-300 leading-relaxed">
              Local currency conversions are powered by the Reflector price oracle on Stellar.
              Rates are shown for display only — the contract enforces rules in USDC.
            </p>
          </div>
        </div>
      )}

      {/* Step 3: Buckets */}
      {step === 3 && (
        <div className="animate-fade-in">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-base font-semibold text-white">Spending buckets</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Allocations must sum to exactly {totalAmount.toLocaleString()} USDC
              </p>
            </div>
            <div className={`text-sm font-semibold ${Math.abs(remaining) < 0.01 ? 'text-emerald-400' : remaining < 0 ? 'text-red-400' : 'text-amber-400'}`}>
              {Math.abs(remaining) < 0.01 ? '✓ Balanced' : remaining > 0 ? `$${remaining.toFixed(2)} remaining` : `$${Math.abs(remaining).toFixed(2)} over`}
            </div>
          </div>

          {bucketErrors.length > 0 && (
            <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20">
              {bucketErrors.map((e) => (
                <div key={e} className="flex items-center gap-2 text-xs text-red-400">
                  <AlertCircle className="h-3.5 w-3.5" />
                  {e}
                </div>
              ))}
            </div>
          )}

          <div className="space-y-4">
            {form.buckets.map((bucket, i) => (
              <div
                key={i}
                className="rounded-2xl border border-white/[0.07] bg-surface-1 overflow-hidden"
              >
                <div className={`h-1 ${BUCKET_COLORS[i % BUCKET_COLORS.length]}`} />
                <div className="p-5">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                      Bucket {i + 1}
                    </span>
                    {form.buckets.length > 2 && (
                      <button
                        onClick={() => removeBucket(i)}
                        className="p-1.5 rounded-lg text-slate-600 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4 mb-4">
                    <Input
                      label="Bucket name"
                      placeholder="e.g. School fees"
                      value={bucket.name}
                      onChange={(e) => updateBucket(i, { name: e.target.value })}
                    />
                    <Select
                      label="Category"
                      options={categoryOptions}
                      value={bucket.category}
                      onChange={(e) => updateBucket(i, { category: e.target.value as BucketCategory })}
                    />
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4 mb-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-1.5">
                        Allocation (USDC)
                      </label>
                      <div className="relative">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">$</span>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          placeholder="0"
                          value={bucket.allocated_amount || ''}
                          onChange={(e) => updateBucket(i, { allocated_amount: parseFloat(e.target.value) || 0 })}
                          className="w-full pl-7 pr-16 py-2.5 rounded-xl bg-white/[0.03] border border-white/[0.08] focus:border-blue-500/60 focus:ring-1 focus:ring-blue-500/20 text-white text-sm font-bold placeholder:text-slate-700 focus:outline-none"
                        />
                        <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-slate-500">USDC</span>
                      </div>
                    </div>
                    <Select
                      label="Spending rule"
                      options={ruleOptions}
                      value={bucket.rule}
                      onChange={(e) => updateBucket(i, { rule: e.target.value as SpendingRule })}
                    />
                  </div>

                  {/* Rule description */}
                  <div className="p-3 rounded-lg bg-white/[0.03] border border-white/[0.05] text-xs text-slate-400 mb-4">
                    <span className="font-medium text-slate-300">{RULE_LABELS[bucket.rule]}:</span>{' '}
                    {RULE_DESCS[bucket.rule]}
                  </div>

                  {bucket.rule === 'MerchantLocked' && (
                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-1.5">
                        Approved merchant addresses
                      </label>
                      {bucket.merchants.map((m, mi) => (
                        <div key={mi} className="flex gap-2 mb-2">
                          <input
                            value={m}
                            onChange={(e) => {
                              const ms = [...bucket.merchants];
                              ms[mi] = e.target.value;
                              updateBucket(i, { merchants: ms });
                            }}
                            placeholder="G... merchant wallet address"
                            className="flex-1 px-3 py-2 rounded-xl bg-white/[0.03] border border-white/[0.08] text-white text-xs placeholder:text-slate-700 focus:outline-none focus:border-blue-500/50"
                          />
                          <button
                            onClick={() => updateBucket(i, { merchants: bucket.merchants.filter((_, j) => j !== mi) })}
                            className="p-2 rounded-lg text-slate-600 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                      <button
                        onClick={() => updateBucket(i, { merchants: [...bucket.merchants, ''] })}
                        className="flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 transition-colors mt-1"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add merchant
                      </button>
                    </div>
                  )}

                  <div className="mt-4 grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-1.5">
                        Daily limit (optional)
                      </label>
                      <div className="relative">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm">$</span>
                        <input
                          type="number"
                          min="0"
                          placeholder="No limit"
                          value={bucket.daily_limit ?? ''}
                          onChange={(e) =>
                            updateBucket(i, { daily_limit: e.target.value ? parseFloat(e.target.value) : null })
                          }
                          className="w-full pl-7 py-2.5 rounded-xl bg-white/[0.03] border border-white/[0.08] focus:border-blue-500/60 text-white text-sm placeholder:text-slate-700 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {form.buckets.length < 4 && (
            <button
              onClick={addBucket}
              className="mt-4 w-full flex items-center justify-center gap-2 py-3 rounded-2xl border border-dashed border-white/[0.12] text-sm text-slate-400 hover:text-white hover:border-white/[0.25] transition-colors"
            >
              <Plus className="h-4 w-4" />
              Add another bucket ({form.buckets.length}/4)
            </button>
          )}
        </div>
      )}

      {/* Step 4: Review */}
      {step === 4 && (
        <div className="animate-fade-in space-y-5">
          <div className="rounded-2xl border border-white/[0.07] bg-surface-1 p-6">
            <h2 className="text-base font-semibold text-white mb-5">Review & confirm</h2>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-slate-500 mb-1">From</p>
                  <p className="text-sm font-mono text-white truncate">{publicKey?.slice(0, 10)}…</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 mb-1">To</p>
                  <p className="text-sm font-medium text-white">{form.recipient_name || 'Recipient'}</p>
                  <p className="text-xs font-mono text-slate-500 truncate">{form.recipient_address.slice(0, 12)}…</p>
                </div>
              </div>

              <div className="border-t border-white/[0.06] pt-4">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-slate-400">Total amount</p>
                  <p className="text-xl font-bold text-white">${totalAmount.toLocaleString()} <span className="text-sm font-normal text-slate-500">USDC</span></p>
                </div>
                {form.destination_country && (
                  <p className="text-xs text-slate-500 text-right mt-0.5">
                    → {SUPPORTED_COUNTRIES.find(c => c.code === form.destination_country)?.name}
                  </p>
                )}
              </div>

              <div className="border-t border-white/[0.06] pt-4">
                <p className="text-xs text-slate-500 uppercase tracking-wider mb-3">Buckets</p>
                <div className="space-y-2">
                  {form.buckets.map((b, i) => (
                    <div key={i} className="flex items-center gap-3">
                      <div className={`h-3 w-3 rounded-sm ${BUCKET_COLORS[i % BUCKET_COLORS.length]}`} />
                      <span className="text-sm text-white flex-1">{b.name || `Bucket ${i + 1}`}</span>
                      <Badge
                        variant={b.rule === 'Free' ? 'free' : b.rule === 'MerchantLocked' ? 'locked' : 'approval'}
                      >
                        {RULE_LABELS[b.rule]}
                      </Badge>
                      <span className="text-sm font-semibold text-white w-16 text-right">
                        ${b.allocated_amount.toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {form.expiry_date && (
                <div className="border-t border-white/[0.06] pt-4 flex items-center justify-between text-sm">
                  <span className="text-slate-400">Expires</span>
                  <span className="text-white">{form.expiry_date}</span>
                </div>
              )}
            </div>
          </div>

          <div className="p-4 rounded-xl border border-amber-500/20 bg-amber-500/5 flex gap-3">
            <Info className="h-4 w-4 text-amber-400 flex-shrink-0 mt-0.5" />
            <p className="text-xs text-amber-300 leading-relaxed">
              This creates a Supabase-backed bridge record on the Stellar testnet.
              On-chain PurposeVault contract invocation will be available once the
              smart contract is deployed by Aryan.
            </p>
          </div>

          {submitError && (
            <div className="p-4 rounded-xl border border-red-500/20 bg-red-500/10 flex gap-3">
              <AlertCircle className="h-4 w-4 text-red-400 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-red-300">{submitError}</p>
            </div>
          )}
        </div>
      )}

      {/* Navigation buttons */}
      <div className="mt-8 flex items-center justify-between">
        {step > 1 ? (
          <Button
            variant="ghost"
            leftIcon={<ChevronLeft className="h-4 w-4" />}
            onClick={() => setStep((s) => (s - 1) as Step)}
          >
            Back
          </Button>
        ) : (
          <div />
        )}

        {step < 4 ? (
          <Button
            onClick={handleNext}
            rightIcon={<ChevronRight className="h-4 w-4" />}
            disabled={
              (step === 1 && !validateStep1()) ||
              (step === 2 && !validateStep2())
            }
          >
            Continue
          </Button>
        ) : (
          <Button
            onClick={handleSubmit}
            loading={submitting}
            size="lg"
          >
            Create Bridge
          </Button>
        )}
      </div>
    </div>
  );
}
