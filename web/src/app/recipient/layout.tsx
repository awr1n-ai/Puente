'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, ScanLine, Clock, ArrowLeft } from 'lucide-react';
import { clsx } from 'clsx';
import { WalletButton } from '@/components/wallet/WalletButton';

const tabs = [
  { href: '/recipient', label: 'Home', icon: Home },
  { href: '/recipient/scan', label: 'Scan & Pay', icon: ScanLine },
  { href: '/dashboard/activity', label: 'History', icon: Clock },
];

export default function RecipientLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen bg-navy-900 max-w-md mx-auto relative">
      {/* Mobile header */}
      <header className="sticky top-0 z-30 flex items-center justify-between px-4 h-14 border-b border-white/[0.06] bg-navy-900/90 backdrop-blur-xl">
        <div className="flex items-center gap-2">
          <Link href="/" className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-lg bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center">
              <span className="text-white font-bold text-xs">P</span>
            </div>
          </Link>
          <span className="text-white font-semibold text-sm">My Wallet</span>
        </div>
        <WalletButton />
      </header>

      <main className="pb-20">{children}</main>

      {/* Bottom nav */}
      <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md border-t border-white/[0.07] bg-navy-900/95 backdrop-blur-xl z-40">
        <div className="flex">
          {tabs.map(({ href, label, icon: Icon }) => {
            const active = href === '/recipient' ? pathname === '/recipient' : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={clsx(
                  'flex-1 flex flex-col items-center justify-center py-3 gap-1 text-xs font-medium transition-colors',
                  active ? 'text-blue-400' : 'text-slate-500'
                )}
              >
                <Icon className="h-5 w-5" />
                {label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
