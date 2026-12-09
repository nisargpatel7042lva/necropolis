import 'server-only';
import fs from 'node:fs/promises';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { DATA_URL } from './dataUrl';
import { cg } from './coingecko';
import type { Cause, Corpse, Living, Necropolis } from './types';

// Ghost score (Séance+): k-nearest neighbours over tokens whose fate we have seen.
// Features: launchpad, value (log), first-hour volume (log), traders (log),
// share of trades that were sells, and creator holding % when both sides have it.
// Backtested walk-forward on our own crawl: AUC 0.77 at 6h, against 0.56 for
// value + launchpad alone (docs/backtest.md). The weights below are the ones
// that backtest used; change them only with a new backtest.

interface PoolAttr {
  address: string;
  name: string;
  pool_created_at: string;
  fdv_usd: string | null;
  reserve_in_usd: string | null;
  volume_usd: { h1: string; h24: string };
  transactions: {
    h1: { buys: number; sells: number };
    h24: { buys: number; sells: number; buyers?: number; sellers?: number; unique_traders?: number };
  };
}
interface PoolRes { data: { attributes: PoolAttr; relationships: { dex: { data: { id: string } } } }[] }
interface InfoRes {
  data: { attributes: {
    name: string; symbol: string; image_url: string | null;
    mint_authority: string | null; freeze_authority: string | null;
    developer_holding_percentage: string | number | null;
    holders: { count: number | null; distribution_percentage: { top_10?: string | number } | null };
    gt_score: number | null;
    coingecko_coin_id?: string | null;
  } };
}

export const MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const K = 25;

// The crawler republishes the corpus every 2 hours (scripts/publish-data.mjs). Read the
// newest copy, look for a newer one every 10 minutes (a 304 when nothing changed), and
// fall back to the copy bundled with this deploy, whichever is newer.
const REFRESH_MS = 10 * 60_000;
let corpus: { checked: number; etag: string | null; data: Necropolis } | null = null;
let loading: Promise<Necropolis> | null = null;

async function bundledCorpus(): Promise<Necropolis> {
  return JSON.parse(await fs.readFile(path.join(process.cwd(), 'corpus', 'corpus.json'), 'utf8'));
}

async function refreshCorpus(): Promise<Necropolis> {
  if (!corpus) corpus = { checked: 0, etag: null, data: await bundledCorpus() };
  const current = corpus;
  try {
    const res = await fetch(`${DATA_URL}/corpus.json.gz`, { headers: current.etag ? { 'if-none-match': current.etag } : {} });
    if (res.ok) {
      const fresh: Necropolis = JSON.parse(gunzipSync(Buffer.from(await res.arrayBuffer())).toString('utf8'));
      if (fresh.generated_at >= current.data.generated_at) current.data = fresh;
      current.etag = res.headers.get('etag');
    }
  } catch { /* GitHub unreachable: keep what we have and try again later */ }
  current.checked = Date.now();
  return current.data;
}

async function loadCorpus(): Promise<Necropolis> {
  if (corpus && Date.now() - corpus.checked < REFRESH_MS) return corpus.data;
  loading ??= refreshCorpus().finally(() => { loading = null; });
  return loading;
}

const lg = (n: number | null | undefined) => Math.log10(Math.max(1000, n ?? 1000));
const num = (v: unknown) => (v == null || v === '' ? null : Number(v));

export interface SeanceResult {
  subject: {
    mint: string; name: string; symbol: string; image: string | null; dex: string; pool: string;
    created_at: string; age_hours: number; fdv_usd: number | null; reserve_usd: number | null;
    vol_h1: number | null; vol_h24: number | null; buys_h24: number; sells_h24: number; traders_h24: number | null;
    mint_authority: string | null; freeze_authority: string | null; dev_pct: number | null;
    holders: number | null; top10_pct: number | null; gt_score: number | null;
    // Set only for tokens listed on coingecko.com; most new launches are not.
    coingecko_id: string | null;
  };
  ghost_score: number | null;
  // Neighbours are matched on how they looked at launch, so the score is sharpest for new tokens.
  basis: 'launch' | 'now_vs_launch';
  sample: { k: number; dead: number; corpus: number };
  neighbours: {
    symbol: string; name: string; dex: string; pool: string; born: string;
    birth_fdv: number | null; peak_fdv: number; dead: boolean; cause: Cause | null; died_by: string | null; distance: number;
  }[];
  flags: string[];
  corpus_updated: string;
  attribution: string;
}

export class SeanceError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export async function runSeance(mint: string): Promise<SeanceResult> {
  if (!MINT_RE.test(mint)) throw new SeanceError('That is not a Solana mint address.', 400);

  let pools: PoolRes | null, info: InfoRes | null;
  try {
    [pools, info] = await Promise.all([
      cg<PoolRes>(`/networks/solana/tokens/${mint}/pools?page=1`),
      cg<InfoRes>(`/networks/solana/tokens/${mint}/info`, 300),
    ]);
  } catch (e) {
    throw new SeanceError(`Coingecko is not answering right now (${(e as Error).message}). Try again in a minute.`, 502);
  }
  const top = pools?.data?.[0];
  if (!top) throw new SeanceError('No pools found for this token on Solana.', 404);

  const a = top.attributes;
  const ia = info?.data?.attributes;
  const subject: SeanceResult['subject'] = {
    mint,
    name: ia?.name ?? a.name,
    symbol: ia?.symbol ?? a.name.split(' / ')[0],
    image: ia?.image_url ?? null,
    dex: top.relationships.dex.data.id,
    pool: a.address,
    created_at: a.pool_created_at,
    age_hours: (Date.now() - Date.parse(a.pool_created_at)) / 3600e3,
    fdv_usd: num(a.fdv_usd),
    reserve_usd: num(a.reserve_in_usd),
    vol_h1: num(a.volume_usd?.h1),
    vol_h24: num(a.volume_usd?.h24),
    buys_h24: a.transactions?.h24?.buys ?? 0,
    sells_h24: a.transactions?.h24?.sells ?? 0,
    traders_h24: a.transactions?.h24?.unique_traders
      ?? (a.transactions?.h24?.buyers != null ? a.transactions.h24.buyers + (a.transactions.h24.sellers ?? 0) : null),
    mint_authority: ia?.mint_authority ?? null,
    freeze_authority: ia?.freeze_authority ?? null,
    dev_pct: num(ia?.developer_holding_percentage),
    holders: ia?.holders?.count ?? null,
    top10_pct: num(ia?.holders?.distribution_percentage?.top_10),
    gt_score: ia?.gt_score ?? null,
    coingecko_id: ia?.coingecko_coin_id ?? null,
  };

  const data = await loadCorpus();
  // The question is "dead within 6 hours?", the horizon the backtest validated.
  // Only tokens that reached their 6h check count, dead or alive: letting in
  // early deaths before their survivors are known would tilt every score up.
  type Known = (Corpse | Living) & { dead: boolean };
  const LATE = new Set(['6h', '24h', '72h', '7d']);
  const known: Known[] = [
    ...data.corpses.filter((c) => LATE.has(c.last_check ?? '')).map((c) => ({ ...c, dead: c.died_by === '1h' || c.died_by === '6h' })),
    ...data.living.filter((l) => LATE.has(l.last_check)).map((l) => ({ ...l, dead: false })),
  ].filter((t) => t.token !== mint);

  const vol = (v: number | null | undefined) => Math.log10(1 + (v ?? 0));
  const share = (buys: number | null | undefined, sells: number | null | undefined) =>
    (buys ?? 0) + (sells ?? 0) > 0 ? (sells ?? 0) / ((buys ?? 0) + (sells ?? 0)) : 0.5;
  const me = { vol: vol(subject.vol_h1), traders: vol(subject.traders_h24), sells: share(subject.buys_h24, subject.sells_h24) };
  const dist = (t: Known) => {
    let d = Math.abs(lg(t.birth_fdv) - lg(subject.fdv_usd));
    if (t.dex !== subject.dex) d += 0.8;
    d += Math.abs(vol(t.birth_vol_h1) - me.vol) * 0.5;
    d += Math.abs(vol(t.birth_traders) - me.traders) * 0.8;
    d += Math.abs(share(t.birth_buys, t.birth_sells) - me.sells);
    if (t.dev_pct != null && subject.dev_pct != null) d += Math.abs(t.dev_pct - subject.dev_pct) / 25;
    return d;
  };
  const nearest = known.map((t) => ({ t, d: dist(t) })).sort((x, y) => x.d - y.d).slice(0, K);
  const dead = nearest.filter((x) => x.t.dead).length;

  const flags: string[] = [];
  if (subject.mint_authority === 'yes') flags.push('The creator can still mint more of this token.');
  if (subject.freeze_authority === 'yes') flags.push('The creator can freeze your tokens.');
  if (subject.dev_pct != null && subject.dev_pct > 10) flags.push(`The creator holds ${subject.dev_pct.toFixed(0)}% of the supply.`);
  if (subject.top10_pct != null && subject.top10_pct > 50) flags.push(`Ten wallets hold ${subject.top10_pct.toFixed(0)}% of the supply.`);
  if ((subject.reserve_usd ?? 0) < 5000) flags.push(`Only ${Math.round(subject.reserve_usd ?? 0).toLocaleString()} USD of liquidity: selling may move the price a lot.`);
  if (subject.sells_h24 > subject.buys_h24 * 1.5 && subject.sells_h24 > 20) flags.push('Sellers outnumber buyers today.');

  return {
    subject,
    ghost_score: nearest.length ? dead / nearest.length : null,
    basis: subject.age_hours <= 1 ? 'launch' : 'now_vs_launch',
    sample: { k: nearest.length, dead, corpus: known.length },
    neighbours: nearest.map(({ t, d }) => ({
      symbol: t.symbol, name: t.name, dex: t.dex, pool: t.pool, born: t.born,
      birth_fdv: t.birth_fdv, peak_fdv: t.peak_fdv, dead: t.dead,
      cause: t.dead && 'cause' in t ? t.cause : null, died_by: 'died_by' in t ? t.died_by : null,
      distance: Number(d.toFixed(3)),
    })),
    flags,
    corpus_updated: data.generated_at,
    attribution: 'Powered by Coingecko API',
  };
}
