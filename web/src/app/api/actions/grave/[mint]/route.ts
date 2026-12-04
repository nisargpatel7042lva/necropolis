import type { ActionGetResponse } from '@solana/actions-spec';
import { actionJson, origin, preflight } from '@/lib/actions';
import { graveAction } from '@/lib/graveAction';

export const OPTIONS = preflight;

export async function GET(req: Request, ctx: RouteContext<'/api/actions/grave/[mint]'>) {
  const { mint } = await ctx.params;
  const action = await graveAction(origin(req), mint);
  const body: ActionGetResponse = { ...action, type: 'action' };
  return actionJson(body);
}
