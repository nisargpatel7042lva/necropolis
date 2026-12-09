import { Suspense } from 'react';
import type { Metadata } from 'next';
import SeanceClient from '@/components/SeanceClient';

const MINT = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

// A shared séance link previews as that token's grave card instead of the site card.
export async function generateMetadata({ searchParams }: PageProps<'/seance'>): Promise<Metadata> {
  const { mint } = await searchParams;
  const title = 'Séance · Necropolis';
  if (typeof mint !== 'string' || !MINT.test(mint)) return { title };
  const description = 'What happened to the 25 Solana tokens that looked most like this one. Powered by Coingecko API.';
  const image = { url: `/api/og/${mint}.png`, width: 800, height: 800, alt: 'This token’s grave, with its ghost score' };
  return {
    title: 'A séance for this token · Necropolis',
    description,
    openGraph: { type: 'website', siteName: 'Necropolis', title: 'A séance for this token', description, images: [image] },
    twitter: { card: 'summary_large_image', title: 'A séance for this token', description, images: [image.url] },
  };
}

async function WithMint({ searchParams }: { searchParams: PageProps<'/seance'>['searchParams'] }) {
  const { mint } = await searchParams;
  return <SeanceClient initialMint={typeof mint === 'string' ? mint : ''} />;
}

// The empty form prerenders; the ?mint= value streams in.
export default function Seance({ searchParams }: PageProps<'/seance'>) {
  return (
    <Suspense fallback={<SeanceClient initialMint="" />}>
      <WithMint searchParams={searchParams} />
    </Suspense>
  );
}
