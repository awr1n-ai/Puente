import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { WalletProvider } from '@/lib/wallet/provider';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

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
    <html lang="en" className={inter.variable}>
      <body className="min-h-screen bg-navy-900 antialiased">
        <WalletProvider>{children}</WalletProvider>
      </body>
    </html>
  );
}
