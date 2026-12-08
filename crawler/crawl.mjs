// Necropolis crawler: records every new Solana pool at birth, then revisits it
// on a schedule so we can tell which tokens lived and which died.
// Zero dependencies. Node 18+. Writes NDJSON into ../data.
//
//   node crawler/crawl.mjs            (public API, ~25 calls/min)
//   CG_API_KEY=... node crawler/crawl.mjs   (Pro/Analyst key, faster)
//   node crawler/crawl.mjs --publish         (also republish the site's data every 2 hours)

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const DATA = path.resolve(here, '..', 'data');
fs.mkdirSync(DATA, { recursive: true });

const KEY = process.env.CG_API_KEY || '';
const BASE = KEY
  ? 'https://pro-api.coingecko.com/api/v3/onchain'
  : 'https://api.geckoterminal.com/api/v2';
const HEADERS = { accept: 'application/json', ...(KEY ? { 'x-cg-pro-api-key': KEY } : {}) };
// 30/min keeps a 500k-call monthly plan safe even if the crawler runs nonstop.
const CALLS_PER_MIN = KEY ? 30 : 6;
const NEW_POOL_PAGES = KEY ? 5 : 3;
const POLL_MS = 60_000;
// Revisit offsets after pool creation.
const LATE = new Set(['24h', '72h', '7d']);
const INFO_MAX_AGE = 2 * 3600e3;
const CHECKPOINTS = [
  ['1h', 3600e3], ['6h', 6 * 3600e3], ['24h', 24 * 3600e3], ['72h', 72 * 3600e3], ['7d', 7 * 24 * 3600e3],
];

const STATE_FILE = path.join(DATA, 'state.json');
const state = fs.existsSync(STATE_FILE)
  ? JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'))
  : { seen: {}, due: [], infoQueue: [] };
// seen: poolAddr -> createdAtMs ; due: [{pool, label, at}] ; infoQueue: [{token, at}]
const saveState = () => fs.writeFileSync(STATE_FILE, JSON.stringify(state));
const append = (file, obj) => fs.appendFileSync(path.join(DATA, file), JSON.stringify(obj) + '\n');
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

// ---- rate-limited fetch -------------------------------------------------
let stamps = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(p) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const now = Date.now();
    stamps = stamps.filter((t) => now - t < 60_000);
    if (stamps.length >= CALLS_PER_MIN) { await sleep(60_000 - (now - stamps[0]) + 50); continue; }
    stamps.push(Date.now());
    try {
      const res = await fetch(BASE + p, { headers: HEADERS });
      if (res.status === 429) { log('429, backing off'); await sleep(15_000 * (attempt + 1)); continue; }
      if (res.status === 404) return null;
      if (!res.ok) { log('HTTP', res.status, p); await sleep(5000); continue; }
      return await res.json();
    } catch (e) { log('fetch error', e.message); await sleep(5000); }
  }
  return null;
}

// ---- snapshot shape -----------------------------------------------------
const num = (v) => (v == null ? null : Number(v));
function snap(pool) {
  const a = pool.attributes;
  return {
    pool: a.address,
    price_usd: num(a.base_token_price_usd),
    fdv_usd: num(a.fdv_usd),
    reserve_usd: num(a.reserve_in_usd),
    vol_h24: num(a.volume_usd?.h24),
    vol_h1: num(a.volume_usd?.h1),
    tx_h24: (a.transactions?.h24?.buys ?? 0) + (a.transactions?.h24?.sells ?? 0),
    buys_h24: a.transactions?.h24?.buys ?? 0,
    sells_h24: a.transactions?.h24?.sells ?? 0,
    traders_h24: a.transactions?.h24?.unique_traders ?? null,
  };
}

// ---- jobs ---------------------------------------------------------------
async function pollBirths() {
  let fresh = 0;
  for (let page = 1; page <= NEW_POOL_PAGES; page++) {
    const d = await api(`/networks/solana/new_pools?page=${page}`);
    if (!d?.data?.length) break;
    let caughtUp = false;
    for (const p of d.data) {
      const a = p.attributes;
      if (state.seen[a.address]) { caughtUp = true; continue; }
      const created = Date.parse(a.pool_created_at);
      state.seen[a.address] = created;
      const token = p.relationships.base_token.data.id.replace(/^solana_/, '');
      append('births.ndjson', {
        t: Date.now(), created_at: a.pool_created_at, name: a.name, token,
        quote: p.relationships.quote_token.data.id.replace(/^solana_/, ''),
        dex: p.relationships.dex.data.id, ...snap(p),
      });
      for (const [label, off] of CHECKPOINTS) state.due.push({ pool: a.address, label, at: created + off });
      fresh++;
    }
    if (caughtUp) break; // this page reached pools we already have; deeper pages are all old
  }
  if (fresh) log(`+${fresh} births (total ${Object.keys(state.seen).length})`);
}

async function runChecks() {
  const now = Date.now();
  const ready = state.due.filter((j) => j.at <= now);
  if (!ready.length) return;
  state.due = state.due.filter((j) => j.at > now);
  for (let i = 0; i < ready.length; i += 30) {
    const batch = ready.slice(i, i + 30);
    const gone = new Set();
    const addrs = [...new Set(batch.map((j) => j.pool))];
    const d = await api(`/networks/solana/pools/multi/${addrs.join(',')}`);
    const got = new Map((d?.data ?? []).map((p) => [p.attributes.address, p]));
    for (const j of batch) {
      const p = got.get(j.pool);
      // A pool that has vanished stays vanished. Keep its checks up to 6h (the séance's
      // horizon needs them) and stop paying for the 24h, 72h and 7d ones.
      if (!p && (j.label === '1h' || j.label === '6h')) gone.add(j.pool);
      append('checks.ndjson', { t: now, label: j.label, ...(p ? snap(p) : { pool: j.pool, missing: true }) });
      // Token security/holder info is mostly empty at birth; fetch it once the token is an hour old.
      // Holder and dev data is only worth a call for tokens still trading at 1h; one already
      // below $1k of liquidity is dead (see isDead in build-data) and gets none.
      if (j.label === '1h' && p && (num(p.attributes.reserve_in_usd) ?? 0) >= 1000) {
        state.infoQueue.push({ token: p.relationships.base_token.data.id.replace(/^solana_/, ''), at: now });
      }
    }
    if (gone.size) state.due = state.due.filter((j) => !(gone.has(j.pool) && LATE.has(j.label)));
  }
  log(`checked ${ready.length} checkpoints`);
}

async function drainInfo(budget) {
  let n = 0;
  while (state.infoQueue.length && n < budget) {
    const item = state.infoQueue.shift();
    // Info taken hours after the 1h check would describe a different token (holders move on),
    // so stale entries are dropped rather than fetched. Bare strings are an old backlog.
    if (typeof item === 'string' || Date.now() - item.at > INFO_MAX_AGE) continue;
    const token = item.token;
    const d = await api(`/networks/solana/tokens/${token}/info`);
    const a = d?.data?.attributes;
    if (a) append('tokens.ndjson', {
      t: Date.now(), token, symbol: a.symbol, name: a.name, image: a.image_url,
      mint_authority: a.mint_authority, freeze_authority: a.freeze_authority,
      is_honeypot: a.is_honeypot, dev: a.developer_address, dev_pct: num(a.developer_holding_percentage),
      holders: a.holders?.count ?? null, top10_pct: a.holders?.distribution_percentage?.top_10 ?? null,
      socials: { x: a.twitter_handle || null, tg: a.telegram_handle || null, web: (a.websites || [])[0] || null },
      gt_score: a.gt_score, description: (a.description || '').slice(0, 280),
    });
    n++;
  }
  // Keep the queue bounded; newest tokens matter most.
  if (state.infoQueue.length > 2000) state.infoQueue = state.infoQueue.slice(-2000);
}

// ---- publishing ---------------------------------------------------------
// With --publish, rebuild the graveyard and push it to the repo's `data` branch every
// 2 hours (scripts/publish-data.mjs), so the live site shows new graves without a redeploy.
const PUBLISH = process.argv.includes('--publish');
const PUBLISH_MS = 2 * 3600e3;
let lastPublish = 0;
let publishing = false;
function maybePublish() {
  if (!PUBLISH || publishing || Date.now() - lastPublish < PUBLISH_MS) return;
  publishing = true;
  lastPublish = Date.now();
  const p = spawn(process.execPath, [path.resolve(here, '..', 'scripts', 'publish-data.mjs')], { stdio: 'inherit' });
  p.on('exit', (code) => { publishing = false; log(code === 0 ? 'published graveyard data' : `publish failed (exit ${code}); next try in 2h`); });
  p.on('error', (e) => { publishing = false; log('publish failed:', e.message); });
}

// ---- main loop ----------------------------------------------------------
log(`Necropolis crawler on ${KEY ? 'Pro API' : 'public API'}; data -> ${DATA}${PUBLISH ? '; publishing every 2h' : ''}`);
process.on('SIGINT', () => { saveState(); process.exit(0); });
for (;;) {
  const start = Date.now();
  await pollBirths();
  await runChecks();
  saveState();
  maybePublish();
  // Spend leftover call budget on token info until the next poll.
  await drainInfo(KEY ? 200 : 0); // public API is too tight for token info; backfill with key
  saveState();
  await sleep(Math.max(1000, POLL_MS - (Date.now() - start)));
}
