'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Mark } from './Mark';
import { Component, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import FlatGraveyard from './FlatGraveyard';
import { epitaph, usd } from '@/lib/epitaph';
import { buildCity, type District, type Grave } from '@/lib/cityLayout';
import { CAUSE_ART, CAUSE_BLURB, CAUSE_COLOR, CAUSE_LABEL, dexName, type Cause, type Necropolis } from '@/lib/types';
import type { Focus, Zoom } from './CityScene';
import { fetchGraveyard } from '@/lib/dataUrl';
import CoingeckoCredit, { CG_API_URL, CG_CREDIT } from './CoingeckoCredit';

const CityScene = dynamic(() => import('./CityScene'), {
  ssr: false,
  loading: () => <Loading step={1} />,
});

// Can this browser draw 3D at all? Checked once, before loading three.js.
function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch {
    return false;
  }
}

// If the 3D scene throws (driver bugs, out of memory), show the flat graveyard instead of a blank page.
class SceneBoundary extends Component<{ onFail: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFail(); }
  render() { return this.state.failed ? null : this.props.children; }
}

// What the city is waiting for: the graveyard data, then the 3D engine. Both usually take a
// second or two; saying which step is running beats a blank screen.
const STEPS = ['Unearthing the graveyard data', 'Raising the stones'];

function Loading({ step = 0 }: { step?: number }) {
  return (
    <div className="grid h-full place-items-center p-6" role="status" aria-live="polite">
      <div className="w-full max-w-xs text-center">
        <Mark width={34} className="mx-auto animate-pulse" />
        <p className="mt-4 font-serif text-xl italic text-zinc-300">{STEPS[step]}…</p>
        <div className="mt-4 h-1 overflow-hidden rounded-full bg-zinc-900">
          <div className="h-full rounded-full bg-emerald-400/70 transition-all duration-700" style={{ width: step === 0 ? '35%' : '80%' }} />
        </div>
        <ol className="mt-3 flex justify-between text-[11px] text-zinc-600">
          {STEPS.map((t, i) => <li key={t} className={i <= step ? 'text-zinc-400' : ''}>{i < step ? '✓ ' : ''}{t.split(' ')[0]}</li>)}
        </ol>
      </div>
    </div>
  );
}

const TOUR = [
  { title: 'Every stone is a dead token', body: 'We watched each of these Solana tokens launch, then checked on it again and again. These are the ones that died. Taller stone = it was worth more before it died.' },
  { title: 'Colour tells you how it died', body: 'Red were rugged, amber were pumped and dumped, grey never took off. Tap a cause in the legend to show or hide it.' },
  { title: 'Green lights are still alive', body: 'Tokens we are still watching. When one dies at its next check, it becomes a stone here.' },
  { title: 'Tap any stone', body: 'Read its epitaph: how high it got, who held it, and how it died. To find a token, search for it by name at the top, or jump to its launchpad.' },
  { title: 'Moving around', body: 'Each fenced plot is one launchpad, with its name on the sign at the gate. The bar at the bottom zooms, jumps between launchpads and shows how to move. Press “Help” any time.' },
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
  // One panel above the bottom bar at a time. On wide screens the causes legend also sits bottom-left.
  const [panel, setPanel] = useState<'causes' | 'plots' | 'help' | null>(null);
  const [zoom, setZoom] = useState<Zoom | null>(null);
  const [touch, setTouch] = useState(false);
  // 'flat' when the device can't draw 3D, or the visitor asked for the lighter view.
  const [view, setView] = useState<'3d' | 'flat' | null>(null);
  const [why, setWhy] = useState<string | null>(null);
  const [canGL, setCanGL] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem('necropolis-view');
    // Deciding the view needs the browser: there is no WebGL on the server.
    const gl = hasWebGL();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCanGL(gl);
    if (!gl) { setView('flat'); setWhy('This browser can’t draw 3D, so here is the flat graveyard.'); }
    else setView(saved === 'flat' ? 'flat' : '3d');
  }, []);
  const failTo2D = useCallback(() => { setView('flat'); setWhy('The 3D view stopped working on this device, so here is the flat graveyard.'); }, []);
  const switchView = (v: '3d' | 'flat') => { setView(v); setWhy(null); localStorage.setItem('necropolis-view', v); };

  useEffect(() => {
    fetchGraveyard()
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
    // Land just outside the gate, facing its sign, with the plot behind it.
    setFocus({ x: d.x, z: d.z + d.radius * 0.55 + 2.4, y: 1.8, dist: Math.max(7.5, d.radius * 0.9 + 6), pitch: 0.32, from: [0.2, 1], key: Date.now() });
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
      if (e.key === 'Escape') { setPicked(null); setTour(null); setPanel(null); return; }
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === '+' || e.key === '=') setZoom({ factor: 0.6, key: Date.now() });
      if (e.key === '-' || e.key === '_') setZoom({ factor: 1.6, key: Date.now() });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // After the guide, show the movement directions once.
  const endTour = () => { setTour(null); if (!localStorage.getItem('necropolis-tour')) setPanel('help'); localStorage.setItem('necropolis-tour', '1'); };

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

  const flip = (p: 'causes' | 'plots' | 'help') => setPanel((cur) => (cur === p ? null : p));
  const causes = (Object.keys(CAUSE_LABEL) as Cause[]).filter((c) => counts[c]);

  const legend = data && (
    <>
      {causes.map((c) => (
        <button
          key={c}
          onClick={() => toggle(c)}
          title={`${CAUSE_BLURB[c]} Tap to ${hidden.has(c) ? 'show' : 'hide'}.`}
          className={`flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm transition hover:bg-white/5 ${hidden.has(c) ? 'opacity-35' : ''}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={CAUSE_ART[c]} alt="" className="h-8 w-8 rounded object-cover ring-1" style={{ ['--tw-ring-color' as string]: CAUSE_COLOR[c] }} />
          <span className="text-zinc-200">{CAUSE_LABEL[c]}</span>
          <span className="ml-auto font-mono text-xs text-zinc-500">{counts[c].toLocaleString()}</span>
        </button>
      ))}
      <div className="flex items-center gap-3 px-2 py-1.5 text-sm">
        <span className="grid h-8 w-8 place-items-center"><span className="h-2.5 w-2.5 rounded-full bg-[#9ef0c9] shadow-[0_0_8px_#9ef0c9]" /></span>
        <span className="text-zinc-200">Green lights: still alive</span>
        <span className="ml-auto font-mono text-xs text-zinc-500">{data.totals.living.toLocaleString()}</span>
      </div>
      <p className="mt-1 border-t border-zinc-800 px-2 pt-2 text-[11px] leading-relaxed text-zinc-500">
        {data.shown && data.shown < data.totals.corpses ? `Showing ${data.shown.toLocaleString()} of ${data.totals.corpses.toLocaleString()} graves. ` : ''}Taller stone = higher peak value. Tap a cause to hide it.
      </p>
    </>
  );

  const dock: { id: string; icon: string; label: string; on?: boolean; act: () => void; wideHide?: boolean }[] = [
    { id: 'causes', icon: '◐', label: 'Causes', on: panel === 'causes', act: () => flip('causes'), wideHide: true },
    { id: 'random', icon: '⚄', label: 'Random', act: () => { setPanel(null); random(); } },
    { id: 'plots', icon: '⌖', label: 'Launchpads', on: panel === 'plots', act: () => flip('plots') },
    { id: 'in', icon: '+', label: 'In', act: () => setZoom({ factor: 0.6, key: Date.now() }) },
    { id: 'out', icon: '−', label: 'Out', act: () => setZoom({ factor: 1.6, key: Date.now() }) },
    { id: 'home', icon: '⌂', label: 'Overview', act: () => { setPanel(null); overview(); } },
    { id: 'help', icon: '?', label: 'Help', on: panel === 'help', act: () => flip('help') },
  // The flat view has no camera: drop the camera buttons there.
  ].filter((b) => view !== 'flat' || !['in', 'out', 'home', 'plots'].includes(b.id));

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#06080a] text-zinc-200">
      <div className="absolute inset-0">
        {city && view === '3d' && (
          <SceneBoundary onFail={failTo2D}>
            <CityScene city={city} hidden={hidden} selected={picked} hovered={hovered} focus={focus}
              zoom={zoom} onPick={pick} onHover={setHovered} onDistrict={(d) => { setPanel(null); toDistrict(d); }} onGround={toGround} onFail={failTo2D} />
          </SceneBoundary>
        )}
        {city && view === 'flat' && <FlatGraveyard city={city} hidden={hidden} selected={picked} onPick={setPicked} note={why} onTry3D={canGL ? () => switchView('3d') : undefined} />}
        {error && (
          <div role="alert" className="grid h-full place-items-center p-6 text-center">
            <div>
              <p className="font-serif text-xl text-zinc-200">The graveyard would not open.</p>
              <p className="mt-2 font-mono text-xs text-zinc-500">{error}</p>
              <button type="button" onClick={() => window.location.reload()} className="btn btn-secondary mt-4 px-4 py-2 text-sm">Try again</button>
            </div>
          </div>
        )}
        {!data && !error && <Loading step={0} />}
      </div>

      {/* Top bar: name and counts, search, séance */}
      <header className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/85 via-black/50 to-transparent px-3 pb-8 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-5 sm:pt-5">
        <div className="flex items-start gap-3">
          <div className="pointer-events-auto min-w-0">
            <Link href="/" aria-label="Necropolis home" className="flex items-center gap-2.5 text-zinc-100 hover:text-white">
              <Mark width={22} className="sm:h-[34px] sm:w-[27px]" />
              <span className="font-display text-xl font-semibold leading-none tracking-[0.06em] sm:text-2xl">Necropolis</span>
            </Link>
            {data && (
              <p className="mt-1.5 truncate font-mono text-[11px] text-zinc-400 sm:text-xs">
                <span className="text-red-300">{data.totals.corpses.toLocaleString()} buried</span> · <span className="text-emerald-300">{data.totals.living.toLocaleString()} alive</span>
                <span className="hidden sm:inline"> · {data.totals.births.toLocaleString()} watched</span>
              </p>
            )}
          </div>

          <div className="pointer-events-auto relative ml-auto hidden w-80 sm:block">{/* desktop search */}
            <SearchBox query={query} setQuery={setQuery} results={results} onPick={(g) => { pick(g); setQuery(''); }} />
          </div>

          <Link href="/seance" className="pointer-events-auto ml-auto shrink-0 rounded-lg bg-emerald-400 px-4 py-2.5 text-sm font-semibold text-black shadow-lg shadow-emerald-500/20 hover:bg-emerald-300 sm:ml-0">
            Séance
          </Link>
        </div>
        <div className="pointer-events-auto relative mt-3 sm:hidden">{/* mobile search */}
          <SearchBox query={query} setQuery={setQuery} results={results} onPick={(g) => { pick(g); setQuery(''); }} />
          <p className="mt-1 text-right font-mono text-[10px] text-zinc-500">
            <a className="underline" href={CG_API_URL} target="_blank" rel="noreferrer">{CG_CREDIT}</a>
          </p>
        </div>
      </header>

      {/* Wide screens: the causes legend stays open bottom-left */}
      {data && (
        <div className="absolute bottom-6 left-5 hidden w-64 rounded-2xl border border-zinc-800 bg-black/70 p-2 backdrop-blur lg:block">
          <div className="flex items-center justify-between px-2 pb-1 pt-1">
            <span className="text-[11px] uppercase tracking-widest text-zinc-500">How they died</span>
            <button onClick={() => setTour(0)} className="rounded-full border border-zinc-700 px-2 text-xs text-zinc-400 hover:text-zinc-100" title="Show the guide">Guide</button>
          </div>
          {legend}
        </div>
      )}

      {/* The panel above the bottom bar */}
      {panel && city && (
        <div className={`rise absolute inset-x-2 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 max-h-[55dvh] overflow-y-auto rounded-2xl border border-zinc-700/70 bg-zinc-950/95 p-3 shadow-2xl backdrop-blur sm:inset-x-auto sm:left-1/2 sm:w-[22rem] sm:-translate-x-1/2 ${picked ? 'hidden sm:block' : ''}`} style={{ animationDuration: '0.25s' }}>
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="font-serif text-xl font-semibold text-zinc-50">
              {panel === 'causes' ? 'How they died' : panel === 'plots' ? 'Launchpads' : 'How to move'}
            </span>
            <button onClick={() => setPanel(null)} className="grid h-8 w-8 place-items-center rounded-full text-zinc-400 hover:bg-white/10 hover:text-zinc-100" aria-label="Close">✕</button>
          </div>

          {panel === 'causes' && legend}

          {panel === 'plots' && (
            <>
              <p className="px-1 pb-2 text-xs text-zinc-500">Each fenced plot is one launchpad. Tap one to fly to its gate.</p>
              <ul className="space-y-1">
                {city.districts.filter((d) => d.corpses.length).map((d) => (
                  <li key={d.dex}>
                    <button onClick={() => { setPanel(null); toDistrict(d); }} className="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left text-sm hover:bg-white/5">
                      <span className="text-zinc-100">{dexName(d.dex)}</span>
                      <span className="ml-auto font-mono text-xs text-zinc-500">{d.births.toLocaleString()} launched</span>
                      <span className="text-zinc-600">›</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}

          {panel === 'help' && (
            <>
              <ul className="space-y-2 px-1 text-sm">
                {(touch ? [
                  ['One finger', 'look around'],
                  ['Two fingers', 'pinch to zoom, drag to slide'],
                  ['Double-tap ground', 'fly to that spot'],
                  ['Tap a stone', 'open its grave'],
                  ['Tap a sign', 'fly to that launchpad'],
                ] : [
                  ['Drag', 'look around'],
                  ['Right-drag / Shift+drag', 'slide across'],
                  ['Scroll', 'zoom toward the cursor'],
                  ['W A S D / arrows', 'walk'],
                  ['Double-click ground', 'fly to that spot'],
                  ['Click a stone', 'open its grave'],
                  ['Esc', 'close'],
                ]).map(([k, v]) => (
                  <li key={k} className="flex justify-between gap-3"><span className="font-mono text-emerald-300/90">{k}</span><span className="text-right text-zinc-400">{v}</span></li>
                ))}
              </ul>
              <p className="mt-3 border-t border-zinc-800 px-1 pt-2 text-xs leading-relaxed text-zinc-500">
                {view === '3d'
                  ? <>Slow device? <button onClick={() => { setPanel(null); switchView('flat'); }} className="text-emerald-300 underline">Switch to the flat view</button>.{' '}</>
                  : <><button onClick={() => { setPanel(null); switchView('3d'); }} className="text-emerald-300 underline">Try the 3D view</button>.{' '}</>}
                Looking for one token? Search its name at the top, or open Launchpads to fly to its plot.{' '}
                <button onClick={() => { setPanel(null); setTour(0); }} className="text-emerald-300 underline">Replay the guide</button>
              </p>
            </>
          )}
        </div>
      )}

      {/* Bottom bar */}
      {city && (
        <nav className={`absolute inset-x-2 bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-10 flex justify-between rounded-2xl border border-zinc-700/70 bg-black/75 p-1 shadow-2xl backdrop-blur sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:justify-center sm:gap-1 ${picked ? 'hidden sm:flex' : ''}`} aria-label="Graveyard controls">
          {dock.map((b) => (
            <button
              key={b.id}
              onClick={b.act}
              aria-label={b.label}
              aria-pressed={b.on}
              className={`flex min-h-[3.25rem] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 transition sm:w-[4.5rem] sm:flex-none ${b.wideHide ? 'lg:hidden' : ''} ${b.on ? 'bg-emerald-400/15 text-emerald-200' : 'text-zinc-300 hover:bg-white/10 active:bg-white/15'}`}
            >
              <span className="text-lg leading-none">{b.icon}</span>
              <span className="whitespace-nowrap text-[10px] leading-none text-zinc-400">{b.label}</span>
            </button>
          ))}
        </nav>
      )}

      {/* Epitaph: a bottom sheet on phones, a side card on wide screens */}
      {shown && (
        <aside className="absolute inset-x-0 bottom-0 z-30 max-h-[72dvh] overflow-y-auto rounded-t-3xl border-t border-zinc-700/60 bg-zinc-950/97 pb-[env(safe-area-inset-bottom)] shadow-2xl backdrop-blur sm:inset-x-auto sm:bottom-auto sm:right-5 sm:top-24 sm:max-h-[calc(100dvh-8rem)] sm:w-[22rem] sm:rounded-2xl sm:border">
          <div className="relative h-32">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={CAUSE_ART[shown.c.cause]} alt="" className="absolute inset-0 h-full w-full object-cover opacity-70" />
            <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/40 to-transparent" />
            <div className="absolute left-1/2 top-2 h-1 w-10 -translate-x-1/2 rounded-full bg-white/30 sm:hidden" />
            <span className="absolute left-4 top-4 rounded px-2 py-0.5 text-xs font-medium" style={{ background: CAUSE_COLOR[shown.c.cause], color: '#000' }}>
              {CAUSE_LABEL[shown.c.cause]}
            </span>
            {picked && (
              <button onClick={() => setPicked(null)} className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-black/60 text-zinc-200 backdrop-blur hover:bg-black/80" aria-label="Close">✕</button>
            )}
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
            <div className="text-xs text-zinc-500">{shown.c.name.split(' / ')[0]} · {dexName(shown.c.dex)} · died within {shown.c.died_by}</div>
            <ul className="mt-3 space-y-1 font-serif text-[17px] italic leading-snug text-zinc-300">
              {epitaph(shown.c).map((l) => <li key={l}>{l}</li>)}
            </ul>
            <p className="mt-3 rounded-lg bg-zinc-900/80 p-2.5 text-xs leading-relaxed text-zinc-400">{CAUSE_BLURB[shown.c.cause]}</p>
            <div className="mt-3 grid grid-cols-2 gap-2 font-mono text-xs">
              <div className="rounded-lg bg-zinc-900 p-2.5"><div className="text-zinc-500">Value at birth</div>{usd(shown.c.birth_fdv)}</div>
              <div className="rounded-lg bg-zinc-900 p-2.5"><div className="text-zinc-500">Peak value</div>{usd(shown.c.peak_fdv)}</div>
            </div>
            <CoingeckoCredit className="mt-2 text-[11px]" />
            {picked ? (
              <div className="mt-4 grid grid-cols-[1fr_auto] gap-2 text-sm">
                <Link href={`/seance?mint=${shown.c.token}`} className="rounded-lg bg-emerald-400 px-3 py-3 text-center font-semibold text-black hover:bg-emerald-300">
                  Open its grave · pay respects
                </Link>
                <a className="rounded-lg border border-zinc-700 px-4 py-3 text-center text-zinc-300 hover:border-zinc-500" target="_blank" rel="noreferrer" href={`https://www.geckoterminal.com/solana/pools/${shown.c.pool}`}>
                  Chart
                </a>
              </div>
            ) : (
              <p className="mt-3 text-[11px] text-zinc-500">Click the stone to open its grave.</p>
            )}
          </div>
        </aside>
      )}

      {/* First-visit guide */}
      {tour != null && (
        <div className="absolute inset-0 z-40 grid items-end bg-black/50 p-3 backdrop-blur-[2px] sm:place-items-center sm:p-4">
          <div className="rise w-full max-w-md justify-self-center rounded-3xl border border-zinc-700 bg-zinc-950/95 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:p-6">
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
              {TOUR.map((_, i) => <span key={i} className={`h-1.5 w-5 rounded-full ${i <= tour ? 'bg-emerald-400' : 'bg-zinc-700'}`} />)}
              <button onClick={endTour} className="ml-auto px-2 py-2 text-sm text-zinc-500 hover:text-zinc-300">Skip</button>
              <button
                onClick={() => (tour < TOUR.length - 1 ? setTour(tour + 1) : (endTour(), random()))}
                className="rounded-lg bg-emerald-400 px-5 py-2.5 text-sm font-semibold text-black hover:bg-emerald-300"
              >
                {tour < TOUR.length - 1 ? 'Next' : 'Show me a grave'}
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="pointer-events-none absolute right-5 hidden text-right font-mono text-[10px] text-zinc-500 sm:block sm:bottom-6">
        <span className="pointer-events-auto">
          <a className="underline hover:text-zinc-300" href={CG_API_URL} target="_blank" rel="noreferrer">{CG_CREDIT}</a></span>
        {data && <span className="hidden xl:inline"> · snapshot {new Date(data.generated_at).toUTCString().slice(5, 22)} UTC</span>}
      </footer>
    </div>
  );
}

function SearchBox({ query, setQuery, results, onPick }: {
  query: string; setQuery: (q: string) => void; results: Grave[]; onPick: (g: Grave) => void;
}) {
  return (
    <>
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Find a dead token by name…"
        enterKeyHint="search"
        className="w-full rounded-xl border border-zinc-700 bg-black/60 px-4 py-2.5 text-base outline-none backdrop-blur placeholder:text-zinc-500 focus:border-emerald-400/60 sm:text-sm"
      />
      {results.length > 0 && (
        <ul className="absolute z-30 mt-1 w-full overflow-hidden rounded-xl border border-zinc-700 bg-zinc-950/95 text-sm shadow-2xl backdrop-blur">
          {results.map((g) => (
            <li key={g.c.pool}>
              <button onClick={() => onPick(g)} className="flex w-full items-center gap-2 px-4 py-3 text-left hover:bg-zinc-800">
                <span className="h-3 w-2 rounded-sm" style={{ background: CAUSE_COLOR[g.c.cause] }} />
                <span className="font-medium text-zinc-100">{g.c.symbol}</span>
                <span className="truncate text-xs text-zinc-500">{g.c.name.split(' / ')[0]}</span>
                <span className="ml-auto shrink-0 text-xs text-zinc-500">{CAUSE_LABEL[g.c.cause]}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {query.trim().length >= 2 && results.length === 0 && (
        <div className="absolute z-30 mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-950/95 px-4 py-3 text-xs text-zinc-500">
          No dead token by that name. It may still be alive: <Link className="text-emerald-300 underline" href="/seance">hold a séance</Link>.
        </div>
      )}
    </>
  );
}
