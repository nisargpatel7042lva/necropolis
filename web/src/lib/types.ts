export type Cause = 'rug' | 'pump_and_dump' | 'stillborn' | 'slow_bleed' | 'vanished';

export interface TokenBase {
  pool: string;
  token: string;
  name: string;
  symbol: string;
  dex: string;
  born: string;
  birth_fdv: number | null;
  peak_fdv: number;
  image: string | null;
  dev_pct: number | null;
  top10_pct: number | null;
  holders: number | null;
  mint_authority: string | null;
  // Trading in the first minutes after launch, as the crawler first saw it.
  birth_vol_h1?: number | null;
  birth_traders?: number | null;
  birth_buys?: number | null;
  birth_sells?: number | null;
}

export interface Corpse extends TokenBase {
  died_by: '1h' | '6h' | '24h' | '72h' | '7d';
  last_check?: string;
  cause: Cause;
}

export interface Living extends TokenBase {
  last_check: string;
}

export type Survival = Record<'1h' | '6h' | '24h' | '72h' | '7d', { n: number; alive: number | null }>;

export interface Launchpad {
  births: number;
  at: Record<string, { checked: number; dead: number }>;
}

export interface Necropolis {
  generated_at: string;
  source: string;
  totals: { births: number; corpses: number; living: number; checks: number };
  launchpads: Record<string, Launchpad>;
  // Share still alive at each age, per launchpad id and 'all' (see scripts/build-data.mjs).
  survival?: Record<string, Survival>;
  corpses: Corpse[];
  living: Living[];
  // Browser snapshot only: full per-cause counts and how many graves were sampled.
  cause_counts?: Partial<Record<Cause, number>>;
  shown?: number;
}

export const CAUSE_LABEL: Record<Cause, string> = {
  rug: 'Rugged',
  pump_and_dump: 'Pump & dump',
  stillborn: 'Stillborn',
  slow_bleed: 'Slow bleed',
  vanished: 'Vanished',
};

export const CAUSE_COLOR: Record<Cause, string> = {
  rug: '#e5484d',
  pump_and_dump: '#f5a524',
  stillborn: '#8b8d98',
  slow_bleed: '#7c66dc',
  vanished: '#3e63dd',
};

// AI-generated art for each cause of death (public/art).
export const CAUSE_ART: Record<Cause, string> = {
  rug: '/art/rug.webp',
  pump_and_dump: '/art/pump_and_dump.webp',
  stillborn: '/art/stillborn.webp',
  slow_bleed: '/art/slow_bleed.webp',
  vanished: '/art/vanished.webp',
};

// Plain-language meaning of each cause, matching the rules in scripts/build-data.mjs.
export const CAUSE_BLURB: Record<Cause, string> = {
  rug: 'Over 90% of the liquidity was pulled out. Holders were left with nothing to sell into.',
  pump_and_dump: 'Value shot to 3x or more, then trading stopped. Early buyers sold to late ones.',
  stillborn: 'Never took off. It died within 1.5x of its launch value.',
  slow_bleed: 'Rose a little, then faded until nobody traded it anymore.',
  vanished: 'The pool disappeared from the market entirely.',
};

// Launchpad ids from CoinGecko, as people say them.
const DEX_NAMES: Record<string, string> = {
  'pump-fun': 'pump.fun', pumpswap: 'PumpSwap', 'meteora-damm-v2': 'Meteora DAMM v2', 'meteora-dbc': 'Meteora DBC',
  meteora: 'Meteora', 'meteora-dlmm': 'Meteora DLMM', raydium: 'Raydium', 'raydium-clmm': 'Raydium CLMM', 'raydium-cp': 'Raydium CPMM',
  'raydium-launchlab': 'LaunchLab', orca: 'Orca', stonkfun: 'stonk.fun', 'heaven-dex': 'Heaven', fluxbeam: 'FluxBeam', moonshot: 'Moonshot',
  'believe-app': 'Believe', 'boop-fun': 'boop.fun', bonkfun: 'bonk.fun', 'letsbonk-fun': 'LetsBonk',
};
export function dexName(id: string) {
  return DEX_NAMES[id] ?? id.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
