'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useWallet } from '@/lib/wallet/provider';
import { Sidebar } from '@/components/layout/Sidebar';
import { MobileNav } from '@/components/layout/MobileNav';
import { WalletButton } from '@/components/wallet/WalletButton';
import { Spinner } from '@/components/ui/Spinner';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { connected, connecting } = useWallet();
  const router = useRouter();

  useEffect(() => {
    if (!connecting && !connected) {
      router.replace('/login');
    }
  }, [connected, connecting, router]);

  if (connecting) {
    return (
      <div className="min-h-screen bg-navy-900 flex items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (!connected) return null;

  return (
    <div className="min-h-screen bg-navy-900 flex">
      <Sidebar />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="sticky top-0 z-30 h-16 flex items-center justify-between px-4 sm:px-6 border-b border-white/[0.06] bg-navy-900/90 backdrop-blur-xl lg:hidden">
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-lg bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center">
              <span className="text-white font-bold text-xs">P</span>
            </div>
            <span className="text-white font-semibold">Puente</span>
          </div>
          <WalletButton />
        </header>

        {/* Desktop top bar (right side only) */}
        <div className="hidden lg:flex items-center justify-end px-6 h-16 border-b border-white/[0.06]">
          <WalletButton />
        </div>

        <main className="flex-1 overflow-auto pb-20 lg:pb-6">{children}</main>
      </div>

      <MobileNav />
    </div>
  );
}
