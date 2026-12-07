'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { epitaph, usd } from '@/lib/epitaph';
import { buildCity, type District, type Grave } from '@/lib/cityLayout';
import { CAUSE_ART, CAUSE_BLURB, CAUSE_COLOR, CAUSE_LABEL, type Cause, type Necropolis } from '@/lib/types';
import type { Focus, Zoom } from './CityScene';

const CityScene = dynamic(() => import('./CityScene'), {
  ssr: false,
  loading: () => <Loading />,
});

function Loading() {
  return <div className="grid h-full place-items-center font-serif text-xl italic text-zinc-500">Digging graves…</div>;
}

const TOUR = [
  { title: 'Every stone is a dead token', body: 'We watched each of these Solana tokens launch, then checked on it again and again. These are the ones that died. Taller stone = it was worth more before it died.' },
  { title: 'Colour tells you how it died', body: 'Red were rugged, amber were pumped and dumped, grey never took off. Tap a cause in the legend to show or hide it.' },
  { title: 'Green lights are still alive', body: 'Tokens we are still watching. When one dies at its next check, it becomes a stone here.' },
  { title: 'Tap any stone', body: 'Read its epitaph: how high it got, who held it, and how it died. To find a token, search for it by name at the top, or jump to its launchpad.' },
  { title: 'Moving around', body: 'The controls for this are always in the bottom-right corner. Press “How to move” any time to see them again.' },
];

export default function NecropolisApp() {
  const [data, setData] = useState<Necropolis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<Grave | null>(null);
  const [hovered, setHovered] = useState<Grave | null>(null);
  const [hidden, setHidden] = useState<Set<Cause>>(new Set());
  const [focus, setFocus] = useState<Focus | null>(null);
  const [query, setQuery] = useState('');
  const [tour, setTour] = useState<number | null>(null);
  const [legendOpen, setLegendOpen] = useState(true);
  const [zoom, setZoom] = useState<Zoom | null>(null);
  const [help, setHelp] = useState(false);
  const [touch, setTouch] = useState(false);

  useEffect(() => {
    fetch('/necropolis.json')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(setData)
      .catch((e) => setError(String(e.message ?? e)));
  }, []);

  const city = useMemo(() => (data ? buildCity(data) : null), [data]);

  // First visit: fly in over the city and show the guide.
  useEffect(() => {
    if (!city) return;
    const t = setTimeout(() => {
      const extent = Math.max(20, ...city.districts.map((d) => Math.hypot(d.x, d.z) + d.radius));
      setFocus({ x: 0, z: 0, dist: extent * 0.95, pitch: 0.4, key: Date.now() });
      if (!localStorage.getItem('necropolis-tour')) setTour(0);
      if (window.matchMedia('(max-width: 640px)').matches) setLegendOpen(false);
      setTouch(window.matchMedia('(pointer: coarse)').matches);
    }, 300);
    return () => clearTimeout(t);
  }, [city]);

  const pick = useCallback((g: Grave) => {
    setPicked(g);
    setFocus({ x: g.x, z: g.z, y: g.h * 0.6, dist: 5 + g.h, key: Date.now() });
  }, []);

  const toDistrict = useCallback((d: District) => {
    setPicked(null);
    setFocus({ x: d.x, z: d.z, dist: d.radius * 2 + 6, key: Date.now() });
  }, []);

  const overview = useCallback(() => {
    if (!city) return;
    setPicked(null);
    const extent = Math.max(20, ...city.districts.map((d) => Math.hypot(d.x, d.z) + d.radius));
    setFocus({ x: 0, z: 0, dist: extent * 0.95, pitch: 0.4, key: Date.now() });
  }, [city]);

  // Double-click on open ground: fly down to that spot.
  const toGround = useCallback((x: number, z: number) => {
    setPicked(null);
    setFocus({ x, z, dist: 9, pitch: 0.7, key: Date.now() });
  }, []);

  const random = useCallback(() => {
    if (!city) return;
    const pool = city.graves.filter((g) => !hidden.has(g.c.cause));
    if (pool.length) pick(pool[Math.floor(Math.random() * pool.length)]);
  }, [city, hidden, pick]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setPicked(null); setTour(null); setHelp(false); return; }
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === '+' || e.key === '=') setZoom({ factor: 0.6, key: Date.now() });
      if (e.key === '-' || e.key === '_') setZoom({ factor: 1.6, key: Date.now() });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // After the guide, show the movement directions once.
  const endTour = () => { setTour(null); if (!localStorage.getItem('necropolis-tour')) setHelp(true); localStorage.setItem('necropolis-tour', '1'); };

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!city || q.length < 2) return [];
    return city.graves.filter((g) => g.c.symbol.toLowerCase().includes(q) || g.c.name.toLowerCase().includes(q) || g.c.token === query.trim()).slice(0, 8);
  }, [city, query]);

  const counts = useMemo(() => {
    const out = {} as Record<Cause, number>;
    (Object.keys(CAUSE_LABEL) as Cause[]).forEach((c) => { out[c] = data?.cause_counts?.[c] ?? data?.corpses.filter((x) => x.cause === c).length ?? 0; });
    return out;
  }, [data]);

  const shown = picked ?? hovered;
  const toggle = (c: Cause) => setHidden((h) => { const n = new Set(h); if (n.has(c)) n.delete(c); else n.add(c); return n; });

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#06080a] text-zinc-200">
      <div className="absolute inset-0">
        {city && (
          <CityScene city={city} hidden={hidden} selected={picked} hovered={hovered} focus={focus}
            zoom={zoom} onPick={pick} onHover={setHovered} onDistrict={toDistrict} onGround={toGround} />
        )}
        {error && <div className="grid h-full place-items-center font-mono text-sm text-red-400">Could not load the graveyard: {error}</div>}
        {!data && !error && <Loading />}
      </div>

      {/* Top bar */}
      <header className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-2 bg-gradient-to-b from-black/80 to-transparent p-3 sm:gap-4 sm:p-5">
        <div className="pointer-events-auto">
          <Link href="/" className="font-serif text-2xl font-semibold tracking-wide text-zinc-100 hover:text-white sm:text-3xl">Necropolis</Link>
          {data && (
            <p className="mt-1 font-mono text-[10px] text-zinc-400 sm:text-xs">
              <span className="hidden sm:inline">{data.totals.births.toLocaleString()} tokens watched · </span><span className="text-red-300">{data.totals.corpses.toLocaleString()} buried</span> · <span className="text-emerald-300">{data.totals.living.toLocaleString()} alive</span>
            </p>
          )}
        </div>

        <div className="pointer-events-auto relative order-last w-full sm:order-none sm:w-72">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a dead token by name…"
            className="w-full rounded-md border border-zinc-700 bg-black/60 px-3 py-2 text-sm outline-none backdrop-blur placeholder:text-zinc-500 focus:border-emerald-400/60"
          />
          {results.length > 0 && (
            <ul className="absolute mt-1 w-full overflow-hidden rounded-md border border-zinc-700 bg-zinc-950/95 text-sm backdrop-blur">
              {results.map((g) => (
                <li key={g.c.pool}>
                  <button onClick={() => { pick(g); setQuery(''); }} className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-zinc-800">
                    <span className="h-3 w-2 rounded-sm" style={{ background: CAUSE_COLOR[g.c.cause] }} />
                    <span className="font-medium text-zinc-100">{g.c.symbol}</span>
                    <span className="truncate text-xs text-zinc-500">{g.c.name.split(" / ")[0]}</span>
                    <span className="ml-auto text-xs text-zinc-500">{CAUSE_LABEL[g.c.cause]}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {query.trim().length >= 2 && results.length === 0 && (
            <div className="absolute mt-1 w-full rounded-md border border-zinc-800 bg-zinc-950/95 px-3 py-2 text-xs text-zinc-500">
              No dead token by that name. It may still be alive: <Link className="text-emerald-300 underline" href="/seance">hold a séance</Link>.
            </div>
          )}
        </div>

        <nav className="pointer-events-auto flex gap-2 text-xs sm:text-sm">
          <button onClick={random} className="rounded-md border border-zinc-700 bg-black/50 px-3 py-2 text-zinc-200 backdrop-blur hover:border-zinc-500 sm:py-1.5">
            <span className="sm:hidden">Random grave</span><span className="hidden sm:inline">Dig up a random grave</span>
          </button>
          <Link href="/seance" className="rounded-md bg-emerald-400/90 px-3 py-2 font-medium text-black hover:bg-emerald-300 sm:py-1.5">
            Séance
          </Link>
        </nav>
      </header>

      {/* Legend + filters */}
      {data && !legendOpen && (
        <button onClick={() => setLegendOpen(true)} className={`absolute bottom-3 left-3 flex items-center gap-2 rounded-full border border-zinc-700 bg-black/70 px-3 py-2 text-xs text-zinc-200 backdrop-blur ${picked ? 'hidden sm:flex' : ''}`}>
          {(Object.keys(CAUSE_LABEL) as Cause[]).filter((c) => counts[c]).map((c) => <span key={c} className="h-3 w-2 rounded-sm" style={{ background: CAUSE_COLOR[c], opacity: hidden.has(c) ? 0.3 : 1 }} />)}
          How they died
        </button>
      )}
      {data && legendOpen && (
        <div className={`absolute bottom-3 left-3 w-[15rem] rounded-xl border border-zinc-800 bg-black/70 p-3 backdrop-blur sm:bottom-5 sm:left-5 ${picked ? 'hidden sm:block' : ''}`}>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-widest text-zinc-500">How they died</span>
            <span className="flex gap-1">
              <button onClick={() => setTour(0)} className="rounded-full border border-zinc-700 px-2 text-xs text-zinc-400 hover:text-zinc-100" title="Show the guide">?</button>
              <button onClick={() => setLegendOpen(false)} className="rounded-full border border-zinc-700 px-2 text-xs text-zinc-400 hover:text-zinc-100" title="Hide">–</button>
            </span>
          </div>
          {(Object.keys(CAUSE_LABEL) as Cause[]).filter((c) => counts[c]).map((c) => (
            <button
              key={c}
              onClick={() => toggle(c)}
              title={`${CAUSE_BLURB[c]} Tap to ${hidden.has(c) ? 'show' : 'hide'}.`}
              className={`flex w-full items-center gap-2 rounded-md px-1 py-1 text-left text-xs transition hover:bg-white/5 ${hidden.has(c) ? 'opacity-35' : ''}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={CAUSE_ART[c]} alt="" className="h-7 w-7 rounded object-cover ring-1" style={{ ['--tw-ring-color' as string]: CAUSE_COLOR[c] }} />
              <span className="text-zinc-200">{CAUSE_LABEL[c]}</span>
              <span className="ml-auto font-mono text-zinc-500">{counts[c]}</span>
            </button>
          ))}
          <div className="mt-1 flex items-center gap-2 px-1 py-1 text-xs">
            <span className="grid h-7 w-7 place-items-center"><span className="h-2.5 w-2.5 rounded-full bg-[#9ef0c9] shadow-[0_0_8px_#9ef0c9]" /></span>
            <span className="text-zinc-200">Green lights = still alive</span>
            <span className="ml-auto font-mono text-zinc-500">{data.totals.living.toLocaleString()}</span>
          </div>
          <p className="mt-2 border-t border-zinc-800 pt-2 text-[10px] leading-relaxed text-zinc-500">
            {data.shown && data.shown < data.totals.corpses ? `Showing ${data.shown.toLocaleString()} of ${data.totals.corpses.toLocaleString()} graves. ` : ""}Taller stone = higher peak value. Tap a cause to hide it.
          </p>
        </div>
      )}

      {/* Epitaph panel */}
      {shown && (
        <aside className="absolute inset-x-2 bottom-2 z-10 max-h-[65dvh] overflow-y-auto rounded-2xl border border-zinc-700/60 bg-zinc-950/95 backdrop-blur sm:inset-x-auto sm:bottom-auto sm:right-5 sm:top-28 sm:max-h-[calc(100dvh-8rem)] sm:w-[22rem] sm:rounded-xl">
          <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-zinc-700 sm:hidden" />
          <div className="relative h-28">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={CAUSE_ART[shown.c.cause]} alt="" className="absolute inset-0 h-full w-full object-cover opacity-70" />
            <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/40 to-transparent" />
            <span className="absolute right-3 top-3 rounded px-2 py-0.5 text-xs font-medium" style={{ background: CAUSE_COLOR[shown.c.cause], color: '#000' }}>
              {CAUSE_LABEL[shown.c.cause]}
            </span>
            <div className="absolute bottom-2 left-4 flex items-end gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {shown.c.image && <img src={shown.c.image} alt="" className="h-10 w-10 rounded-full border border-zinc-700 grayscale" />}
              <div>
                <div className="text-[10px] uppercase tracking-[0.3em] text-zinc-400">Here lies</div>
                <div className="font-serif text-3xl font-semibold leading-none text-zinc-50">{shown.c.symbol}</div>
              </div>
            </div>
          </div>
          <div className="p-4 pt-2">
            <div className="text-xs text-zinc-500">{shown.c.name.split(" / ")[0]} · {shown.c.dex} · died within {shown.c.died_by}</div>
            <ul className="mt-3 space-y-1 font-serif text-[17px] italic leading-snug text-zinc-300">
              {epitaph(shown.c).map((l) => <li key={l}>{l}</li>)}
            </ul>
            <p className="mt-3 rounded-md bg-zinc-900/80 p-2 text-xs text-zinc-400">{CAUSE_BLURB[shown.c.cause]}</p>
            <div className="mt-3 grid grid-cols-2 gap-2 font-mono text-xs">
              <div className="rounded bg-zinc-900 p-2"><div className="text-zinc-500">Value at birth</div>{usd(shown.c.birth_fdv)}</div>
              <div className="rounded bg-zinc-900 p-2"><div className="text-zinc-500">Peak value</div>{usd(shown.c.peak_fdv)}</div>
            </div>
            {picked ? (
              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                <Link href={`/seance?mint=${shown.c.token}`} className="rounded-md bg-emerald-400/90 px-3 py-1.5 font-medium text-black hover:bg-emerald-300">
                  Open its grave · pay respects
                </Link>
                <a className="rounded-md border border-zinc-700 px-3 py-1.5 text-zinc-300 hover:border-zinc-500" target="_blank" rel="noreferrer" href={`https://www.geckoterminal.com/solana/pools/${shown.c.pool}`}>
                  Chart
                </a>
                <button className="ml-auto text-zinc-500 hover:text-zinc-300" onClick={() => setPicked(null)}>Close ✕</button>
              </div>
            ) : (
              <p className="mt-3 text-[11px] text-zinc-500">Tap or click the stone to open its grave.</p>
            )}
          </div>
        </aside>
      )}

      {/* First-visit guide */}
      {tour != null && (
        <div className="absolute inset-0 z-20 grid place-items-center bg-black/40 p-4 backdrop-blur-[2px]">
          <div className="rise w-full max-w-md rounded-2xl border border-zinc-700 bg-zinc-950/95 p-6 shadow-2xl">
            <div className="text-[11px] uppercase tracking-widest text-emerald-300/80">Welcome to the graveyard · {tour + 1}/{TOUR.length}</div>
            <h2 className="mt-2 font-serif text-3xl font-semibold text-zinc-50">{TOUR[tour].title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-zinc-300">{TOUR[tour].body}</p>
            {tour === 1 && (
              <div className="mt-4 grid grid-cols-5 gap-2">
                {(Object.keys(CAUSE_ART) as Cause[]).map((c) => (
                  <figure key={c} className="text-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={CAUSE_ART[c]} alt="" className="aspect-square w-full rounded-md object-cover ring-1" style={{ ['--tw-ring-color' as string]: CAUSE_COLOR[c] }} />
                    <figcaption className="mt-1 text-[10px] text-zinc-400">{CAUSE_LABEL[c]}</figcaption>
                  </figure>
                ))}
              </div>
            )}
            <div className="mt-5 flex items-center gap-2">
              {TOUR.map((_, i) => <span key={i} className={`h-1.5 w-6 rounded-full ${i <= tour ? 'bg-emerald-400' : 'bg-zinc-700'}`} />)}
              <button onClick={endTour} className="ml-auto text-xs text-zinc-500 hover:text-zinc-300">Skip</button>
              <button
                onClick={() => (tour < TOUR.length - 1 ? setTour(tour + 1) : (endTour(), random()))}
                className="rounded-md bg-emerald-400/90 px-4 py-1.5 text-sm font-medium text-black hover:bg-emerald-300"
              >
                {tour < TOUR.length - 1 ? 'Next' : 'Show me a grave'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Navigation: jump list, zoom, overview, and the directions card */}
      {city && (
        <div className={`absolute bottom-9 right-3 flex flex-col items-end gap-2 sm:bottom-12 sm:right-5 ${picked ? 'hidden sm:flex' : ''}`}>
          {help && (
            <div className="rise w-[17.5rem] rounded-xl border border-zinc-700 bg-zinc-950/95 p-4 text-xs text-zinc-300 shadow-2xl backdrop-blur">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-serif text-lg font-semibold text-zinc-50">How to move</span>
                <button onClick={() => setHelp(false)} className="text-zinc-500 hover:text-zinc-200" aria-label="Close directions">✕</button>
              </div>
              <ul className="space-y-1.5">
                {(touch ? [
                  ['One finger', 'look around'],
                  ['Two fingers', 'pinch to zoom, drag to slide'],
                  ['Double-tap ground', 'fly to that spot'],
                  ['Tap a stone', 'open its grave'],
                  ['+  −  ⌂', 'zoom in, out, back to overview'],
                ] : [
                  ['Drag', 'look around'],
                  ['Right-drag or Shift+drag', 'slide across the graveyard'],
                  ['Scroll', 'zoom toward the cursor'],
                  ['W A S D / arrows', 'walk'],
                  ['Double-click ground', 'fly to that spot'],
                  ['Click a stone', 'open its grave'],
                  ['+ / −  ·  Esc', 'zoom  ·  close'],
                ]).map(([k, v]) => (
                  <li key={k} className="flex justify-between gap-3"><span className="font-mono text-emerald-300/90">{k}</span><span className="text-right text-zinc-400">{v}</span></li>
                ))}
              </ul>
              <p className="mt-3 border-t border-zinc-800 pt-2 text-[11px] leading-relaxed text-zinc-500">
                Looking for one token? Type its name in the search box at the top, or pick its launchpad below to fly there.
              </p>
            </div>
          )}
          <select
            value=""
            onChange={(e) => { const d = city.districts.find((x) => x.dex === e.target.value); if (d) toDistrict(d); }}
            className="w-44 rounded-md border border-zinc-700 bg-black/70 px-2 py-2 text-xs text-zinc-200 backdrop-blur outline-none"
            aria-label="Jump to a launchpad"
          >
            <option value="" disabled>Jump to a launchpad…</option>
            {city.districts.filter((d) => d.corpses.length).map((d) => <option key={d.dex} value={d.dex}>{d.dex} · {d.corpses.length} graves</option>)}
          </select>
          <div className="flex overflow-hidden rounded-md border border-zinc-700 bg-black/70 text-sm text-zinc-200 backdrop-blur">
            <button onClick={() => setHelp((h) => !h)} className={`px-3 py-2 text-xs ${help ? 'bg-emerald-400/20 text-emerald-200' : 'hover:bg-white/10'}`}>How to move</button>
            <button onClick={() => setZoom({ factor: 0.6, key: Date.now() })} className="border-l border-zinc-700 px-3 py-2 hover:bg-white/10" aria-label="Zoom in" title="Zoom in">+</button>
            <button onClick={() => setZoom({ factor: 1.6, key: Date.now() })} className="border-l border-zinc-700 px-3 py-2 hover:bg-white/10" aria-label="Zoom out" title="Zoom out">−</button>
            <button onClick={overview} className="border-l border-zinc-700 px-3 py-2 hover:bg-white/10" aria-label="Back to overview" title="Back to overview">⌂</button>
          </div>
        </div>
      )}

      <footer className="absolute bottom-3 right-3 text-right font-mono text-[10px] text-zinc-500 sm:bottom-5 sm:right-5">
        Data from{' '}
        <a className="underline hover:text-zinc-300" href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">CoinGecko API</a>
        {data && <span className="hidden sm:inline"> · snapshot {new Date(data.generated_at).toUTCString().slice(5, 22)} UTC</span>}
      </footer>
    </div>
  );
}
