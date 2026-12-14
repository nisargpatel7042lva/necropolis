import { graveCard, graveCardWide, type CardOpts } from '@/lib/graveCard';
import { MINT_RE, runSeance } from '@/lib/seance';
import { CAUSE_LABEL } from '@/lib/types';

// /api/og/<mint>.png       the square Blink image for one token's grave;
// /api/og/<mint>-wide.png  the 1200x630 link preview for X, Telegram and the rest.
export async function GET(_req: Request, ctx: RouteContext<'/api/og/[file]'>) {
  const { file } = await ctx.params;
  const wide = file.endsWith('-wide.png');
  const mint = file.replace(/(-wide)?\.png$/, '');
  const card = wide ? graveCardWide : graveCard;
  if (!MINT_RE.test(mint)) return card({ line: 'Paste a Solana token address' });
  try {
    const s = await runSeance(mint);
    const opts: CardOpts = {
      symbol: s.subject.symbol,
      pct: s.ghost_score == null ? null : Math.round(s.ghost_score * 100),
      dead: s.sample.dead,
      k: s.sample.k,
      buried: s.buried ? `${CAUSE_LABEL[s.buried.cause]} within ${s.buried.died_by}` : s.reading === 'dead' ? 'No trades, value sunk' : null,
      outlived: !s.buried && s.reading === 'outlived',
    };
    return card(opts);
  } catch {
    return card({ line: 'The spirits are quiet. Try again soon.' });
  }
}
