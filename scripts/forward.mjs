// Live forward test: score tokens that just launched, save the predictions,
// then grade them once the crawler's 1h check comes in. Nothing here can see
// the outcome when it predicts: the outcome doesn't exist yet.
//
//   node scripts/forward.mjs predict [minutes=30]   -> data/forward-<stamp>.json
//   node scripts/forward.mjs grade data/forward-<stamp>.json

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const DATA = path.join(ROOT, 'data');
const K = 25;
const read = (f) => fs.readFileSync(path.join(DATA, f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));

function isDead(c, birth, peakFdv) {
  if (!c || c.missing) return !!c?.missing;
  const quiet = (c.vol_h1 ?? 0) < 10;
  const sunk = (c.reserve_usd ?? 0) < 1000
    || (c.fdv_usd ?? 0) <= (birth.fdv_usd ?? 0) * 1.1
    || (peakFdv > 0 && (c.fdv_usd ?? 0) < peakFdv * 0.2);
  return quiet && sunk;
}
const dead1h = (b, c) => isDead(c, b, Math.max(b.fdv_usd ?? 0, c && !c.missing ? c.fdv_usd ?? 0 : 0));

const lg = (n) => Math.log10(Math.max(1000, n ?? 0));
const feat = (b) => ({
  dex: b.dex,
  fdv: lg(b.fdv_usd),
  vol: Math.log10(1 + (b.vol_h1 ?? 0)),
  traders: Math.log10(1 + (b.traders_h24 ?? 0)),
  sellShare: (b.buys_h24 ?? 0) + (b.sells_h24 ?? 0) > 0 ? (b.sells_h24 ?? 0) / ((b.buys_h24 ?? 0) + (b.sells_h24 ?? 0)) : 0.5,
});
const seanceDist = (a, t) => Math.abs(t.fdv - a.fdv) + (t.dex !== a.dex ? 0.8 : 0);
const plusDist = (a, t) => seanceDist(a, t) + Math.abs(t.vol - a.vol) * 0.5 + Math.abs(t.traders - a.traders) * 0.8 + Math.abs(t.sellShare - a.sellShare);
function knn(dist, a, known) {
  const best = [];
  for (const t of known) {
    const d = dist(a, t);
    if (best.length < K) { best.push({ d, dead: t.dead }); best.sort((x, y) => x.d - y.d); }
    else if (d < best[K - 1].d) { best[K - 1] = { d, dead: t.dead }; best.sort((x, y) => x.d - y.d); }
  }
  return best.filter((x) => x.dead).length / best.length;
}

const [mode, arg] = process.argv.slice(2);
import { launchesOnly } from './launches.mjs';
const births = launchesOnly(read('births.ndjson'));
const checks1h = new Map(read('checks.ndjson').filter((c) => c.label === '1h').map((c) => [c.pool, c]));

if (mode === 'predict') {
  const now = Date.now();
  const since = now - Number(arg ?? 30) * 60e3;
  // The graveyard: every token whose 1h fate is already in.
  const known = births.filter((b) => checks1h.has(b.pool)).map((b) => ({ ...feat(b), dead: dead1h(b, checks1h.get(b.pool)) }));
  const fresh = births.filter((b) => b.t >= since && !checks1h.has(b.pool));
  const predictions = fresh.map((b) => ({
    pool: b.pool, token: b.token, name: b.name, dex: b.dex, born: b.created_at, seen: new Date(b.t).toISOString(),
    fdv_usd: b.fdv_usd, vol_h1: b.vol_h1, traders: b.traders_h24,
    seance: knn(seanceDist, feat(b), known),
    seance_plus: knn(plusDist, feat(b), known),
  }));
  const out = path.join(DATA, `forward-${new Date(now).toISOString().replace(/[:.]/g, '-')}.json`);
  fs.writeFileSync(out, JSON.stringify({ predicted_at: new Date(now).toISOString(), graveyard: known.length, predictions }, null, 2));
  const byPlus = [...predictions].sort((x, y) => x.seance_plus - y.seance_plus);
  console.log(`Saved ${predictions.length} predictions (graveyard ${known.length}) -> ${path.relative(ROOT, out)}`);
  const show = (p) => `${(p.seance_plus * 100).toFixed(0).padStart(3)}%  ${p.name.replace(/ \/ .*/, '').slice(0, 24).padEnd(24)} ${p.dex.padEnd(14)} fdv ${Math.round(p.fdv_usd ?? 0)}  vol1h ${Math.round(p.vol_h1 ?? 0)}  traders ${p.traders ?? 0}  ${p.token}`;
  console.log('\nSafest 5 by Séance+:'); byPlus.slice(0, 5).forEach((p) => console.log(show(p)));
  console.log('\nRiskiest 5 by Séance+:'); byPlus.slice(-5).forEach((p) => console.log(show(p)));
} else if (mode === 'grade') {
  const f = JSON.parse(fs.readFileSync(arg, 'utf8'));
  const byPool = new Map(births.map((b) => [b.pool, b]));
  const graded = f.predictions
    .filter((p) => checks1h.has(p.pool))
    .map((p) => ({ ...p, died: dead1h(byPool.get(p.pool), checks1h.get(p.pool)) }));
  const rate = (arr) => (arr.length ? arr.filter((p) => !p.died).length / arr.length : null);
  const pct = (x) => (x == null ? '–' : `${(x * 100).toFixed(0)}%`);
  console.log(`Predicted ${f.predicted_at}; ${graded.length}/${f.predictions.length} now have their 1h check.`);
  console.log(`Survived the hour overall: ${pct(rate(graded))}`);
  for (const key of ['seance', 'seance_plus']) {
    const s = [...graded].sort((x, y) => x[key] - y[key]);
    const third = Math.floor(s.length / 3);
    console.log(`${key.padEnd(12)} safest third survived ${pct(rate(s.slice(0, third)))} | middle ${pct(rate(s.slice(third, -third)))} | riskiest third ${pct(rate(s.slice(-third)))}`);
  }
  const s = [...graded].sort((x, y) => x.seance_plus - y.seance_plus);
  const show = (p) => `${(p.seance_plus * 100).toFixed(0).padStart(3)}%  ${p.died ? 'DIED    ' : 'SURVIVED'}  ${p.name.replace(/ \/ .*/, '').slice(0, 24)}`;
  console.log('\nSafest 5:'); s.slice(0, 5).forEach((p) => console.log(show(p)));
  console.log('\nRiskiest 5:'); s.slice(-5).forEach((p) => console.log(show(p)));
}
