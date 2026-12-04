import type { NextRequest } from 'next/server';
import { MINT_RE } from '@/lib/seance';
import { CLUSTER, countRespects, graveAddress } from '@/lib/solana';

// How many people have paid respects to a token, read straight from the chain.
export async function GET(request: NextRequest) {
  const mint = request.nextUrl.searchParams.get('mint')?.trim() ?? '';
  if (!MINT_RE.test(mint)) return Response.json({ error: 'That is not a Solana mint address.' }, { status: 400 });
  try {
    const [count, grave] = await Promise.all([countRespects(mint), graveAddress(mint)]);
    return Response.json({ mint, grave, count, cluster: CLUSTER });
  } catch (e) {
    return Response.json({ error: `Could not read the chain: ${(e as Error).message}` }, { status: 502 });
  }
}
