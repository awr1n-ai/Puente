import dynamic from 'next/dynamic';

const LandingPageClient = dynamic(() => import('./LandingPageClient'), { ssr: false });

export default function Page() {
  return <LandingPageClient />;
}
