import type { Corpse, Living, Necropolis } from './types';

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
export const SPACING = 1.7;

export interface District {
  dex: string;
  x: number;
  z: number;
  radius: number;
  births: number;
  corpses: Corpse[];
  living: Living[];
}

export interface Grave {
  c: Corpse;
  x: number;
  z: number;
  h: number;
  yaw: number;
  tilt: number;
}

export interface City {
  districts: District[];
  graves: Grave[];
  byPool: Map<string, Grave>;
}

// Taller stone = the token was worth more at its peak (log scale).
export function stoneHeight(c: Corpse) {
  const v = Math.max(1000, c.peak_fdv || 1000);
  return 0.65 + Math.min(4, Math.log10(v / 1000)) * 0.38;
}

// Launchpads sit on a spiral, biggest in the middle. Each district grows with
// the number of tokens buried in it; graves fill it on a sunflower pattern.
export function buildCity(data: Necropolis): City {
  const dexes = Object.entries(data.launchpads).sort((a, b) => b[1].births - a[1].births);
  const districts: District[] = [];
  let angle = 0;
  let ring = 0;
  dexes.forEach(([dex, pad], i) => {
    const corpses = data.corpses.filter((c) => c.dex === dex);
    const living = data.living.filter((l) => l.dex === dex);
    const radius = Math.max(2.5, Math.sqrt(corpses.length + 4) * SPACING * 0.75);
    if (i === 0) {
      districts.push({ dex, x: 0, z: 0, radius, births: pad.births, corpses, living });
      ring = radius + 5;
      return;
    }
    const prev = districts[districts.length - 1];
    angle += (prev.radius + radius + 3) / ring;
    if (angle > Math.PI * 2) { angle = 0; ring += 14; }
    districts.push({ dex, x: Math.cos(angle) * (ring + radius), z: Math.sin(angle) * (ring + radius), radius, births: pad.births, corpses, living });
  });

  const graves: Grave[] = [];
  districts.forEach((d) => d.corpses.forEach((c, i) => {
    const r = Math.sqrt(i + 0.5) * SPACING * 0.75;
    const a = i * GOLDEN;
    const k = graves.length;
    // Rugged stones lean over: something was yanked out from under them.
    const tilt = c.cause === 'rug' ? 0.25 + ((k * 31) % 10) / 40 : ((k * 13) % 10 - 5) / 120;
    graves.push({ c, x: d.x + Math.cos(a) * r, z: d.z + Math.sin(a) * r, h: stoneHeight(c), yaw: -a + ((k * 7919) % 100) / 300, tilt });
  }));
  return { districts, graves, byPool: new Map(graves.map((g) => [g.c.pool, g])) };
}
