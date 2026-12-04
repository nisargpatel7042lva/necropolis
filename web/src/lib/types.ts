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
}

export interface Corpse extends TokenBase {
  died_by: '1h' | '6h' | '24h' | '72h' | '7d';
  cause: Cause;
}

export interface Living extends TokenBase {
  last_check: string;
}

export interface Launchpad {
  births: number;
  at: Record<string, { checked: number; dead: number }>;
}

export interface Necropolis {
  generated_at: string;
  source: string;
  totals: { births: number; corpses: number; living: number; checks: number };
  launchpads: Record<string, Launchpad>;
  corpses: Corpse[];
  living: Living[];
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
