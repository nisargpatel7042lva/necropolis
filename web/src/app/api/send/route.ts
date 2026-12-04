import { isRespectsTx, sendAndConfirm, explorerTx, CLUSTER } from '@/lib/solana';

// Relays a wallet-signed respects transaction to our cluster and waits for it to confirm.
// Sending it ourselves means the wallet's own network setting can't send it to the wrong chain.
export async function POST(req: Request) {
  let body: { transaction?: string };
  try { body = await req.json(); } catch { return Response.json({ error: 'Send JSON with a signed transaction.' }, { status: 400 }); }
  const wire = body.transaction ?? '';
  if (!wire || wire.length > 2000) return Response.json({ error: 'Missing or oversized transaction.' }, { status: 400 });
  if (!(await isRespectsTx(wire))) return Response.json({ error: 'This endpoint only sends Necropolis respects transactions.' }, { status: 400 });
  try {
    const signature = await sendAndConfirm(wire);
    return Response.json({ signature, cluster: CLUSTER, explorer: explorerTx(signature) });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 422 });
  }
}
