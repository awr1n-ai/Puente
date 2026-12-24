"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { WalletButton } from "@/components/wallet/WalletButton";

export function Navbar() {
  const pathname = usePathname();
  const isLanding = pathname === "/";

  return (
    <nav className="fixed top-0 left-0 right-0 z-40 glass-nav">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-blue-400 to-blue-700 flex items-center justify-center shadow-blue-glow group-hover:scale-105 transition-transform">
              <span className="text-white font-bold text-sm">P</span>
            </div>
            <span className="text-white font-semibold text-lg tracking-tight">Puente</span>
          </Link>

          <div className="flex items-center gap-6">
            {isLanding && (
              <div className="hidden md:flex items-center gap-6">
                <a
                  href="#how-it-works"
                  className="text-sm text-slate-400 hover:text-white transition-colors"
                >
                  How it works
                </a>
                <a
                  href="#for-recipients"
                  className="text-sm text-slate-400 hover:text-white transition-colors"
                >
                  For families
                </a>
              </div>
            )}
            {!isLanding && (
              <Link
                href="/dashboard"
                className="text-sm text-slate-400 hover:text-white transition-colors"
              >
                Dashboard
              </Link>
            )}
            <WalletButton />
          </div>
        </div>
      </div>
    </nav>
  );
}
