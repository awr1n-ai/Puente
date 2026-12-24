"use client";

import { useWallet } from "@/lib/wallet/provider";
import { truncateAddress } from "@/lib/formatting/stellar";
import { Button } from "@/components/ui/Button";
import { Wallet, ChevronDown, LogOut } from "lucide-react";
import { useState, useRef, useEffect } from "react";

export function WalletButton() {
  const { connected, publicKey, connecting, error, connect, disconnect, freighterInstalled } =
    useWallet();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  if (!connected) {
    return (
      <Button
        onClick={connect}
        loading={connecting}
        leftIcon={<Wallet className="h-4 w-4" />}
        variant="primary"
        size="sm"
      >
        {connecting ? "Connecting…" : "Connect Wallet"}
      </Button>
    );
  }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 px-3 py-1.5 rounded-xl glass hover:bg-white/[0.1] transition-all hover:border-white/[0.2]"
      >
        <span className="h-2 w-2 rounded-full bg-emerald-400" />
        <span className="text-sm font-mono text-white">
          {publicKey ? truncateAddress(publicKey, 4) : "…"}
        </span>
        <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-64 rounded-2xl glass-strong shadow-[0_16px_60px_rgba(0,0,0,0.5)] z-50 p-2">
          <div className="px-3 py-2 mb-1">
            <p className="text-xs text-slate-500 mb-0.5">Connected wallet</p>
            <p className="text-sm font-mono text-white break-all">{publicKey}</p>
          </div>
          <div className="border-t border-white/[0.07] my-1" />
          <button
            onClick={() => {
              disconnect();
              setOpen(false);
            }}
            className="flex items-center gap-2 w-full px-3 py-2 rounded-xl text-sm text-red-400 hover:bg-red-500/10 transition-colors"
          >
            <LogOut className="h-4 w-4" />
            Disconnect
          </button>
        </div>
      )}

      {error && (
        <p className="absolute top-full mt-1 right-0 text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-2 py-1 whitespace-nowrap">
          {error}
        </p>
      )}
    </div>
  );
}
