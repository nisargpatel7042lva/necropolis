import type { Necropolis } from './types';

// Where the newest graveyard lives: the repo's `data` branch, republished by the crawler
// every 2 hours (scripts/publish-data.mjs), so new graves appear without a redeploy.
export const DATA_URL =
  process.env.NEXT_PUBLIC_DATA_URL ?? 'https://raw.githubusercontent.com/nisargpatel7042lva/necropolis/data';

// The graveyard sample for the browser: the newest published copy, or the one bundled
// with this deploy if that is newer or the published one can't be reached.
export async function fetchGraveyard(): Promise<Necropolis> {
  const get = (url: string) => fetch(url).then((r) => (r.ok ? (r.json() as Promise<Necropolis>) : Promise.reject(new Error(String(r.status)))));
  const [fresh, bundled] = await Promise.allSettled([get(`${DATA_URL}/necropolis.json`), get('/necropolis.json')]);
  if (fresh.status === 'fulfilled' && (bundled.status === 'rejected' || fresh.value.generated_at >= bundled.value.generated_at)) return fresh.value;
  if (bundled.status === 'fulfilled') return bundled.value;
  throw new Error('The graveyard data could not be loaded.');
}

export interface Recent { generated_at: string; living: { token: string; symbol: string; name: string; dex: string; born: string }[] }

// The newest tokens, for the séance start page: published copy or bundled, whichever is newer.
export async function fetchRecent(): Promise<Recent> {
  const get = (url: string) => fetch(url).then((r) => (r.ok ? (r.json() as Promise<Recent>) : Promise.reject(new Error(String(r.status)))));
  const [fresh, bundled] = await Promise.allSettled([get(`${DATA_URL}/recent.json`), get('/recent.json')]);
  if (fresh.status === 'fulfilled' && (bundled.status === 'rejected' || fresh.value.generated_at >= bundled.value.generated_at)) return fresh.value;
  if (bundled.status === 'fulfilled') return bundled.value;
  throw new Error('The newest tokens could not be loaded.');
}
