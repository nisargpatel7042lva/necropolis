// Turns the crawler's NDJSON logs into web/public/necropolis.json,
// the one file the frontend reads. Run: node scripts/build-data.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(root, 'data');
// BUILD_OUT sends both files to one folder instead (scripts/publish-data.mjs uses it).
const OUT_DIR = process.env.BUILD_OUT;
const OUT = OUT_DIR ? path.join(OUT_DIR, 'corpus.json') : path.join(root, 'web', 'corpus', 'corpus.json'); // full corpus, server-only (séance)
const LIGHT = OUT_DIR ? path.join(OUT_DIR, 'necropolis.json') : path.join(root, 'web', 'public', 'necropolis.json'); // sample for the browser
const SHOWN = 2500;
const LABELS = ['1h', '6h', '24h', '72h', '7d'];

const read = (f) => {
  const p = path.join(DATA, f);
  if (!fs.existsSync(p)) return [];
  // The crawler may be mid-write on the last line; skip any line that isn't whole.
  return fs.readFileSync(p, 'utf8').split('\n').filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
};

const births = read('births.ndjson');
const checks = read('checks.ndjson');
const tokens = new Map(read('tokens.ndjson').map((t) => [t.token, t]));

const byPool = new Map(births.map((b) => [b.pool, { birth: b, checks: {} }]));
for (const c of checks) {
  const e = byPool.get(c.pool);
  if (e) e.checks[c.label] = c;
}

// Dead at a checkpoint: the pool vanished, or nobody traded it in the last hour
// and its value is back at or below where it started (or 80% off its peak).
function isDead(c, birth, peakFdv) {
  if (!c || c.missing) return !!c?.missing;
  const quiet = (c.vol_h1 ?? 0) < 10;
  const sunk = (c.reserve_usd ?? 0) < 1000
    || (c.fdv_usd ?? 0) <= (birth.fdv_usd ?? 0) * 1.1
    || (peakFdv > 0 && (c.fdv_usd ?? 0) < peakFdv * 0.2);
  return quiet && sunk;
}

function causeOfDeath(e, peakFdv, peakReserve, lastCheck) {
  const b = e.birth;
  if (lastCheck?.missing) return 'vanished';
  if (peakReserve > 0 && (lastCheck?.reserve_usd ?? 0) < peakReserve * 0.1) return 'rug';
  if (peakFdv > (b.fdv_usd ?? 0) * 3) return 'pump_and_dump';
  if (peakFdv <= (b.fdv_usd ?? 0) * 1.5) return 'stillborn';
  return 'slow_bleed';
}

const corpses = [];
const living = [];
const pads = {};
for (const e of byPool.values()) {
  const b = e.birth;
  const pad = (pads[b.dex] ??= { births: 0, at: Object.fromEntries(LABELS.map((l) => [l, { checked: 0, dead: 0 }])) });
  pad.births++;
  const snaps = [b, ...LABELS.map((l) => e.checks[l]).filter((c) => c && !c.missing)];
  const peakFdv = Math.max(0, ...snaps.map((s) => s.fdv_usd ?? 0));
  const peakReserve = Math.max(0, ...snaps.map((s) => s.reserve_usd ?? 0));
  let diedAt = null;
  for (const l of LABELS) {
    const c = e.checks[l];
    if (!c) continue;
    pad.at[l].checked++;
    const dead = diedAt !== null || isDead(c, b, peakFdv);
    if (dead) { pad.at[l].dead++; diedAt ??= l; }
  }
  const t = tokens.get(b.token);
  const base = {
    pool: b.pool, token: b.token, name: b.name, symbol: t?.symbol ?? b.name.split(' / ')[0],
    dex: b.dex, born: b.created_at, birth_fdv: b.fdv_usd, peak_fdv: peakFdv, image: t?.image ?? null,
    dev_pct: t?.dev_pct ?? null, top10_pct: t?.top10_pct ?? null, holders: t?.holders ?? null,
    mint_authority: t?.mint_authority ?? null, socials: t?.socials ?? null,
    birth_vol_h1: b.vol_h1 ?? null, birth_traders: b.traders_h24 ?? null,
    birth_buys: b.buys_h24 ?? 0, birth_sells: b.sells_h24 ?? 0,
  };
  if (diedAt) {
    const lastLabel = [...LABELS].reverse().find((l) => e.checks[l]);
    corpses.push({ ...base, died_by: diedAt, last_check: lastLabel, cause: causeOfDeath(e, peakFdv, peakReserve, e.checks[lastLabel]) });
  } else {
    const lastLabel = [...LABELS].reverse().find((l) => e.checks[l]) ?? 'birth';
    living.push({ ...base, last_check: lastLabel });
  }
}

const out = {
  generated_at: new Date().toISOString(),
  source: 'CoinGecko API (onchain / GeckoTerminal), Solana network',
  totals: { births: births.length, corpses: corpses.length, living: living.length, checks: checks.length },
  launchpads: pads,
  corpses: corpses.sort((a, z) => (z.peak_fdv ?? 0) - (a.peak_fdv ?? 0)),
  // Newest first. Every survivor stays: the séance needs them as much as the dead.
  living: living.sort((a, z) => Date.parse(z.born) - Date.parse(a.born)),
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out));

// The browser gets every count but only a sample of graves: the richest 300 dead,
// plus an even spread of the rest, so the city keeps the real mix of causes.
const causeCounts = {};
for (const c of out.corpses) causeCounts[c.cause] = (causeCounts[c.cause] ?? 0) + 1;
const top = out.corpses.slice(0, 300);
const rest = out.corpses.slice(300);
const step = Math.max(1, rest.length / (SHOWN - top.length));
const spread = [];
for (let i = 0; i < rest.length && spread.length < SHOWN - top.length; i += step) spread.push(rest[Math.floor(i)]);
const light = { ...out, cause_counts: causeCounts, shown: top.length + spread.length, corpses: [...top, ...spread], living: out.living.slice(0, 600) };
fs.writeFileSync(LIGHT, JSON.stringify(light));
const kb = (f) => (fs.statSync(f).size / 1024).toFixed(0);
console.log(`corpus.json: ${out.totals.births} births, ${out.totals.corpses} corpses, ${out.totals.living} living, ${kb(OUT)} KB`);
console.log(`necropolis.json: ${light.shown} graves shown, ${light.living.length} living, ${kb(LIGHT)} KB`);
