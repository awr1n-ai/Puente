'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useWallet } from '@/lib/wallet/provider';
import { Button } from '@/components/ui/Button';
import { Wallet, ExternalLink, Shield, Zap, AlertTriangle } from 'lucide-react';

export default function LoginPage() {
  const { connected, connecting, error, connect, freighterInstalled } = useWallet();
  const router = useRouter();

  useEffect(() => {
    if (connected) router.replace('/dashboard');
  }, [connected, router]);

  return (
    <div className="min-h-screen bg-navy-900 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-hero-glow pointer-events-none" />

      <div className="relative w-full max-w-md">
        {/* Logo */}
        <div className="flex justify-center mb-10">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center shadow-blue-glow">
              <span className="text-white font-bold text-lg">P</span>
            </div>
            <span className="text-white font-bold text-2xl tracking-tight">Puente</span>
          </Link>
        </div>

        <div className="rounded-2xl border border-white/[0.1] bg-surface-1 shadow-[0_24px_80px_rgba(0,0,0,0.5)] overflow-hidden">
          <div className="px-8 pt-8 pb-6 border-b border-white/[0.07]">
            <h1 className="text-xl font-bold text-white mb-1">Connect your wallet</h1>
            <p className="text-sm text-slate-400">
              Puente uses your Stellar wallet to sign transactions. Your private key
              never leaves your device.
            </p>
          </div>

          <div className="p-8 space-y-4">
            {/* Freighter wallet option */}
            <button
              onClick={connect}
              disabled={connecting}
              className="w-full flex items-center gap-4 p-4 rounded-xl border border-white/[0.1] bg-white/[0.03] hover:bg-white/[0.07] hover:border-white/[0.2] transition-all disabled:opacity-50 disabled:cursor-not-allowed text-left"
            >
              <div className="h-12 w-12 rounded-xl bg-blue-600/15 border border-blue-500/20 flex items-center justify-center flex-shrink-0">
                <Wallet className="h-6 w-6 text-blue-400" />
              </div>
              <div className="flex-1">
                <p className="font-semibold text-white">Freighter Wallet</p>
                <p className="text-xs text-slate-500 mt-0.5">Stellar browser wallet · Recommended</p>
              </div>
              {connecting && (
                <span className="h-5 w-5 rounded-full border-2 border-blue-400/30 border-t-blue-400 animate-spin" />
              )}
            </button>

            {!freighterInstalled && (
              <div className="flex items-start gap-3 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
                <AlertTriangle className="h-4 w-4 text-amber-400 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-sm text-amber-300 font-medium">Freighter not detected</p>
                  <p className="text-xs text-amber-400/70 mt-0.5">
                    Install the Freighter browser extension to use Puente.
                  </p>
                  <a
                    href="https://freighter.app"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-amber-400 underline mt-1 hover:text-amber-300"
                  >
                    Download Freighter
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            )}

            {error && (
              <div className="flex items-start gap-3 p-3 rounded-xl bg-red-500/10 border border-red-500/20">
                <AlertTriangle className="h-4 w-4 text-red-400 mt-0.5 flex-shrink-0" />
                <p className="text-sm text-red-300">{error}</p>
              </div>
            )}

            {/* Future: passkey option (not yet available) */}
            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-white/[0.07]" />
              </div>
              <div className="relative flex justify-center">
                <span className="bg-surface-1 px-3 text-xs text-slate-600">coming soon</span>
              </div>
            </div>

            <div className="w-full flex items-center gap-4 p-4 rounded-xl border border-white/[0.05] bg-white/[0.01] opacity-40 cursor-not-allowed">
              <div className="h-12 w-12 rounded-xl bg-white/[0.05] flex items-center justify-center flex-shrink-0">
                <Shield className="h-6 w-6 text-slate-500" />
              </div>
              <div>
                <p className="font-semibold text-white text-sm">Passkey / Face ID</p>
                <p className="text-xs text-slate-500 mt-0.5">Smart wallet · Coming soon</p>
              </div>
            </div>
          </div>

          <div className="px-8 py-5 border-t border-white/[0.07] bg-white/[0.02]">
            <div className="flex items-center gap-6 text-xs text-slate-500">
              <div className="flex items-center gap-1.5">
                <Shield className="h-3.5 w-3.5" />
                Non-custodial
              </div>
              <div className="flex items-center gap-1.5">
                <Zap className="h-3.5 w-3.5" />
                Stellar Testnet
              </div>
              <div className="flex items-center gap-1.5">
                <Wallet className="h-3.5 w-3.5" />
                Self-custody
              </div>
            </div>
          </div>
        </div>

        <p className="text-center text-xs text-slate-600 mt-6">
          By connecting, you agree that this is a testnet demo.
          No real funds are at risk.
        </p>
      </div>
    </div>
  );
}
