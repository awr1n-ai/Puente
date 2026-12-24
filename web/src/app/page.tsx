import Link from "next/link";
import { Navbar } from "@/components/navigation/Navbar";
import {
  ArrowRight,
  Shield,
  Zap,
  Globe,
  CheckCircle,
  Layers,
  Lock,
  Clock,
  ScanLine,
} from "lucide-react";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-navy-900 overflow-x-hidden">
      <Navbar />

      {/* ── Hero ── */}
      <section className="relative pt-32 pb-24 px-4">
        {/* Background glow */}
        <div className="absolute inset-x-0 top-0 h-[600px] bg-hero-glow pointer-events-none" />
        <div className="absolute top-24 left-1/2 -translate-x-1/2 w-[600px] h-[300px] bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative max-w-5xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-blue-500/20 bg-blue-500/10 text-blue-400 text-xs font-medium mb-8">
            <span className="h-1.5 w-1.5 rounded-full bg-blue-400 animate-pulse" />
            Built for Stellar Hackathon 2026
          </div>

          <h1 className="text-5xl sm:text-6xl lg:text-7xl font-bold tracking-tight leading-[1.08] mb-6">
            <span className="text-white">Send money.</span>
            <br />
            <span className="text-gradient-blue">Keep its purpose.</span>
          </h1>

          <p className="text-lg sm:text-xl text-slate-400 max-w-2xl mx-auto leading-relaxed mb-10">
            Puente lets you send USDC in purpose-based spending buckets. Your family receives funds
            they can only use for what you intended — school, medicine, rent — with full
            transparency on every payment.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/dashboard/create"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-base transition-colors shadow-blue-glow"
            >
              Create a Bridge
              <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href="#how-it-works"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl border border-white/[0.12] text-white hover:bg-white/[0.05] font-medium text-base transition-colors"
            >
              See how it works
            </a>
          </div>

          {/* Hero visual: bridge preview */}
          <div className="mt-20 max-w-2xl mx-auto">
            <div className="rounded-2xl border border-white/[0.1] bg-surface-1 shadow-[0_32px_80px_rgba(0,0,0,0.5)] p-6 text-left">
              <div className="flex items-center justify-between mb-5">
                <div>
                  <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">Bridge</p>
                  <p className="text-white font-semibold">Linh → Mẹ in Vietnam</p>
                </div>
                <div className="text-right">
                  <p className="text-2xl font-bold text-white">
                    $300 <span className="text-sm font-normal text-slate-500">USDC</span>
                  </p>
                  <span className="inline-flex items-center gap-1 text-xs text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    Active
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                {[
                  { name: "School", amount: 150, color: "bg-blue-500", rule: "Free", pct: 60 },
                  {
                    name: "Medicine",
                    amount: 100,
                    color: "bg-purple-500",
                    rule: "Merchant Locked",
                    pct: 25,
                  },
                  { name: "Free", amount: 50, color: "bg-emerald-500", rule: "Free", pct: 10 },
                ].map((bucket) => (
                  <div
                    key={bucket.name}
                    className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-4"
                  >
                    <div
                      className={`h-8 w-8 rounded-lg ${bucket.color}/20 flex items-center justify-center mb-3`}
                    >
                      <div className={`h-3 w-3 rounded-sm ${bucket.color}/80`} />
                    </div>
                    <p className="text-sm font-medium text-white mb-0.5">{bucket.name}</p>
                    <p className="text-lg font-bold text-white">${bucket.amount}</p>
                    <p className="text-xs text-slate-500 mt-1">{bucket.rule}</p>
                    <div className="mt-3 h-1.5 w-full rounded-full bg-white/[0.06]">
                      <div
                        className={`h-full rounded-full ${bucket.color}`}
                        style={{ width: `${bucket.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Problem / Solution ── */}
      <section className="py-24 px-4 border-t border-white/[0.05]">
        <div className="max-w-5xl mx-auto">
          <div className="grid md:grid-cols-2 gap-8">
            <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-8">
              <div className="h-10 w-10 rounded-xl bg-red-500/15 flex items-center justify-center mb-5">
                <span className="text-xl">😔</span>
              </div>
              <h3 className="text-lg font-semibold text-white mb-3">Without Puente</h3>
              <ul className="space-y-2.5 text-sm text-slate-400">
                {[
                  "You wire $300 — it lands in a bank account",
                  "No visibility into how it's spent",
                  "Money gets used for unexpected things",
                  "You can't enforce your intentions",
                  "Trust is fragile, relationships are strained",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <span className="mt-0.5 text-red-500">×</span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-8">
              <div className="h-10 w-10 rounded-xl bg-emerald-500/15 flex items-center justify-center mb-5">
                <span className="text-xl">✨</span>
              </div>
              <h3 className="text-lg font-semibold text-white mb-3">With Puente</h3>
              <ul className="space-y-2.5 text-sm text-slate-400">
                {[
                  "Create spending buckets for each purpose",
                  "Recipients pay merchants directly via QR",
                  "Large payments require your approval",
                  "Real-time visibility on every transaction",
                  "Unused funds come back to you automatically",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <CheckCircle className="h-4 w-4 mt-0.5 text-emerald-500 flex-shrink-0" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ── How it works ── */}
      <section id="how-it-works" className="py-24 px-4 border-t border-white/[0.05]">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-16">
            <p className="text-xs text-blue-400 uppercase tracking-widest font-medium mb-3">
              The Process
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold text-white mb-4">How Puente works</h2>
            <p className="text-slate-400 max-w-xl mx-auto">
              A simple four-step process that gives you complete control from Seoul to Hanoi.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                step: "01",
                icon: Globe,
                title: "Create a Bridge",
                desc: "Set a recipient wallet address, total amount, and destination country.",
              },
              {
                step: "02",
                icon: Layers,
                title: "Allocate buckets",
                desc: "Divide funds into 2–4 purpose buckets: school, medicine, rent, and free spending.",
              },
              {
                step: "03",
                icon: ScanLine,
                title: "Spend with purpose",
                desc: "Your family scans QR codes at approved merchants. Each bucket enforces its own rules.",
              },
              {
                step: "04",
                icon: Activity,
                title: "Track every payment",
                desc: "You see every transaction in real time. Approve large payments from your phone.",
              },
            ].map(({ step, icon: Icon, title, desc }) => (
              <div
                key={step}
                className="relative rounded-2xl border border-white/[0.07] bg-surface-1 p-6"
              >
                <div className="absolute -top-3 -left-1 text-xs font-bold text-slate-600">
                  {step}
                </div>
                <div className="h-10 w-10 rounded-xl bg-blue-600/15 border border-blue-500/20 flex items-center justify-center mb-4">
                  <Icon className="h-5 w-5 text-blue-400" />
                </div>
                <h3 className="font-semibold text-white mb-2 text-sm">{title}</h3>
                <p className="text-sm text-slate-400 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Spending rules ── */}
      <section id="for-recipients" className="py-24 px-4 border-t border-white/[0.05]">
        <div className="max-w-5xl mx-auto">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div>
              <p className="text-xs text-blue-400 uppercase tracking-widest font-medium mb-3">
                Spending Rules
              </p>
              <h2 className="text-3xl sm:text-4xl font-bold text-white mb-5">
                Every bucket plays by its own rules
              </h2>
              <p className="text-slate-400 leading-relaxed mb-8">
                You choose exactly how each bucket can be spent. The smart contract enforces the
                rules — no workarounds, no surprises.
              </p>

              <div className="space-y-4">
                {[
                  {
                    icon: "🔓",
                    title: "Free",
                    desc: "Recipient can spend anywhere, any time, within the balance.",
                    color: "emerald",
                  },
                  {
                    icon: "🏪",
                    title: "Merchant Locked",
                    desc: "Payments only go to wallet addresses you pre-approve — specific pharmacies, schools, landlords.",
                    color: "orange",
                  },
                  {
                    icon: "✋",
                    title: "Approval Required",
                    desc: "The recipient requests a payment and you approve it from your device before any money moves.",
                    color: "purple",
                  },
                ].map(({ icon, title, desc, color }) => (
                  <div
                    key={title}
                    className="flex gap-4 p-4 rounded-xl border border-white/[0.07] bg-surface-1"
                  >
                    <div
                      className={`text-xl flex-shrink-0 h-10 w-10 flex items-center justify-center rounded-xl bg-${color}-500/10`}
                    >
                      {icon}
                    </div>
                    <div>
                      <p className="font-medium text-white text-sm mb-0.5">{title}</p>
                      <p className="text-sm text-slate-400 leading-relaxed">{desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-white/[0.1] bg-surface-1 p-6 shadow-card">
              <p className="text-xs text-slate-500 uppercase tracking-wider mb-4">
                Approval request
              </p>
              <div className="space-y-3">
                <div className="flex items-start gap-3 p-4 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                  <div className="h-9 w-9 rounded-xl bg-purple-500/15 flex items-center justify-center flex-shrink-0">
                    <span className="text-sm">👩</span>
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-white">Mẹ wants to pay</p>
                    <p className="text-xs text-slate-400 mt-0.5">Hanoi General Hospital</p>
                    <p className="text-lg font-bold text-white mt-2">$85 USDC</p>
                    <p className="text-xs text-slate-500">from Medicine bucket · 2 mins ago</p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button className="flex-1 py-2.5 rounded-xl bg-emerald-600/20 border border-emerald-500/30 text-emerald-400 text-sm font-medium hover:bg-emerald-600/30 transition-colors">
                    Approve
                  </button>
                  <button className="flex-1 py-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm font-medium hover:bg-red-500/20 transition-colors">
                    Decline
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Trustless escrow ── */}
      <section className="py-24 px-4 border-t border-white/[0.05]">
        <div className="max-w-5xl mx-auto">
          <div className="rounded-3xl border border-white/[0.08] bg-gradient-to-br from-surface-1 to-surface-2 p-10 md:p-14">
            <div className="grid md:grid-cols-2 gap-10 items-center">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-amber-500/20 bg-amber-500/10 text-amber-400 text-xs font-medium mb-6">
                  <Lock className="h-3 w-3" />
                  Trustless Work Integration
                </div>
                <h2 className="text-3xl font-bold text-white mb-4">
                  Large payments, protected by escrow
                </h2>
                <p className="text-slate-400 leading-relaxed mb-6">
                  When a payment is too large to approve instantly, Puente creates a trustless
                  escrow contract on Stellar. Funds are locked until milestones are met — both
                  parties are protected.
                </p>
                <div className="space-y-2.5">
                  {[
                    "Milestone-based release",
                    "Dispute resolution built in",
                    "Fully on-chain via Trustless Work",
                    "No intermediary holds your money",
                  ].map((item) => (
                    <div key={item} className="flex items-center gap-2 text-sm text-slate-300">
                      <Shield className="h-4 w-4 text-amber-400 flex-shrink-0" />
                      {item}
                    </div>
                  ))}
                </div>
              </div>
              <div className="space-y-3">
                {[
                  { milestone: "Medical consultation", amount: "$120", status: "completed" },
                  { milestone: "Medication course", amount: "$60", status: "funded" },
                  { milestone: "Follow-up visit", amount: "$80", status: "pending" },
                ].map(({ milestone, amount, status }) => (
                  <div
                    key={milestone}
                    className="flex items-center gap-4 p-4 rounded-xl bg-white/[0.04] border border-white/[0.07]"
                  >
                    <div
                      className={`h-2.5 w-2.5 rounded-full flex-shrink-0 ${
                        status === "completed"
                          ? "bg-emerald-400"
                          : status === "funded"
                            ? "bg-blue-400"
                            : "bg-slate-500"
                      }`}
                    />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-white">{milestone}</p>
                      <p className="text-xs text-slate-500 capitalize">{status}</p>
                    </div>
                    <p className="text-sm font-semibold text-white">{amount}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Stellar ecosystem ── */}
      <section className="py-20 px-4 border-t border-white/[0.05]">
        <div className="max-w-5xl mx-auto text-center">
          <p className="text-xs text-slate-500 uppercase tracking-widest mb-8">Powered by</p>
          <div className="flex flex-wrap items-center justify-center gap-6">
            {[
              { name: "Stellar Network", desc: "Testnet · Soroban smart contracts" },
              { name: "PurposeVault", desc: "Audited Soroban bucket contract" },
              { name: "USDC (Circle)", desc: "Stellar Asset Contract, Testnet" },
              { name: "Freighter", desc: "Browser wallet signing" },
            ].map(({ name, desc }) => (
              <div
                key={name}
                className="px-6 py-4 rounded-2xl border border-white/[0.07] bg-surface-1 text-left min-w-[160px]"
              >
                <div className="flex items-center gap-2 mb-1">
                  <Zap className="h-3.5 w-3.5 text-blue-400" />
                  <p className="text-sm font-semibold text-white">{name}</p>
                </div>
                <p className="text-xs text-slate-500">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA ── */}
      <section className="py-24 px-4 border-t border-white/[0.05]">
        <div className="max-w-2xl mx-auto text-center">
          <div className="relative">
            <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-40 bg-blue-600/10 rounded-full blur-3xl" />
            <div className="relative">
              <h2 className="text-4xl font-bold text-white mb-5">
                Ready to build your first Bridge?
              </h2>
              <p className="text-slate-400 mb-8">
                Connect your Freighter wallet and create a purpose-based bridge in under 2 minutes.
              </p>
              <div className="flex items-center justify-center gap-4">
                <Link
                  href="/dashboard/create"
                  className="inline-flex items-center gap-2 px-8 py-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-base transition-colors shadow-blue-glow"
                >
                  Create a Bridge
                  <ArrowRight className="h-5 w-5" />
                </Link>
              </div>
              <p className="mt-4 text-xs text-slate-600">
                Stellar testnet · No real funds required
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="border-t border-white/[0.06] py-10 px-4">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="h-7 w-7 rounded-lg bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center">
              <span className="text-white font-bold text-xs">P</span>
            </div>
            <span className="text-white font-semibold">Puente</span>
            <span className="text-slate-600 text-sm">— Send Money With a Purpose</span>
          </div>
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <Clock className="h-3.5 w-3.5" />
            <span>Stellar Hackathon 2026 · Testnet Demo</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

function Activity({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
    </svg>
  );
}
