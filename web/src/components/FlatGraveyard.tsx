'use client';

import { useMemo } from 'react';
import type { City, Grave } from '@/lib/cityLayout';
import { CAUSE_COLOR, CAUSE_LABEL, dexName, type Cause } from '@/lib/types';
import { usd } from '@/lib/epitaph';

// The graveyard without WebGL: one row of stones per launchpad, the same height and
// colour rules as the 3D city. Used when the device can't draw 3D, or when asked for.
export default function FlatGraveyard({ city, hidden, selected, onPick, note, onTry3D }: {
  city: City;
  hidden: Set<Cause>;
  selected: Grave | null;
  onPick: (g: Grave) => void;
  note?: string | null;
  onTry3D?: () => void;
}) {
  const plots = useMemo(() => {
    const byDex = new Map<string, Grave[]>();
    for (const g of city.graves) {
      if (hidden.has(g.c.cause)) continue;
      const list = byDex.get(g.c.dex) ?? [];
      list.push(g);
      byDex.set(g.c.dex, list);
    }
    return [...byDex.entries()]
      .map(([dex, graves]) => ({ dex, graves: graves.sort((a, b) => b.h - a.h), living: city.districts.find((d) => d.dex === dex)?.living.length ?? 0 }))
      .sort((a, b) => b.graves.length - a.graves.length);
  }, [city, hidden]);
  const tallest = Math.max(1, ...city.graves.map((g) => g.h));

  return (
    <div className="h-full overflow-y-auto px-3 pb-36 pt-36 sm:pl-64 sm:pr-6 sm:pt-28">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-zinc-400">
          <p>{note ?? 'The flat graveyard: every stone is a dead token, its height the value it reached, its colour how it died. Tap one to read its epitaph.'}</p>
          {onTry3D && <button type="button" onClick={onTry3D} className="btn btn-secondary px-3 py-1.5 text-xs">Try the 3D view</button>}
        </div>
        {plots.map((p) => (
          <section key={p.dex} className="rounded-2xl border border-zinc-800/80 bg-zinc-950/70 p-4">
            <h2 className="flex items-baseline justify-between gap-3">
              <span className="font-serif text-xl text-zinc-100">{dexName(p.dex)}</span>
              <span className="font-mono text-xs text-zinc-500">{p.graves.length.toLocaleString()} graves · {p.living} alive</span>
            </h2>
            <div className="mt-3 flex flex-wrap items-end gap-[3px]">
              {p.graves.slice(0, 240).map((g) => (
                <button
                  key={g.c.pool}
                  type="button"
                  onClick={() => onPick(g)}
                  title={`${g.c.symbol}: ${CAUSE_LABEL[g.c.cause]}, peaked at ${usd(g.c.peak_fdv)}`}
                  aria-label={`${g.c.symbol}, ${CAUSE_LABEL[g.c.cause]}`}
                  className={`w-2.5 rounded-t-full transition hover:brightness-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-300 ${selected === g ? 'outline outline-2 outline-white' : ''}`}
                  style={{ height: `${10 + (g.h / tallest) * 46}px`, background: CAUSE_COLOR[g.c.cause] }}
                />
              ))}
            </div>
            {p.graves.length > 240 && <p className="mt-2 text-xs text-zinc-500">Showing the 240 tallest of {p.graves.length.toLocaleString()}.</p>}
          </section>
        ))}
      </div>
    </div>
  );
}
