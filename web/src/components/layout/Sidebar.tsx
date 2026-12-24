"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, PlusCircle, Bell, Lock, Activity, ArrowLeft } from "lucide-react";
import { clsx } from "clsx";

const links = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/dashboard/create", label: "Create Bridge", icon: PlusCircle },
  { href: "/dashboard/approvals", label: "Approvals", icon: Bell },
  { href: "/dashboard/escrow", label: "Escrow", icon: Lock },
  { href: "/dashboard/activity", label: "Activity", icon: Activity },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside
      className="hidden lg:flex w-60 flex-shrink-0 flex-col border-r border-white/[0.07] h-screen sticky top-0"
      style={{
        background: "rgba(6,11,24,0.7)",
        backdropFilter: "blur(20px)",
        WebkitBackdropFilter: "blur(20px)",
      }}
    >
      <div className="flex items-center gap-2.5 px-5 h-16 border-b border-white/[0.06]">
        <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-blue-400 to-blue-700 flex items-center justify-center shadow-blue-glow">
          <span className="text-white font-bold text-sm">P</span>
        </div>
        <span className="text-white font-semibold text-lg">Puente</span>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-0.5">
        {links.map(({ href, label, icon: Icon }) => {
          const active =
            href === "/dashboard" ? pathname === "/dashboard" : pathname.startsWith(href);

          return (
            <Link
              key={href}
              href={href}
              className={clsx(
                "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all",
                active
                  ? "bg-blue-600/15 text-blue-400 border border-blue-500/25 shadow-[0_0_12px_rgba(37,99,235,0.15)]"
                  : "text-slate-400 hover:text-white hover:bg-white/[0.06] border border-transparent",
              )}
            >
              <Icon className="h-4 w-4 flex-shrink-0" />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="px-3 py-4 border-t border-white/[0.06]">
        <Link
          href="/recipient"
          className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors border border-transparent"
        >
          <ArrowLeft className="h-4 w-4" />
          Recipient View
        </Link>
      </div>
    </aside>
  );
}
