import 'server-only';
import type { Action } from '@solana/actions-spec';
import { runSeance, SeanceError } from './seance';
import { countRespects } from './solana';
import { usd } from './epitaph';

const CHECK_ANOTHER = {
  type: 'post' as const,
  label: 'Summon',
  href: '/api/actions/seance?mint={mint}',
  parameters: [{ name: 'mint', label: 'Check another token: paste its mint address', required: true, pattern: '^[1-9A-HJ-NP-Za-km-z]{32,44}$', patternDescription: 'A Solana token mint address' }],
};

// The blink card for one token: its ghost score, the evidence, and two buttons.
export async function graveAction(base: string, mint: string): Promise<Action> {
  const icon = `${base}/api/og/${mint}.png`;
  try {
    const [s, respects] = await Promise.all([runSeance(mint), countRespects(mint).catch(() => null)]);
    const pct = s.ghost_score == null ? null : Math.round(s.ghost_score * 100);
    const lines = [
      pct == null
        ? 'Not enough ghosts yet to judge this one.'
        : `Of the ${s.sample.k} tokens in our graveyard most like ${s.subject.symbol}, ${s.sample.dead} are dead.`,
      `Value ${usd(s.subject.fdv_usd)} · liquidity ${usd(s.subject.reserve_usd)} · on ${s.subject.dex}.`,
      ...s.flags.slice(0, 3).map((f) => `⚠ ${f}`),
      respects ? `${respects} ${respects === 1 ? 'person has' : 'people have'} paid respects onchain.` : '',
      'What happened to similar tokens, not financial advice. Powered by Coingecko API.',
    ].filter(Boolean);
    return {
      type: 'action',
      icon,
      title: pct == null ? `Séance: ${s.subject.symbol}` : `Séance: ${s.subject.symbol} has a ${pct}% ghost score`,
      description: lines.join('\n'),
      label: 'Pay respects',
      links: {
        actions: [
          { type: 'transaction', label: 'Pay respects (F)', href: `/api/actions/grave/${mint}/respects?symbol=${encodeURIComponent(s.subject.symbol)}` },
          CHECK_ANOTHER,
        ],
      },
    };
  } catch (e) {
    const msg = e instanceof SeanceError ? e.message : 'The spirits are not answering. Try again in a minute.';
    return {
      type: 'action',
      icon: `${base}/necropolis-icon.png`,
      title: 'Necropolis séance',
      description: 'Paste a Solana token address to see what happened to the tokens that looked most like it.',
      label: 'Summon',
      error: { message: msg },
      links: { actions: [CHECK_ANOTHER] },
    };
  }
}
