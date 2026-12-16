'use client';

import Link from 'next/link';
import { ArrowRight, CheckCircle, Shield, Lock } from 'lucide-react';
import { WalletButton } from '@/components/wallet/WalletButton';

const mono: React.CSSProperties = { fontFamily: "'JetBrains Mono', monospace" };
const headline = (size: string): React.CSSProperties => ({
  fontFamily: "'Inter Tight', 'Inter', system-ui, sans-serif",
  fontWeight: 400,
  letterSpacing: '-0.055em',
  lineHeight: 1.0,
  color: '#efe6d8',
  fontSize: size,
});
const pill: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  height: '2rem',
  padding: '0 0.9rem',
  borderRadius: '999px',
  border: '1px solid rgba(239,230,216,.35)',
  color: '#efe6d8',
  fontSize: '0.68rem',
  letterSpacing: '0.08em',
  ...mono,
};
const card: React.CSSProperties = {
  background: '#351b1b',
  borderRadius: '0.4rem',
  border: '1px solid rgba(239,230,216,.06)',
};

export default function LandingPageClient() {
  return (
    <div style={{ fontFamily: "'Inter Tight', 'Inter', system-ui, sans-serif" }}>

      {/* ═══════════════════════════════════════
          HERO — Warm Beige
          ═══════════════════════════════════════ */}
      <section style={{ background: '#e4e0d1', position: 'relative', overflow: 'hidden', minHeight: '100vh' }}>

        {/* Circuit wire decoration */}
        <svg
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
          viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" fill="none" aria-hidden="true">
          <path stroke="#c8c3b2" strokeWidth="1.2" d="M 0,220 H 100 V 380 H 265"/>
          <path stroke="#c8c3b2" strokeWidth="1.2" d="M 0,300 H 240 V 500"/>
          <path stroke="#c8c3b2" strokeWidth="1.2" d="M 0,460 H 72 V 420 H 320"/>
          <path stroke="#c8c3b2" strokeWidth="1.2" d="M 1440,220 H 1340 V 380 H 1175"/>
          <path stroke="#c8c3b2" strokeWidth="1.2" d="M 1440,300 H 1200 V 500"/>
          <path stroke="#c8c3b2" strokeWidth="1.2" d="M 1440,460 H 1368 V 420 H 1120"/>
          <rect x="96" y="366" width="24" height="28" rx="3" fill="#d8d4c3" stroke="#c8c3b2" strokeWidth="1"/>
          <rect x="228" y="486" width="20" height="36" rx="3" fill="#d8d4c3" stroke="#c8c3b2" strokeWidth="1"/>
          <rect x="1180" y="366" width="24" height="28" rx="3" fill="#d8d4c3" stroke="#c8c3b2" strokeWidth="1"/>
          <rect x="1192" y="486" width="20" height="36" rx="3" fill="#d8d4c3" stroke="#c8c3b2" strokeWidth="1"/>
        </svg>

        {/* Nav */}
        <nav style={{ position: 'relative', zIndex: 20, padding: '1.5rem 2.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', textDecoration: 'none' }}>
            <div style={{ width: '2.1rem', height: '2.1rem', borderRadius: '0.4rem', background: '#7b3237', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <span style={{ color: '#efe6d8', fontWeight: 700, fontSize: '0.85rem' }}>P</span>
            </div>
            <span style={{ color: '#1b1613', fontWeight: 500, fontSize: '1.15rem', letterSpacing: '-0.03em' }}>Puente</span>
          </Link>

          <div className="hidden md:flex" style={{ alignItems: 'center', gap: '2.5rem' }}>
            <a href="#process" style={{ color: '#8a857a', fontSize: '0.88rem', textDecoration: 'none' }}>How it works</a>
            <a href="#rules" style={{ color: '#8a857a', fontSize: '0.88rem', textDecoration: 'none' }}>For families</a>
            <a href="#escrow" style={{ color: '#8a857a', fontSize: '0.88rem', textDecoration: 'none' }}>Escrow</a>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <WalletButton />
            <Link href="/dashboard/create" style={{ padding: '0.5rem 1.1rem', borderRadius: '0.35rem', background: '#7b3237', color: '#efe6d8', fontSize: '0.88rem', fontWeight: 500, textDecoration: 'none' }}>
              Create Bridge
            </Link>
          </div>
        </nav>

        {/* Hero content */}
        <div style={{ position: 'relative', zIndex: 10, maxWidth: '900px', margin: '0 auto', padding: '4.5rem 2rem 7rem', textAlign: 'center' }}>

          {/* Badge */}
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', padding: '0.4rem 1rem', borderRadius: '999px', border: '1px solid #c5c0ae', marginBottom: '2.5rem' }}>
            <span style={{ width: '0.4rem', height: '0.4rem', borderRadius: '50%', background: '#7b3237', display: 'inline-block', flexShrink: 0 }} />
            <span style={{ color: '#77726a', fontSize: '0.7rem', ...mono, letterSpacing: '0.08em' }}>STELLAR HACKATHON 2026</span>
          </div>

          {/* H1 */}
          <h1 style={{
            fontFamily: "'Inter Tight', 'Inter', system-ui, sans-serif",
            fontSize: 'clamp(3.8rem, 8vw, 7rem)',
            fontWeight: 400,
            lineHeight: 0.95,
            letterSpacing: '-0.065em',
            color: '#1b1613',
            marginBottom: '1.8rem',
          }}>
            Send money.<br />
            <span style={{ color: '#8f8279' }}>Keep its purpose.</span>
          </h1>

          {/* Sub */}
          <p style={{ maxWidth: '36rem', margin: '0 auto 2.8rem', fontSize: '1.1rem', lineHeight: 1.55, color: '#8a857a' }}>
            Create spending buckets for school, medicine, and rent on Stellar. Your family spends via QR — you keep full visibility and control over every payment.
          </p>

          {/* CTAs */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', justifyContent: 'center', marginBottom: '5rem' }}>
            <Link href="/dashboard/create" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', padding: '0.9rem 1.9rem', borderRadius: '0.4rem', background: '#7b3237', color: '#efe6d8', fontWeight: 500, fontSize: '1rem', textDecoration: 'none' }}>
              Create a Bridge <ArrowRight style={{ width: '1rem', height: '1rem' }} />
            </Link>
            <a href="#process" style={{ display: 'inline-flex', alignItems: 'center', padding: '0.9rem 1.9rem', borderRadius: '0.4rem', background: 'rgba(255,255,255,.8)', color: '#1b1613', fontWeight: 500, fontSize: '1rem', textDecoration: 'none' }}>
              See how it works
            </a>
          </div>

          {/* Bridge preview card */}
          <div style={{ maxWidth: '460px', margin: '0 auto', background: '#351b1b', borderRadius: '0.5rem', padding: '1.8rem', boxShadow: '0 40px 100px rgba(27,6,3,.4), 0 8px 24px rgba(0,0,0,.2)', textAlign: 'left' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '1.4rem' }}>
              <div>
                <p style={{ color: '#7a5f58', fontSize: '0.65rem', marginBottom: '0.3rem', ...mono, letterSpacing: '0.07em' }}>BRIDGE</p>
                <p style={{ color: '#f3ebe3', fontWeight: 500, fontSize: '1rem', letterSpacing: '-0.02em' }}>Linh → Mẹ in Vietnam</p>
              </div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.25rem 0.65rem', borderRadius: '999px', background: 'rgba(52,211,153,.1)', border: '1px solid rgba(52,211,153,.2)' }}>
                <span style={{ width: '0.4rem', height: '0.4rem', borderRadius: '50%', background: '#34d399', display: 'inline-block' }} />
                <span style={{ color: '#34d399', fontSize: '0.63rem', ...mono }}>Active</span>
              </div>
            </div>

            <p style={{ color: '#f3ebe3', fontSize: '2.1rem', fontWeight: 400, letterSpacing: '-0.045em', marginBottom: '1.5rem' }}>
              $300 <span style={{ color: '#7a5f58', fontSize: '0.9rem' }}>USDC</span>
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              {[
                { name: 'School', amount: '$150', pct: 50, color: '#7b3237' },
                { name: 'Medicine', amount: '$100', pct: 33, color: '#a8706a' },
                { name: 'Free spending', amount: '$50', pct: 17, color: '#4a2f2d' },
              ].map(b => (
                <div key={b.name}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                    <span style={{ color: '#f3ebe3', fontSize: '0.82rem' }}>{b.name}</span>
                    <span style={{ color: '#7a5f58', fontSize: '0.8rem', ...mono }}>{b.amount}</span>
                  </div>
                  <div style={{ height: '3px', borderRadius: '99px', background: 'rgba(255,255,255,.07)' }}>
                    <div style={{ height: '100%', borderRadius: '99px', background: b.color, width: `${b.pct}%` }} />
                  </div>
                </div>
              ))}
            </div>

            <div style={{ marginTop: '1.4rem', paddingTop: '1rem', borderTop: '1px solid rgba(239,230,216,.07)', display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: '#4a2f2d', fontSize: '0.63rem', ...mono }}>Stellar Testnet · 3 buckets</span>
              <span style={{ color: '#4a2f2d', fontSize: '0.63rem', ...mono }}>⬡ Soroban</span>
            </div>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════
          DARK — All sections below hero
          ═══════════════════════════════════════ */}
      <div style={{ background: '#2e1816' }}>

        {/* Stats strip */}
        <div style={{ borderBottom: '1px solid rgba(239,230,216,.07)', padding: '3rem 2rem' }}>
          <div style={{ maxWidth: '880px', margin: '0 auto', display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: '2rem', textAlign: 'center' }}>
            {[
              { num: '100%', label: 'On-chain transparency' },
              { num: '~3s', label: 'Stellar settlement' },
              { num: '0 fees', label: 'On testnet today' },
            ].map(s => (
              <div key={s.label}>
                <p style={{ ...headline('clamp(2rem,4vw,2.8rem)'), marginBottom: '0.4rem' }}>{s.num}</p>
                <p style={{ color: '#7a5f58', fontSize: '0.88rem' }}>{s.label}</p>
              </div>
            ))}
          </div>
        </div>

        {/* ── How it works ── */}
        <section id="process" style={{ padding: '8rem 2rem' }}>
          <div style={{ maxWidth: '1000px', margin: '0 auto' }}>
            <div style={{ marginBottom: '3rem' }}>
              <span style={pill}>THE PROCESS</span>
            </div>
            <h2 style={{ ...headline('clamp(2.5rem,5vw,4.5rem)'), marginBottom: '4rem', maxWidth: '28rem' }}>
              Four steps to purposeful money.
            </h2>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px,1fr))', gap: '1.2rem' }}>
              {[
                { n: '01', title: 'Create a Bridge', desc: 'Set a recipient wallet, total USDC amount, and destination country.' },
                { n: '02', title: 'Allocate buckets', desc: 'Divide funds into 2–4 purpose buckets: school, medicine, rent, free.' },
                { n: '03', title: 'Spend with QR', desc: 'Your family scans QR codes at merchants. Each bucket enforces its own spending rules.' },
                { n: '04', title: 'Track every payment', desc: 'Real-time visibility. Approve large payments from your phone before they go through.' },
              ].map(s => (
                <div key={s.n} style={{ ...card, padding: '1.8rem' }}>
                  <p style={{ color: '#4a2f2d', fontSize: '0.72rem', ...mono, marginBottom: '1.2rem' }}>{s.n}</p>
                  <p style={{ color: '#f3ebe3', fontWeight: 500, fontSize: '0.95rem', marginBottom: '0.6rem', letterSpacing: '-0.02em' }}>{s.title}</p>
                  <p style={{ color: '#a8958d', fontSize: '0.83rem', lineHeight: 1.55 }}>{s.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Problem / Solution ── */}
        <section style={{ padding: '0 2rem 8rem' }}>
          <div style={{ maxWidth: '1000px', margin: '0 auto' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.2rem' }}>
              {/* Without */}
              <div style={{ ...card, padding: '2.2rem' }}>
                <div style={{ width: '2.4rem', height: '2.4rem', borderRadius: '0.3rem', background: 'rgba(239,68,68,.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1.4rem', fontSize: '1rem' }}>😔</div>
                <h3 style={{ color: '#f3ebe3', fontSize: '1rem', fontWeight: 500, letterSpacing: '-0.025em', marginBottom: '1.2rem' }}>Without Puente</h3>
                <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {[
                    'You wire $300 — it lands in a bank account',
                    'No visibility into how it\'s spent',
                    'Money used for unintended things',
                    'You can\'t enforce your intentions',
                    'Trust breaks down over time',
                  ].map(item => (
                    <li key={item} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem', color: '#a8958d', fontSize: '0.85rem', lineHeight: 1.5 }}>
                      <span style={{ color: '#7b3237', fontWeight: 700, flexShrink: 0 }}>×</span>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>

              {/* With */}
              <div style={{ ...card, padding: '2.2rem', borderTop: '2px solid #7b3237' }}>
                <div style={{ width: '2.4rem', height: '2.4rem', borderRadius: '0.3rem', background: 'rgba(52,211,153,.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1.4rem', fontSize: '1rem' }}>✨</div>
                <h3 style={{ color: '#f3ebe3', fontSize: '1rem', fontWeight: 500, letterSpacing: '-0.025em', marginBottom: '1.2rem' }}>With Puente</h3>
                <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {[
                    'Create spending buckets for each purpose',
                    'Recipients pay merchants via QR scan',
                    'Large payments require your approval',
                    'Real-time visibility on every transaction',
                    'Unused funds return to you on expiry',
                  ].map(item => (
                    <li key={item} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem', color: '#a8958d', fontSize: '0.85rem', lineHeight: 1.5 }}>
                      <CheckCircle style={{ color: '#34d399', flexShrink: 0, marginTop: '0.1rem', width: '0.9rem', height: '0.9rem' }} />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* ── Spending Rules ── */}
        <section id="rules" style={{ padding: '0 2rem 8rem' }}>
          <div style={{ maxWidth: '1000px', margin: '0 auto' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '5rem', alignItems: 'start' }}>

              {/* Left copy */}
              <div>
                <div style={{ marginBottom: '2.5rem' }}>
                  <span style={pill}>SPENDING RULES</span>
                </div>
                <h2 style={{ ...headline('clamp(2rem,4vw,3.4rem)'), marginBottom: '1.4rem' }}>
                  Every bucket plays by its own rules.
                </h2>
                <p style={{ color: '#b9aaa2', lineHeight: 1.6, marginBottom: '2.5rem', fontSize: '0.95rem' }}>
                  You choose exactly how each bucket can be spent. The smart contract enforces the rules — no workarounds, no surprises.
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                  {[
                    { icon: '🔓', title: 'Free', desc: 'Recipient spends anywhere, within the balance.' },
                    { icon: '🏪', title: 'Merchant Locked', desc: 'Payments only to pre-approved wallet addresses — specific pharmacies, schools, landlords.' },
                    { icon: '✋', title: 'Approval Required', desc: 'Recipient requests a payment. You approve it from your device before any money moves.' },
                  ].map(r => (
                    <div key={r.title} style={{ display: 'flex', gap: '1rem', padding: '1.1rem 1.2rem', ...card }}>
                      <span style={{ fontSize: '1rem', flexShrink: 0, marginTop: '0.1rem' }}>{r.icon}</span>
                      <div>
                        <p style={{ color: '#f3ebe3', fontWeight: 500, fontSize: '0.88rem', marginBottom: '0.3rem', letterSpacing: '-0.02em' }}>{r.title}</p>
                        <p style={{ color: '#a8958d', fontSize: '0.8rem', lineHeight: 1.5 }}>{r.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Right: approval mockup */}
              <div style={{ ...card, padding: '1.8rem', borderTop: '2px solid #7b3237' }}>
                <p style={{ color: '#4a2f2d', fontSize: '0.63rem', ...mono, letterSpacing: '0.07em', marginBottom: '1.4rem' }}>APPROVAL REQUEST</p>

                <div style={{ background: '#261210', borderRadius: '0.3rem', padding: '1.2rem', marginBottom: '1.1rem' }}>
                  <div style={{ display: 'flex', gap: '0.9rem', alignItems: 'flex-start' }}>
                    <div style={{ width: '2.4rem', height: '2.4rem', borderRadius: '0.3rem', background: '#7b3237', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontSize: '0.95rem' }}>👩</div>
                    <div style={{ flex: 1 }}>
                      <p style={{ color: '#f3ebe3', fontWeight: 500, fontSize: '0.88rem', marginBottom: '0.2rem', letterSpacing: '-0.02em' }}>Mẹ wants to pay</p>
                      <p style={{ color: '#a8958d', fontSize: '0.75rem', marginBottom: '0.6rem' }}>Hanoi General Hospital</p>
                      <p style={{ color: '#f3ebe3', fontSize: '1.5rem', fontWeight: 400, letterSpacing: '-0.04em', marginBottom: '0.2rem' }}>
                        $85 <span style={{ color: '#7a5f58', fontSize: '0.78rem' }}>USDC</span>
                      </p>
                      <p style={{ color: '#4a2f2d', fontSize: '0.63rem', ...mono }}>Medicine bucket · 2 mins ago</p>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.75rem' }}>
                  <button style={{ flex: 1, padding: '0.65rem', borderRadius: '0.3rem', background: '#7b3237', color: '#efe6d8', fontWeight: 500, fontSize: '0.83rem', border: 'none', cursor: 'pointer' }}>
                    Approve
                  </button>
                  <button style={{ flex: 1, padding: '0.65rem', borderRadius: '0.3rem', background: 'rgba(239,68,68,.08)', color: '#f87171', fontWeight: 500, fontSize: '0.83rem', border: '1px solid rgba(239,68,68,.18)', cursor: 'pointer' }}>
                    Decline
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── Escrow ── */}
        <section id="escrow" style={{ padding: '0 2rem 8rem' }}>
          <div style={{ maxWidth: '1000px', margin: '0 auto' }}>
            <div style={{ background: '#351b1b', borderRadius: '0.5rem', padding: '3.5rem', border: '1px solid rgba(239,230,216,.06)', borderTop: '2px solid #b98a55' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4rem', alignItems: 'center' }}>

                <div>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', padding: '0.4rem 0.9rem', borderRadius: '999px', border: '1px solid rgba(185,138,85,.4)', color: '#b98a55', fontSize: '0.68rem', ...mono, letterSpacing: '0.08em', marginBottom: '1.8rem' }}>
                    <Lock style={{ width: '0.7rem', height: '0.7rem' }} />
                    TRUSTLESS WORK ESCROW
                  </div>
                  <h2 style={{ ...headline('clamp(1.8rem,3.5vw,2.8rem)'), marginBottom: '1.2rem' }}>
                    Large payments, protected by escrow.
                  </h2>
                  <p style={{ color: '#b9aaa2', lineHeight: 1.6, fontSize: '0.92rem', marginBottom: '1.8rem' }}>
                    When a payment exceeds your threshold, Puente creates a trustless escrow on Stellar. Funds are locked until milestones are met — no one can release them early.
                  </p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {['Milestone-based release', 'Dispute resolution built in', 'Fully on-chain via Trustless Work', 'No intermediary holds your money'].map(item => (
                      <div key={item} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', color: '#f3ebe3', fontSize: '0.85rem' }}>
                        <Shield style={{ color: '#b98a55', flexShrink: 0, width: '0.85rem', height: '0.85rem' }} />
                        {item}
                      </div>
                    ))}
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {[
                    { milestone: 'Medical consultation', amount: '$120', status: 'completed' },
                    { milestone: 'Medication course', amount: '$60', status: 'funded' },
                    { milestone: 'Follow-up visit', amount: '$80', status: 'pending' },
                  ].map(({ milestone, amount, status }) => (
                    <div key={milestone} style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '1rem 1.2rem', borderRadius: '0.3rem', background: '#261210', border: '1px solid rgba(239,230,216,.05)' }}>
                      <div style={{ width: '0.55rem', height: '0.55rem', borderRadius: '50%', flexShrink: 0, background: status === 'completed' ? '#34d399' : status === 'funded' ? '#7b3237' : '#3d2420' }} />
                      <div style={{ flex: 1 }}>
                        <p style={{ color: '#f3ebe3', fontSize: '0.85rem', fontWeight: 500, letterSpacing: '-0.02em' }}>{milestone}</p>
                        <p style={{ color: '#4a2f2d', fontSize: '0.68rem', ...mono, textTransform: 'capitalize' }}>{status}</p>
                      </div>
                      <p style={{ color: '#f3ebe3', fontSize: '0.85rem', ...mono }}>{amount}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── Ecosystem ── */}
        <section style={{ padding: '0 2rem 8rem', textAlign: 'center' }}>
          <div style={{ maxWidth: '1000px', margin: '0 auto' }}>
            <p style={{ color: '#4a2f2d', fontSize: '0.68rem', ...mono, letterSpacing: '0.1em', marginBottom: '2.5rem' }}>POWERED BY</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', justifyContent: 'center' }}>
              {[
                { name: 'Stellar Network', desc: 'Testnet · Soroban contracts' },
                { name: 'Trustless Work', desc: 'On-chain escrow' },
                { name: 'Reflector Oracle', desc: 'USDC price feeds' },
                { name: 'Freighter', desc: 'Browser wallet' },
              ].map(({ name, desc }) => (
                <div key={name} style={{ padding: '1rem 1.5rem', ...card, border: '1px solid rgba(239,230,216,.07)', textAlign: 'left', minWidth: '160px' }}>
                  <p style={{ color: '#f3ebe3', fontWeight: 500, fontSize: '0.88rem', marginBottom: '0.3rem', letterSpacing: '-0.02em' }}>{name}</p>
                  <p style={{ color: '#4a2f2d', fontSize: '0.72rem', ...mono }}>{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── CTA ── */}
        <section style={{ padding: '6rem 2rem 8rem', borderTop: '1px solid rgba(239,230,216,.07)' }}>
          <div style={{ maxWidth: '600px', margin: '0 auto', textAlign: 'center' }}>
            <h2 style={{ ...headline('clamp(2.5rem,5vw,4rem)'), marginBottom: '1.4rem' }}>
              Ready to build your first Bridge?
            </h2>
            <p style={{ color: '#b9aaa2', marginBottom: '2.5rem', fontSize: '0.98rem', lineHeight: 1.65 }}>
              Connect your Freighter wallet and create a purpose-based bridge in under 2 minutes. Stellar testnet — no real funds needed.
            </p>
            <Link href="/dashboard/create" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem', padding: '1rem 2.2rem', borderRadius: '0.4rem', background: '#7b3237', color: '#efe6d8', fontWeight: 500, fontSize: '1.05rem', textDecoration: 'none', letterSpacing: '-0.02em' }}>
              Create a Bridge <ArrowRight style={{ width: '1.1rem', height: '1.1rem' }} />
            </Link>
          </div>
        </section>
      </div>

      {/* ── Footer ── */}
      <footer style={{ background: '#1a0d0c', borderTop: '1px solid rgba(239,230,216,.05)', padding: '2rem 2.5rem' }}>
        <div style={{ maxWidth: '1000px', margin: '0 auto', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <div style={{ width: '1.7rem', height: '1.7rem', borderRadius: '0.3rem', background: '#7b3237', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <span style={{ color: '#efe6d8', fontWeight: 700, fontSize: '0.72rem' }}>P</span>
            </div>
            <span style={{ color: '#efe6d8', fontWeight: 500, fontSize: '0.95rem', letterSpacing: '-0.025em' }}>Puente</span>
            <span style={{ color: '#4a2f2d', fontSize: '0.88rem' }}>— Send Money With a Purpose</span>
          </div>
          <span style={{ color: '#4a2f2d', fontSize: '0.72rem', ...mono }}>Stellar Hackathon 2026 · Testnet Demo</span>
        </div>
      </footer>
    </div>
  );
}
