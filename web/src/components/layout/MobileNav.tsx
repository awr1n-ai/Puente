'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  PlusCircle,
  Bell,
  Activity,
  Lock,
} from 'lucide-react';
import { clsx } from 'clsx';

const links = [
  { href: '/dashboard', label: 'Home', icon: LayoutDashboard },
  { href: '/dashboard/create', label: 'Create', icon: PlusCircle },
  { href: '/dashboard/approvals', label: 'Approvals', icon: Bell },
  { href: '/dashboard/escrow', label: 'Escrow', icon: Lock },
  { href: '/dashboard/activity', label: 'Activity', icon: Activity },
];

export function MobileNav() {
  const pathname = usePathname();

  return (
    <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-white/[0.07] bg-navy-900/95 backdrop-blur-xl">
      <div className="flex">
        {links.map(({ href, label, icon: Icon }) => {
          const active = href === '/dashboard'
            ? pathname === '/dashboard'
            : pathname.startsWith(href);

          return (
            <Link
              key={href}
              href={href}
              className={clsx(
                'flex-1 flex flex-col items-center justify-center py-3 gap-1 text-xs font-medium transition-colors',
                active ? 'text-blue-400' : 'text-slate-500 hover:text-white'
              )}
            >
              <Icon className="h-5 w-5" />
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
