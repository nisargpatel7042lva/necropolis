import { CAUSE_LABEL, type Corpse } from './types';

// "a 72% ghost score" but "an 88% ghost score": percentages said with a vowel sound
// (8, 11, 18, 80 to 89) take "an". Takes a whole-number percentage.
export function aPct(p: number): string {
  const n = Math.round(p);
  return `${n === 8 || n === 11 || n === 18 || (n >= 80 && n <= 89) ? 'an' : 'a'} ${n}%`;
}

export function usd(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '?';
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}k`;
  return `$${n.toFixed(0)}`;
}

const LIFESPAN: Record<Corpse['died_by'], string> = {
  '1h': 'under an hour',
  '6h': 'under 6 hours',
  '24h': 'under a day',
  '72h': 'under 3 days',
  '7d': 'under a week',
};

// Every clause comes from a recorded number; nothing is invented.
export function epitaph(c: Corpse): string[] {
  const lines: string[] = [];
  const born = new Date(c.born);
  lines.push(`Born ${born.toUTCString().slice(5, 22)} UTC on ${c.dex}.`);
  lines.push(`Lived ${LIFESPAN[c.died_by]}.`);
  if (c.birth_fdv && c.peak_fdv > c.birth_fdv * 1.2) {
    lines.push(`Rose from ${usd(c.birth_fdv)} to ${usd(c.peak_fdv)}.`);
  } else {
    lines.push(`Never rose above ${usd(c.peak_fdv)}.`);
  }
  if (c.dev_pct != null && c.dev_pct > 5) lines.push(`Its creator held ${c.dev_pct.toFixed(0)}%.`);
  if (c.top10_pct != null) lines.push(`Ten wallets held ${Number(c.top10_pct).toFixed(0)}%.`);
  if (c.mint_authority === 'yes') lines.push('Mint authority never revoked.');
  lines.push(`Cause of death: ${CAUSE_LABEL[c.cause].toLowerCase()}.`);
  return lines;
}
