import { graveCard } from '@/lib/graveCard';
import { MINT_RE, runSeance } from '@/lib/seance';

// /api/og/<mint>.png : the blink image for one token's grave.
export async function GET(_req: Request, ctx: RouteContext<'/api/og/[file]'>) {
  const { file } = await ctx.params;
  const mint = file.replace(/\.png$/, '');
  if (!MINT_RE.test(mint)) return graveCard({ line: 'Paste a Solana token address' });
  try {
    const s = await runSeance(mint);
    const pct = s.ghost_score == null ? null : Math.round(s.ghost_score * 100);
    return graveCard({ symbol: s.subject.symbol, pct, dead: s.sample.dead, k: s.sample.k });
  } catch {
    return graveCard({ line: 'The spirits are quiet. Try again soon.' });
  }
}
