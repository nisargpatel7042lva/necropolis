import 'server-only';
import fs from 'node:fs/promises';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { DATA_URL } from './dataUrl';
import { cg } from './coingecko';
import backtest from '../../public/backtest.json';
import type { Cause, Corpse, Living, Necropolis, Survival } from './types';

// Ghost score (Séance+): k-nearest neighbours over tokens whose fate we have seen.
// Features: launchpad, value (log), first-hour volume (log), traders (log),
// share of trades that were sells, and creator holding % when both sides have it.
// Backtested walk-forward on our own crawl: AUC 0.77 at 6h, against 0.53 for
// value + launchpad alone (docs/backtest.md). The weights below are the ones
// that backtest used; change them only with a new backtest.

interface PoolAttr {
  address: string;
  name: string;
  pool_created_at: string;
  fdv_usd: string | null;
  reserve_in_usd: string | null;
  volume_usd: { h1: string; h24: string };
  price_change_percentage?: { h24?: string | number | null };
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
  const etag = corpus?.etag;
  // On a cold start, read the bundled copy and fetch the published one at the same time.
  const [bundled, res] = await Promise.all([
    corpus ? null : bundledCorpus(),
    fetch(`${DATA_URL}/corpus.json.gz`, { headers: etag ? { 'if-none-match': etag } : {}, signal: AbortSignal.timeout(8000) })
      .catch(() => null), // GitHub unreachable: keep what we have and try again later
  ]);
  corpus ??= { checked: 0, etag: null, data: bundled! };
  const current = corpus;
  try {
    if (res?.ok) {
      const fresh: Necropolis = JSON.parse(gunzipSync(Buffer.from(await res.arrayBuffer())).toString('utf8'));
      if (fresh.generated_at >= current.data.generated_at) current.data = fresh;
      current.etag = res.headers.get('etag');
    }
  } catch { /* a broken download: keep what we have */ }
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
    vol_h1: number | null; vol_h24: number | null; price_change_h24: number | null; buys_h24: number; sells_h24: number; traders_h24: number | null;
    mint_authority: string | null; freeze_authority: string | null; dev_pct: number | null;
    holders: number | null; top10_pct: number | null; gt_score: number | null;
    // Set only for tokens listed on coingecko.com; most new launches are not.
    coingecko_id: string | null;
  };
  ghost_score: number | null;
  // How the token was read, which decides how far to trust the score:
  // recorded  we saw it born, so it is compared on its own launch numbers (exact at any age);
  // fresh     under 15 minutes old: its live numbers are close to how lookalikes were measured;
  // too_new   fewer than 5 trades: matched on launch value and launchpad only;
  // older     live numbers against lookalikes' first minutes: a rough guide;
  // outlived  over 6 hours old and still trading: it has already outlived the window the score is about;
  // dead      over 6 hours old and already dead by the backtest's own rule: no volume in the last hour
  //           and its value sunk (under $1k of liquidity, or back at its launch value).
  reading: 'recorded' | 'fresh' | 'too_new' | 'older' | 'outlived' | 'dead';
  // What the token was compared on.
  matched_on: { fdv: number | null; dex: string; vol_h1: number | null; traders: number | null; sell_share: number | null; dev_pct: number | null };
  // Set when the token is already in our graveyard.
  buried: { cause: Cause; died_by: string } | null;
  sample: { k: number; dead: number; corpus: number };
  // The score with 15 and 50 lookalikes instead of 25: a narrow range means a stable answer.
  range: { low: number; high: number } | null;
  // How alike the 25 really are: the distance to the 25th, against the usual spread.
  closeness: 'close' | 'fair' | 'loose' | null;
  // What happened, in the backtest, to past launches that got a score in the same band.
  track_record: { band: string; tokens: number; died: number } | null;
  // Share of all launches that die within 6 hours: what a score is measured against.
  typical: number;
  neighbours: {
    symbol: string; name: string; dex: string; pool: string; born: string;
    birth_fdv: number | null; peak_fdv: number; dead: boolean; cause: Cause | null; died_by: string | null; distance: number;
    birth_vol_h1: number | null; birth_traders: number | null; sell_share: number | null;
  }[];
  flags: string[];
  // How long launches last: its launchpad's and all launches', from the whole crawl.
  survival: { dex: Survival | null; all: Survival | null };
  corpus_updated: string;
  attribution: string;
}

export class SeanceError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export async function runSeance(mint: string): Promise<SeanceResult> {
  if (!MINT_RE.test(mint)) throw new SeanceError('That does not look like a Solana token address. Token addresses are 32 to 44 letters and numbers, with no 0, O, I or l.', 400);

  let pools: PoolRes | null, info: InfoRes | null, data: Necropolis;
  try {
    [pools, info, data] = await Promise.all([
      cg<PoolRes>(`/networks/solana/tokens/${mint}/pools?page=1`),
      cg<InfoRes>(`/networks/solana/tokens/${mint}/info`, 300),
      loadCorpus(),
    ]);
  } catch (e) {
    throw new SeanceError(`The market data did not come through (Coingecko: ${(e as Error).message}). This is usually brief: try again in a moment.`, 502);
  }
  // Tokens we watched being born carry their own launch numbers: compare on those.
  const record = data.corpses.find((c) => c.token === mint) ?? data.living.find((l) => l.token === mint) ?? null;
  const buried = record && 'cause' in record ? { cause: record.cause, died_by: record.died_by } : null;

  const top = pools?.data?.[0];
  const ia = info?.data?.attributes;
  // A pool can vanish after its token died. If we watched it, our own record still answers.
  if (!top && !record) throw new SeanceError('Coingecko has no trading pool for this address. Check that it is a token address, not a wallet or pool address. If the token launched seconds ago, give it a minute and try again.', 404);
  const subject: SeanceResult['subject'] = !top ? {
    mint, name: record!.name, symbol: record!.symbol, image: record!.image, dex: record!.dex, pool: record!.pool,
    created_at: record!.born, age_hours: (Date.now() - Date.parse(record!.born)) / 3600e3,
    fdv_usd: null, reserve_usd: null, vol_h1: null, vol_h24: null, price_change_h24: null, buys_h24: 0, sells_h24: 0, traders_h24: null,
    mint_authority: ia?.mint_authority ?? null, freeze_authority: ia?.freeze_authority ?? null,
    dev_pct: num(ia?.developer_holding_percentage) ?? record!.dev_pct, holders: ia?.holders?.count ?? record!.holders,
    top10_pct: num(ia?.holders?.distribution_percentage?.top_10) ?? record!.top10_pct, gt_score: ia?.gt_score ?? null,
    coingecko_id: ia?.coingecko_coin_id ?? null,
  } : subjectFrom(mint, top, ia);

  return seance(subject, data, record, buried, !top);
}

function subjectFrom(mint: string, top: PoolRes['data'][number], ia: InfoRes['data']['attributes'] | undefined): SeanceResult['subject'] {
  const a = top.attributes;
  return {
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
    price_change_h24: num(a.price_change_percentage?.h24),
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
}

// The backtest's death rule (scripts/build-data.mjs isDead) applied to a token we did not record
// at birth: nobody traded it in the last hour, and it is sunk. Without launch numbers, "back at
// its launch value" is read from the 24h price change, which for a token under a day old is
// measured from launch.
function isDeadNow(s: SeanceResult['subject']): boolean {
  const quiet = (s.vol_h1 ?? 0) < 10;
  const sunk = (s.reserve_usd ?? 0) < 1000 || (s.age_hours < 24 && s.price_change_h24 != null && s.price_change_h24 <= 10);
  return quiet && sunk;
}

function seance(
  subject: SeanceResult['subject'], data: Necropolis, record: Corpse | Living | null,
  buried: SeanceResult['buried'], poolGone: boolean,
): SeanceResult {
  const mint = subject.mint;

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
    (buys ?? 0) + (sells ?? 0) > 0 ? (sells ?? 0) / ((buys ?? 0) + (sells ?? 0)) : null;
  const trades = subject.buys_h24 + subject.sells_h24;
  const reading: SeanceResult['reading'] = record ? 'recorded'
    : trades < 5 ? 'too_new'
    : subject.age_hours <= 0.25 ? 'fresh'
    : subject.age_hours <= 6 ? 'older'
    : isDeadNow(subject) ? 'dead' : 'outlived';
  const matched_on: SeanceResult['matched_on'] = record
    ? { fdv: record.birth_fdv, dex: record.dex, vol_h1: record.birth_vol_h1 ?? null, traders: record.birth_traders ?? null, sell_share: share(record.birth_buys, record.birth_sells), dev_pct: record.dev_pct ?? subject.dev_pct }
    : { fdv: subject.fdv_usd, dex: subject.dex, vol_h1: subject.vol_h1, traders: subject.traders_h24, sell_share: share(subject.buys_h24, subject.sells_h24), dev_pct: subject.dev_pct };
  // With almost no trades yet, its trading says nothing: fall back to value and launchpad,
  // the simpler model the backtest also scored.
  const useTrading = reading !== 'too_new';
  const me = { fdv: lg(matched_on.fdv), vol: vol(matched_on.vol_h1), traders: vol(matched_on.traders), sells: matched_on.sell_share ?? 0.5 };
  const dist = (t: Known) => {
    let d = Math.abs(lg(t.birth_fdv) - me.fdv);
    if (t.dex !== matched_on.dex) d += 0.8;
    if (!useTrading) return d;
    d += Math.abs(vol(t.birth_vol_h1) - me.vol) * 0.5;
    d += Math.abs(vol(t.birth_traders) - me.traders) * 0.8;
    d += Math.abs((share(t.birth_buys, t.birth_sells) ?? 0.5) - me.sells);
    if (t.dev_pct != null && matched_on.dev_pct != null) d += Math.abs(t.dev_pct - matched_on.dev_pct) / 25;
    return d;
  };
  const ranked = known.map((t) => ({ t, d: dist(t) })).sort((x, y) => x.d - y.d);
  const nearest = ranked.slice(0, K);
  const dead = nearest.filter((x) => x.t.dead).length;
  const scoreAt = (k: number) => ranked.slice(0, k).filter((x) => x.t.dead).length / Math.min(k, ranked.length);
  const ghost = nearest.length ? dead / nearest.length : null;
  const range = ghost == null ? null : {
    low: Math.min(ghost, scoreAt(15), scoreAt(50)),
    high: Math.max(ghost, scoreAt(15), scoreAt(50)),
  };
  // Across the corpus the 25th lookalike sits at about 0.05 (p10), 0.14 (median), 0.37 (p90).
  const d25 = nearest.at(-1)?.d ?? null;
  const closeness = d25 == null ? null : d25 <= 0.15 ? 'close' : d25 <= 0.37 ? 'fair' : 'loose';
  const track_record = ghost == null ? null : trackRecord(ghost, useTrading);

  const flags: string[] = [];
  if (poolGone) flags.push('Its pool no longer exists: there is nothing left to trade.');
  if (subject.mint_authority === 'yes') flags.push('The creator can still mint more of this token.');
  if (subject.freeze_authority === 'yes') flags.push('The creator can freeze your tokens.');
  if (subject.dev_pct != null && subject.dev_pct > 10) flags.push(`The creator holds ${subject.dev_pct.toFixed(0)}% of the supply.`);
  if (subject.top10_pct != null && subject.top10_pct > 50) flags.push(`Ten wallets hold ${subject.top10_pct.toFixed(0)}% of the supply.`);
  if (!poolGone && (subject.reserve_usd ?? 0) < 5000) flags.push(`Only ${Math.round(subject.reserve_usd ?? 0).toLocaleString()} USD of liquidity: selling may move the price a lot.`);
  if (subject.sells_h24 > subject.buys_h24 * 1.5 && subject.sells_h24 > 20) flags.push('Sellers outnumber buyers today.');

  return {
    subject,
    ghost_score: ghost,
    reading,
    matched_on,
    buried,
    sample: { k: nearest.length, dead, corpus: known.length },
    range,
    closeness,
    track_record,
    typical: backtest.base_rate,
    neighbours: nearest.map(({ t, d }) => ({
      symbol: t.symbol, name: t.name, dex: t.dex, pool: t.pool, born: t.born,
      birth_fdv: t.birth_fdv, peak_fdv: t.peak_fdv, dead: t.dead,
      cause: t.dead && 'cause' in t ? t.cause : null, died_by: 'died_by' in t ? t.died_by : null,
      distance: Number(d.toFixed(3)),
      birth_vol_h1: t.birth_vol_h1 ?? null, birth_traders: t.birth_traders ?? null, sell_share: share(t.birth_buys, t.birth_sells),
    })),
    flags,
    survival: { dex: data.survival?.[subject.dex] ?? null, all: data.survival?.all ?? null },
    corpus_updated: data.generated_at,
    attribution: 'Powered by Coingecko API',
  };
}

// The backtest's calibration band for a score: how many past launches scored like this
// and how many of them really died within 6 hours. Too-new tokens use the value-and-launchpad
// model's bands, since that is the model they were scored with.
function trackRecord(score: number, full: boolean) {
  const bands = (full ? backtest.seance_plus : backtest.seance).calibration;
  for (const b of bands) {
    const [lo, hi] = b.range.replace('%', '').split('–').map((x) => Number(x) / 100);
    if (score >= lo && (score < hi || hi === 1)) return { band: b.range, tokens: b.tokens, died: b.died };
  }
  return null;
}
