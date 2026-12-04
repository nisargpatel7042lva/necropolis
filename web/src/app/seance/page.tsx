import { Suspense } from 'react';
import SeanceClient from '@/components/SeanceClient';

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
