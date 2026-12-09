import type { Metadata } from 'next';
import NecropolisApp from '@/components/NecropolisApp';

export const metadata: Metadata = {
  title: 'The graveyard · Necropolis',
  description: 'Walk a 3D city of every Solana token we watched die. Powered by Coingecko API.',
};

export default function City() {
  return <NecropolisApp />;
}
