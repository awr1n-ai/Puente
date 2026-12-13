'use client';

import { useState } from 'react';
import { useWallet } from '@/lib/wallet/provider';
import { createEscrow } from '@/lib/api/escrow';
import { Input, Textarea } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Plus, Trash2, Shield, CheckCircle, AlertCircle, Info } from 'lucide-react';

interface MilestoneForm {
  description: string;
  amount: string;
  receiver: string;
}

export default function EscrowPage() {
  const { publicKey } = useWallet();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [engagementId, setEngagementId] = useState('');
  const [serviceProvider, setServiceProvider] = useState('');
  const [milestones, setMilestones] = useState<MilestoneForm[]>([
    { description: '', amount: '', receiver: '' },
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  function addMilestone() {
    setMilestones((m) => [...m, { description: '', amount: '', receiver: '' }]);
  }

  function removeMilestone(i: number) {
    if (milestones.length <= 1) return;
    setMilestones((m) => m.filter((_, idx) => idx !== i));
  }

  function updateMilestone(i: number, fields: Partial<MilestoneForm>) {
    setMilestones((m) => {
      const updated = [...m];
      updated[i] = { ...updated[i], ...fields };
      return updated;
    });
  }

  const totalAmount = milestones.reduce(
    (s, m) => s + (parseFloat(m.amount) || 0),
    0
  );

  async function handleSubmit() {
    if (!publicKey) return;
    setSubmitting(true);
    setError(null);

    try {
      await createEscrow({
        signer: publicKey,
        engagementId: engagementId || `eng_${Date.now()}`,
        title,
        description,
        roles: {
          approver: publicKey,
          serviceProvider,
          platformAddress: publicKey,
          releaseSigner: publicKey,
          disputeResolver: publicKey,
        },
        platformFee: 0,
        milestones: milestones.map((m) => ({
          description: m.description,
          amount: parseFloat(m.amount) || 0,
          receiver: m.receiver || serviceProvider,
        })),
        trustline: {
          address: 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5',
          symbol: 'USDC',
        },
      });
      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create escrow');
    } finally {
      setSubmitting(false);
    }
  }

  if (success) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8">
        <div className="text-center py-16">
          <div className="h-16 w-16 rounded-2xl bg-emerald-500/15 flex items-center justify-center mx-auto mb-5">
            <CheckCircle className="h-8 w-8 text-emerald-400" />
          </div>
          <h2 className="text-xl font-bold text-white mb-2">Escrow created</h2>
          <p className="text-sm text-slate-400 mb-6">
            Your trustless escrow has been created on the Stellar testnet.
          </p>
          <Button onClick={() => { setSuccess(false); setTitle(''); setDescription(''); setMilestones([{ description: '', amount: '', receiver: '' }]); }}>
            Create another
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8">
      <div className="mb-8">
        <div className="flex items-center gap-2 mb-1">
          <h1 className="text-2xl font-bold text-white">Trustless Escrow</h1>
          <Badge variant="info">Trustless Work</Badge>
        </div>
        <p className="text-sm text-slate-500">
          Create a milestone-based escrow contract for large or complex payments.
        </p>
      </div>

      <div className="p-4 rounded-xl border border-blue-500/20 bg-blue-500/5 flex gap-3 mb-6">
        <Info className="h-4 w-4 text-blue-400 flex-shrink-0 mt-0.5" />
        <p className="text-xs text-blue-300 leading-relaxed">
          Escrow is powered by{' '}
          <a href="https://docs.trustlesswork.com" target="_blank" rel="noopener noreferrer" className="underline">
            Trustless Work
          </a>{' '}
          on Stellar testnet. Funds are held in a smart contract until milestones are approved.
        </p>
      </div>

      <div className="space-y-5">
        <Card>
          <CardHeader>
            <h2 className="text-sm font-semibold text-white">Escrow details</h2>
          </CardHeader>
          <CardBody className="space-y-4">
            <Input
              label="Title"
              placeholder="e.g. Medical treatment escrow"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <Textarea
              label="Description"
              placeholder="Describe what this escrow is for…"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
            />
            <Input
              label="Service provider address"
              placeholder="G... wallet address of the recipient / service provider"
              value={serviceProvider}
              onChange={(e) => setServiceProvider(e.target.value)}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-white">Milestones</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Total: <span className="text-white font-semibold">${totalAmount.toFixed(2)} USDC</span>
                </p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={addMilestone}
              >
                Add milestone
              </Button>
            </div>
          </CardHeader>
          <CardBody className="space-y-4">
            {milestones.map((m, i) => (
              <div key={i} className="rounded-xl border border-white/[0.07] p-4 bg-white/[0.02]">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                    Milestone {i + 1}
                  </span>
                  {milestones.length > 1 && (
                    <button
                      onClick={() => removeMilestone(i)}
                      className="p-1.5 rounded-lg text-slate-600 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <div className="space-y-3">
                  <Input
                    placeholder="Milestone description"
                    value={m.description}
                    onChange={(e) => updateMilestone(i, { description: e.target.value })}
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1.5">Amount (USDC)</label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">$</span>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="0.00"
                          value={m.amount}
                          onChange={(e) => updateMilestone(i, { amount: e.target.value })}
                          className="w-full pl-6 pr-3 py-2.5 rounded-xl bg-white/[0.03] border border-white/[0.08] text-white text-sm placeholder:text-slate-700 focus:outline-none focus:border-blue-500/60"
                        />
                      </div>
                    </div>
                    <Input
                      placeholder="Receiver (optional)"
                      value={m.receiver}
                      onChange={(e) => updateMilestone(i, { receiver: e.target.value })}
                    />
                  </div>
                </div>
              </div>
            ))}
          </CardBody>
        </Card>

        {error && (
          <div className="p-4 rounded-xl border border-red-500/20 bg-red-500/10 flex gap-3">
            <AlertCircle className="h-4 w-4 text-red-400 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-red-300">{error}</p>
          </div>
        )}

        <Button
          size="lg"
          className="w-full"
          onClick={handleSubmit}
          loading={submitting}
          leftIcon={<Shield className="h-5 w-5" />}
          disabled={!title || !serviceProvider || milestones.some((m) => !m.description || !m.amount)}
        >
          Create Escrow Contract
        </Button>
      </div>
    </div>
  );
}
