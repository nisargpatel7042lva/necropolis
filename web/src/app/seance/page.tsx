import { Suspense } from 'react';
import type { Metadata } from 'next';
import { io } from 'next/cache';
import SeanceClient from '@/components/SeanceClient';
import { MINT_RE, runSeance } from '@/lib/seance';
import { CAUSE_LABEL } from '@/lib/types';
import { aPct } from '@/lib/epitaph';

// A shared séance link previews as that token's card: its symbol and ghost score in the
// title, and a 1200x630 image. If the séance is slow, fall back to a generic title rather
// than make the link preview wait.
export async function generateMetadata({ searchParams }: PageProps<'/seance'>): Promise<Metadata> {
  const { mint } = await searchParams;
  if (typeof mint !== 'string' || !MINT_RE.test(mint)) return { title: 'Séance · Necropolis' };
  // The séance reads the clock (token age): mark this as request-time work, not prerender.
  await io();
  const s = await Promise.race([
    runSeance(mint).catch(() => null),
    new Promise<null>((r) => setTimeout(() => r(null), 4000)),
  ]);
  const sym = s ? `$${s.subject.symbol.replace(/^\$+/, '')}` : null;
  const pct = s?.ghost_score == null ? null : Math.round(s.ghost_score * 100);
  const title = !s ? 'A séance for this token'
    : s.buried ? `${sym} is already buried: ${CAUSE_LABEL[s.buried.cause].toLowerCase()}`
    : pct == null ? `A séance for ${sym}` : `${sym} has ${aPct(pct)} ghost score`;
  const description = s && s.sample.k
    ? `${s.sample.dead} of the ${s.sample.k} Solana tokens that looked most like ${sym} died within 6 hours. See every one of them. Powered by Coingecko API.`
    : 'What happened to the 25 Solana tokens that looked most like this one. Powered by Coingecko API.';
  const image = { url: `/api/og/${mint}-wide.png`, width: 1200, height: 630, alt: `${title}. Necropolis séance card.` };
  return {
    title: `${title} · Necropolis`,
    description,
    openGraph: { type: 'website', siteName: 'Necropolis', title, description, images: [image] },
    twitter: { card: 'summary_large_image', title, description, images: [image.url] },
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
