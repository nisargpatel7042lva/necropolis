import 'server-only';
import { cacheLife } from 'next/cache';

// Uses the Pro/Analyst key when CG_API_KEY is set, otherwise the public onchain API.
const KEY = process.env.CG_API_KEY;
const BASE = KEY ? 'https://pro-api.coingecko.com/api/v3/onchain' : 'https://api.geckoterminal.com/api/v2';

// A 404 is a real answer (no pools yet) and is cached like one; it has to survive serialization.
const NOT_FOUND = { __notFound: true } as const;

async function fetchJson(path: string) {
  const res = await fetch(BASE + path, {
    headers: { accept: 'application/json', ...(KEY ? { 'x-cg-pro-api-key': KEY } : {}) },
  });
  if (res.status === 404) return NOT_FOUND;
  if (!res.ok) throw new Error(`Coingecko ${res.status}`);
  return res.json();
}

// One shared cache across every server instance: a séance, its Blink card and its
// share image for the same token all reuse one CoinGecko answer. Errors are not cached.
async function cachedMinute(path: string) {
  'use cache: remote';
  cacheLife({ stale: 60, revalidate: 60, expire: 600 });
  return fetchJson(path);
}

async function cachedFiveMinutes(path: string) {
  'use cache: remote';
  cacheLife({ stale: 300, revalidate: 300, expire: 1800 });
  return fetchJson(path);
}

export async function cg<T = unknown>(path: string, ttlSeconds: 60 | 300 = 60): Promise<T | null> {
  const data = await (ttlSeconds === 300 ? cachedFiveMinutes(path) : cachedMinute(path));
  return data && (data as { __notFound?: boolean }).__notFound ? null : (data as T);
}
