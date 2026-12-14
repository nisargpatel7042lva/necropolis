// Backtest of the ghost score: would it have warned you at launch?
//
// For every token we score it the moment it was born, using only tokens whose
// fate was already known by then (no peeking at the future). We then check the
// score against what actually happened to it within the horizon (default 6h).
//
//   node scripts/backtest.mjs            -> 6h horizon
//   node scripts/backtest.mjs 24h        -> another horizon
//
// Writes data/backtest.json (full) and web/public/backtest.json (for the site).

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const DATA = path.join(ROOT, 'data');
const LABELS = ['1h', '6h', '24h', '72h', '7d'];
const HORIZON = process.argv[2] ?? '6h';
const K = 25;
const MIN_TRAIN = 500; // don't score until the graveyard has this many known fates

const read = (f) => fs.readFileSync(path.join(DATA, f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
import { launchesOnly } from './launches.mjs';
const births = launchesOnly(read('births.ndjson'));
const checks = read('checks.ndjson');

const byPool = new Map(births.map((b) => [b.pool, { birth: b, checks: {} }]));
for (const c of checks) {
  const e = byPool.get(c.pool);
  if (e) e.checks[c.label] = c;
}

// Same death rule as build-data.mjs, but the peak only counts snapshots up to
// the checkpoint being judged, so a later pump can't change an earlier verdict.
function isDead(c, birth, peakFdv) {
  if (!c || c.missing) return !!c?.missing;
  const quiet = (c.vol_h1 ?? 0) < 10;
  const sunk = (c.reserve_usd ?? 0) < 1000
    || (c.fdv_usd ?? 0) <= (birth.fdv_usd ?? 0) * 1.1
    || (peakFdv > 0 && (c.fdv_usd ?? 0) < peakFdv * 0.2);
  return quiet && sunk;
}

// Fate at the horizon. A token only counts once its horizon check exists, and
// its fate only counts as known from that moment. Letting early deaths in
// sooner would fill the graveyard with corpses before any survivor is known,
// and fill the test set with tokens that were picked for having died.
function fate(e) {
  const b = e.birth;
  const end = e.checks[HORIZON];
  if (!end) return null;
  let peak = b.fdv_usd ?? 0;
  for (const l of LABELS) {
    const c = e.checks[l];
    if (c && !c.missing) peak = Math.max(peak, c.fdv_usd ?? 0);
    if (c && isDead(c, b, peak)) return { dead: true, knownAt: end.t, at: l };
    if (l === HORIZON) return { dead: false, knownAt: end.t, at: l };
  }
  return null;
}

const lg = (n) => Math.log10(Math.max(1000, n ?? 0));
const rows = [];
for (const e of byPool.values()) {
  const f = fate(e);
  if (!f) continue;
  const b = e.birth;
  rows.push({
    pool: b.pool, dex: b.dex, born: b.t, dead: f.dead, knownAt: f.knownAt, diedAt: f.dead ? f.at : null,
    fdv: lg(b.fdv_usd),
    // Extra birth-time signals, for the "could we do better" variant.
    vol: Math.log10(1 + (b.vol_h1 ?? 0)),
    traders: Math.log10(1 + (b.traders_h24 ?? 0)),
    sellShare: (b.buys_h24 ?? 0) + (b.sells_h24 ?? 0) > 0 ? (b.sells_h24 ?? 0) / ((b.buys_h24 ?? 0) + (b.sells_h24 ?? 0)) : 0.5,
  });
}

// Scorers. Each takes the subject and the list of known tokens.
const seanceDist = (a, t) => Math.abs(t.fdv - a.fdv) + (t.dex !== a.dex ? 0.8 : 0);
const richDist = (a, t) => seanceDist(a, t) + Math.abs(t.vol - a.vol) * 0.5 + Math.abs(t.traders - a.traders) * 0.8 + Math.abs(t.sellShare - a.sellShare);

function knn(dist) {
  return (a, known) => {
    // Keep the K closest without sorting the whole graveyard.
    const best = [];
    for (const t of known) {
      const d = dist(a, t);
      if (best.length < K) { best.push({ d, dead: t.dead }); best.sort((x, y) => x.d - y.d); }
      else if (d < best[K - 1].d) { best[K - 1] = { d, dead: t.dead }; best.sort((x, y) => x.d - y.d); }
    }
    return best.filter((x) => x.dead).length / best.length;
  };
}

const scorers = {
  seance: knn(seanceDist),
  seance_plus: knn(richDist),
  launchpad_rate: (a, known) => {
    let n = 0, d = 0;
    for (const t of known) if (t.dex === a.dex) { n++; if (t.dead) d++; }
    return n ? d / n : known.filter((t) => t.dead).length / known.length;
  },
  base_rate: (a, known) => known.filter((t) => t.dead).length / known.length,
};

// Walk forward in time. A token joins the graveyard once its fate is known.
const byBirth = [...rows].sort((a, b) => a.born - b.born);
const byKnown = [...rows].sort((a, b) => a.knownAt - b.knownAt);
const known = [];
let next = 0;
const scored = [];
for (const a of byBirth) {
  while (next < byKnown.length && byKnown[next].knownAt <= a.born) known.push(byKnown[next++]);
  if (known.length < MIN_TRAIN) continue;
  const s = {};
  for (const [name, fn] of Object.entries(scorers)) s[name] = fn(a, known);
  scored.push({ dead: a.dead, dex: a.dex, born: a.born, train: known.length, s });
}

function auc(ys, xs) {
  const idx = xs.map((x, i) => [x, ys[i]]).sort((p, q) => p[0] - q[0]);
  let rank = 0, sumPos = 0, pos = 0;
  for (let i = 0; i < idx.length;) {
    let j = i;
    while (j < idx.length && idx[j][0] === idx[i][0]) j++;
    const avg = (i + j + 1) / 2; // average 1-based rank for ties
    for (let k = i; k < j; k++) if (idx[k][1]) { sumPos += avg; pos++; }
    rank = j; i = j;
  }
  const neg = idx.length - pos;
  return pos && neg ? (sumPos - (pos * (pos + 1)) / 2) / (pos * neg) : null;
}
const brier = (ys, xs) => xs.reduce((acc, x, i) => acc + (x - (ys[i] ? 1 : 0)) ** 2, 0) / xs.length;
const round = (x, d = 3) => (x == null ? null : Number(x.toFixed(d)));

const ys = scored.map((r) => r.dead);
const baseRate = ys.filter(Boolean).length / ys.length;
const models = {};
for (const name of Object.keys(scorers)) {
  const xs = scored.map((r) => r.s[name]);
  models[name] = { auc: round(auc(ys, xs)), brier: round(brier(ys, xs), 4) };
}

// For the two séance variants: calibration, the UI thresholds and lift.
const BUCKETS = [[0, 0.6], [0.6, 0.8], [0.8, 0.9], [0.9, 0.96], [0.96, 1.01]];
const rate = (arr) => (arr.length ? arr.filter((r) => r.dead).length / arr.length : null);
const deaths = ys.filter(Boolean).length;
function detail(name) {
  const score = (r) => r.s[name];
  // When it says X%, how many really died?
  const calibration = BUCKETS.map(([lo, hi]) => {
    const inB = scored.filter((r) => score(r) >= lo && score(r) < hi);
    return {
      range: `${Math.round(lo * 100)}–${Math.min(100, Math.round(hi * 100))}%`,
      tokens: inB.length,
      share: round(inB.length / scored.length),
      mean_score: inB.length ? round(inB.reduce((a, r) => a + score(r), 0) / inB.length) : null,
      died: round(rate(inB)),
    };
  });
  const thresholds = [0.8, 0.9].map((th) => {
    const flagged = scored.filter((r) => score(r) >= th);
    const cleared = scored.filter((r) => score(r) < th);
    return {
      threshold: th,
      flagged: round(flagged.length / scored.length),
      precision: round(rate(flagged)),
      recall: round(flagged.filter((r) => r.dead).length / deaths),
      survived_if_cleared: cleared.length ? round(1 - rate(cleared)) : null,
    };
  });
  // Safest vs riskiest tenth of scores: how often did each actually survive?
  const sorted = [...scored].sort((a, b) => score(a) - score(b));
  const tenth = Math.max(1, Math.floor(sorted.length / 10));
  const deciles = {
    safest_survived: round(1 - rate(sorted.slice(0, tenth))),
    riskiest_survived: round(1 - rate(sorted.slice(-tenth))),
    overall_survived: round(1 - baseRate),
  };
  return { ...models[name], calibration, thresholds, deciles };
}

const report = {
  generated_at: new Date().toISOString(),
  horizon: HORIZON,
  k: K,
  method: 'Walk-forward: each token is scored at its birth, using only tokens whose fate at the horizon was already known at that moment. A token counts only once its horizon check exists.',
  features: {
    seance: 'launch FDV (log) + launchpad (what the live séance uses today)',
    seance_plus: 'séance + first-hour volume, traders and sell share at launch',
    launchpad_rate: 'death rate of the launchpad alone',
    base_rate: 'overall death rate so far (no information about the token)',
  },
  tokens_with_known_fate: rows.length,
  tokens_scored: scored.length,
  first_scored_born: scored.length ? new Date(scored[0].born).toISOString() : null,
  last_scored_born: scored.length ? new Date(scored[scored.length - 1].born).toISOString() : null,
  base_rate: round(baseRate),
  models,
  seance: scored.length ? detail('seance') : null,
  seance_plus: scored.length ? detail('seance_plus') : null,
};

fs.writeFileSync(path.join(DATA, `backtest-${HORIZON}.json`), JSON.stringify(report, null, 2));
if (HORIZON === '6h') fs.writeFileSync(path.join(ROOT, 'web', 'public', 'backtest.json'), JSON.stringify(report));
console.log(JSON.stringify(report, null, 2));
