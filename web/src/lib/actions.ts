import 'server-only';

// Headers every Solana Actions endpoint must return so blink clients can call it.
export const ACTIONS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Accept-Action-Version, X-Accept-Blockchain-Ids',
  'Access-Control-Expose-Headers': 'X-Action-Version, X-Blockchain-Ids, Content-Type',
  'Content-Type': 'application/json',
  'X-Action-Version': '2.4',
  // CAIP-2 ids: Solana devnet / mainnet.
  'X-Blockchain-Ids': process.env.SOLANA_CLUSTER === 'mainnet-beta'
    ? 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp'
    : 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1',
};

export const actionJson = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: ACTIONS_HEADERS });

export const actionError = (message: string, status = 400) => actionJson({ message }, status);

export const preflight = () => new Response(null, { headers: ACTIONS_HEADERS });

export const origin = (req: Request) => {
  const fwd = req.headers.get('x-forwarded-host');
  const proto = req.headers.get('x-forwarded-proto') ?? 'https';
  return fwd ? `${proto}://${fwd}` : new URL(req.url).origin;
};
