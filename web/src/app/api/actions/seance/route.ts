import type { ActionGetResponse, ActionPostRequest, PostResponse } from '@solana/actions-spec';
import { actionError, actionJson, origin, preflight } from '@/lib/actions';
import { graveAction } from '@/lib/graveAction';
import { MINT_RE } from '@/lib/seance';

export const OPTIONS = preflight;

// Entry blink: an input box for any token.
export function GET(req: Request) {
  const body: ActionGetResponse = {
    type: 'action',
    icon: `${origin(req)}/necropolis-icon.png`,
    title: 'Necropolis séance',
    description: 'Paste a Solana token address. We find the tokens in our graveyard that looked most like it, and show you what happened to them. Powered by Coingecko API.',
    label: 'Summon',
    links: {
      actions: [{
        type: 'post', label: 'Summon', href: '/api/actions/seance?mint={mint}',
        parameters: [{ name: 'mint', label: 'Token mint address', required: true, pattern: '^[1-9A-HJ-NP-Za-km-z]{32,44}$', patternDescription: 'A Solana token mint address' }],
      }],
    },
  };
  return actionJson(body);
}

// "Summon" posts here; we answer with that token's grave card as the next action.
export async function POST(req: Request) {
  const url = new URL(req.url);
  let body: ActionPostRequest<{ mint: string }> | null = null;
  try { body = await req.json(); } catch { /* the mint can come from the query */ }
  const raw = url.searchParams.get('mint') ?? body?.data?.mint;
  const mint = (Array.isArray(raw) ? raw[0] : raw)?.trim() ?? '';
  if (!MINT_RE.test(mint)) return actionError('That is not a Solana mint address.');
  const res: PostResponse = {
    type: 'post',
    message: 'Summoning…',
    links: { next: { type: 'inline', action: await graveAction(origin(req), mint) } },
  };
  return actionJson(res);
}
