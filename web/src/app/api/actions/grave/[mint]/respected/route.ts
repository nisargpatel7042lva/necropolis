import type { CompletedAction, NextActionPostRequest } from '@solana/actions-spec';
import { actionJson, origin, preflight } from '@/lib/actions';
import { countRespects, explorerTx } from '@/lib/solana';

export const OPTIONS = preflight;

// Called by the blink client after the respects transaction confirms.
export async function POST(req: Request, ctx: RouteContext<'/api/actions/grave/[mint]/respected'>) {
  const { mint } = await ctx.params;
  let body: NextActionPostRequest | null = null;
  try { body = await req.json(); } catch { /* the signature is optional */ }
  const n = await countRespects(mint).catch(() => null);
  const done: CompletedAction = {
    type: 'completed',
    icon: `${origin(req)}/api/og/${mint}.png`,
    title: 'F. Respects paid.',
    label: 'Done',
    description: [
      n ? `${n} ${n === 1 ? 'person has' : 'people have'} now paid respects to this token onchain.` : 'Your respects are onchain.',
      body?.signature ? `Transaction: ${explorerTx(body.signature)}` : '',
    ].filter(Boolean).join('\n'),
  };
  return actionJson(done);
}
