import type { ActionPostRequest, TransactionResponse } from '@solana/actions-spec';
import { address } from '@solana/kit';
import { actionError, actionJson, preflight } from '@/lib/actions';
import { MINT_RE } from '@/lib/seance';
import { buildRespectsTx } from '@/lib/solana';

export const OPTIONS = preflight;
export const GET = () => actionError('Use POST with your account to pay respects.', 405);

export async function POST(req: Request, ctx: RouteContext<'/api/actions/grave/[mint]/respects'>) {
  const { mint } = await ctx.params;
  if (!MINT_RE.test(mint)) return actionError('That is not a Solana mint address.');

  let body: ActionPostRequest;
  try { body = await req.json(); } catch { return actionError('Send a JSON body with your account.'); }
  try { address(body.account); } catch { return actionError('That account is not a valid Solana address.'); }

  const symbol = new URL(req.url).searchParams.get('symbol') ?? mint.slice(0, 6);
  try {
    const transaction = await buildRespectsTx(body.account, mint, symbol);
    const res: TransactionResponse = {
      type: 'transaction',
      transaction,
      message: 'F. Your respects will be written onchain.',
      links: { next: { type: 'post', href: `/api/actions/grave/${mint}/respected` } },
    };
    return actionJson(res);
  } catch (e) {
    return actionError(`Could not build the transaction: ${(e as Error).message}`, 500);
  }
}
