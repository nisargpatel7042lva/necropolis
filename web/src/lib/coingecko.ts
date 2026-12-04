import 'server-only';

// Uses the Pro/Analyst key when CG_API_KEY is set, otherwise the public onchain API.
const KEY = process.env.CG_API_KEY;
const BASE = KEY ? 'https://pro-api.coingecko.com/api/v3/onchain' : 'https://api.geckoterminal.com/api/v2';

export async function cg<T = unknown>(path: string, revalidate = 60): Promise<T | null> {
  const res = await fetch(BASE + path, {
    headers: { accept: 'application/json', ...(KEY ? { 'x-cg-pro-api-key': KEY } : {}) },
    next: { revalidate },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`CoinGecko ${res.status}`);
  return res.json() as Promise<T>;
}
