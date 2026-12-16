import type { Metadata } from 'next';
import './globals.css';
import dynamic from 'next/dynamic';

const WalletProvider = dynamic(
  () => import('@/lib/wallet/provider').then(m => ({ default: m.WalletProvider })),
  { ssr: false }
);

const DevColdStart = dynamic(() => import('./DevColdStart'), { ssr: false });

export const metadata: Metadata = {
  title: 'Puente — Send Money With a Purpose',
  description:
    'Purpose-based international remittances. Send USDC in spending buckets and keep control over how your money is used.',
  keywords: ['remittance', 'stellar', 'USDC', 'purpose', 'fintech', 'blockchain'],
  openGraph: {
    title: 'Puente — Send Money With a Purpose',
    description:
      'Purpose-based international remittances built on Stellar.',
    type: 'website',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased" style={{ background: '#2e1816' }}>
        <DevColdStart />
        <WalletProvider>{children}</WalletProvider>
      </body>
    </html>
  );
}
