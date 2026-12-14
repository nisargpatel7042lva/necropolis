// Which recorded pools count as a launch. The crawler logs every new Solana pool, but a new
// pool is not always a new token: established assets (BONK, wrapped coins) get fresh pools, and a
// token that migrates from its launchpad to a DEX gets a second one. Counting those would
// bury old tokens and count one token twice. Scoring and the backtest both read through this.
const MAX_LAUNCH_FDV = 5e6;      // real launches start in the thousands; $5M+ is an established asset
const MIN_QUOTE_USES = 5;        // a token other pools are quoted in (not SOL) is established

export function launchesOnly(births) {
  const SOL = 'So11111111111111111111111111111111111111112';
  const quoteUses = new Map();
  for (const b of births) if (b.quote && b.quote !== SOL) quoteUses.set(b.quote, (quoteUses.get(b.quote) ?? 0) + 1);
  const seen = new Set();
  const out = [];
  for (const b of [...births].sort((x, y) => (x.t ?? 0) - (y.t ?? 0))) {
    if ((b.fdv_usd ?? 0) > MAX_LAUNCH_FDV) continue;
    if ((quoteUses.get(b.token) ?? 0) >= MIN_QUOTE_USES) continue;
    if (seen.has(b.token)) continue; // a later pool of a token we already recorded
    seen.add(b.token);
    out.push(b);
  }
  return out;
}
