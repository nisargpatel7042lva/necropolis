'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { epitaph, usd } from '@/lib/epitaph';
import { CAUSE_COLOR, CAUSE_LABEL, type Cause, type Corpse, type Necropolis } from '@/lib/types';

const CityScene = dynamic(() => import('./CityScene'), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center font-mono text-sm text-zinc-500">Digging graves…</div>,
});

export default function NecropolisApp() {
  const [data, setData] = useState<Necropolis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<Corpse | null>(null);
  const [hovered, setHovered] = useState<Corpse | null>(null);

  useEffect(() => {
    fetch('/necropolis.json')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(setData)
      .catch((e) => setError(String(e.message ?? e)));
  }, []);

  const shown = picked ?? hovered;
  const causes = data
    ? (Object.keys(CAUSE_LABEL) as Cause[]).map((c) => [c, data.corpses.filter((x) => x.cause === c).length] as const).filter(([, n]) => n)
    : [];

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#07090a] text-zinc-200">
      <div className="absolute inset-0">
        {data && <CityScene data={data} onPick={setPicked} onHover={setHovered} />}
        {error && <div className="grid h-full place-items-center font-mono text-sm text-red-400">Could not load the graveyard: {error}</div>}
        {!data && !error && <div className="grid h-full place-items-center font-mono text-sm text-zinc-500">Digging graves…</div>}
      </div>

      <header className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-4 p-5">
        <div className="pointer-events-auto">
          <h1 className="font-serif text-3xl tracking-wide text-zinc-100">Necropolis</h1>
          <p className="mt-1 max-w-sm text-sm text-zinc-400">
            Every Solana token we watched being born, and the ones already buried.
          </p>
          {data && (
            <p className="mt-3 font-mono text-xs text-zinc-400">
              {data.totals.births.toLocaleString()} born · <span className="text-zinc-100">{data.totals.corpses.toLocaleString()} buried</span> · {data.totals.living.toLocaleString()} still drifting
            </p>
          )}
        </div>
        <nav className="pointer-events-auto flex gap-2 text-sm">
          <Link href="/seance" className="rounded-md border border-emerald-400/40 bg-emerald-400/10 px-3 py-1.5 text-emerald-200 hover:bg-emerald-400/20">
            Hold a séance
          </Link>
        </nav>
      </header>

      {data && (
        <div className="absolute bottom-5 left-5 rounded-lg bg-black/50 p-3 font-mono text-xs backdrop-blur">
          {causes.map(([c, n]) => (
            <div key={c} className="flex items-center gap-2">
              <span className="inline-block h-3 w-2 rounded-sm" style={{ background: CAUSE_COLOR[c] }} />
              <span className="text-zinc-300">{CAUSE_LABEL[c]}</span>
              <span className="text-zinc-500">{n}</span>
            </div>
          ))}
          <div className="mt-1 flex items-center gap-2">
            <span className="inline-block h-2 w-2 rounded-full bg-[#9ef0c9] shadow-[0_0_6px_#9ef0c9]" />
            <span className="text-zinc-300">Green dots = still alive</span>
            {data && <span className="text-zinc-500">{data.living.length}</span>}
          </div>
          <div className="mt-2 text-[10px] text-zinc-500">Stone height = peak value</div>
        </div>
      )}

      {shown && (
        <aside className="absolute right-5 top-24 w-80 rounded-xl border border-zinc-700/60 bg-zinc-950/85 p-4 backdrop-blur">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-xs uppercase tracking-widest text-zinc-500">Here lies</div>
              <div className="font-serif text-2xl text-zinc-100">{shown.symbol}</div>
              <div className="text-xs text-zinc-500">{shown.name}</div>
            </div>
            <span className="rounded px-2 py-0.5 text-xs" style={{ background: CAUSE_COLOR[shown.cause] + '33', color: CAUSE_COLOR[shown.cause] }}>
              {CAUSE_LABEL[shown.cause]}
            </span>
          </div>
          <ul className="mt-3 space-y-1 font-serif text-[15px] italic text-zinc-300">
            {epitaph(shown).map((l) => <li key={l}>{l}</li>)}
          </ul>
          <div className="mt-3 grid grid-cols-2 gap-2 font-mono text-xs">
            <div className="rounded bg-zinc-900 p-2"><div className="text-zinc-500">Birth FDV</div>{usd(shown.birth_fdv)}</div>
            <div className="rounded bg-zinc-900 p-2"><div className="text-zinc-500">Peak FDV</div>{usd(shown.peak_fdv)}</div>
          </div>
          {picked && (
            <div className="mt-3 flex items-center justify-between text-xs">
              <a className="text-emerald-300 hover:underline" target="_blank" rel="noreferrer" href={`https://www.geckoterminal.com/solana/pools/${shown.pool}`}>
                View the chart
              </a>
              <button className="text-zinc-500 hover:text-zinc-300" onClick={() => setPicked(null)}>Close</button>
            </div>
          )}
        </aside>
      )}

      <footer className="absolute bottom-5 right-5 text-right font-mono text-[10px] text-zinc-500">
        Data from{' '}
        <a className="underline hover:text-zinc-300" href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">CoinGecko API</a>
        {data && <> · updated {new Date(data.generated_at).toUTCString().slice(5, 22)} UTC</>}
      </footer>
    </div>
  );
}
