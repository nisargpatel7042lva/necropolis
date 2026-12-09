'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { usd } from '@/lib/epitaph';
import Dial from './Dial';
import PayRespects from './PayRespects';
import Reveal from './Reveal';
import ShareBar from './ShareBar';
import SiteNav from './SiteNav';
import { AlertIcon, ArrowIcon, ExternalIcon } from './Icons';
import { CAUSE_COLOR, CAUSE_LABEL, dexName, type Cause, type Necropolis } from '@/lib/types';
import { fetchGraveyard } from '@/lib/dataUrl';
import CoingeckoCredit, { CG_API_URL, CG_CREDIT } from './CoingeckoCredit';

interface Neighbour {
  symbol: string; name: string; dex: string; pool: string; born: string;
  birth_fdv: number | null; peak_fdv: number; dead: boolean; cause: Cause | null; died_by: string | null;
}
interface Result {
  subject: {
    mint: string; name: string; symbol: string; image: string | null; dex: string; pool: string;
    age_hours: number; fdv_usd: number | null; reserve_usd: number | null; vol_h24: number | null;
    buys_h24: number; sells_h24: number; holders: number | null; coingecko_id: string | null;
  };
  ghost_score: number | null;
  basis: 'launch' | 'now_vs_launch';
  sample: { k: number; dead: number; corpus: number };
  neighbours: Neighbour[];
  flags: string[];
  corpus_updated: string;
}
interface Backtest {
  tokens_scored: number;
  seance_plus: { deciles: { safest_survived: number; riskiest_survived: number; overall_survived: number } };
}

const ALIVE = '#9ef0c9';
const CAUSES: Cause[] = ['rug', 'pump_and_dump', 'stillborn', 'slow_bleed', 'vanished'];

function verdict(g: number | null) {
  if (g == null) return { text: 'Not enough ghosts yet to judge.', tone: 'text-zinc-300' };
  if (g >= 0.7) return { text: 'The graveyard knows this one.', tone: 'text-red-300' };
  if (g >= 0.4) return { text: 'Many tokens like this are buried here.', tone: 'text-amber-300' };
  return { text: 'Most tokens like this are still alive.', tone: 'text-emerald-300' };
}

const age = (h: number) => (h < 1 ? `${Math.round(h * 60)} min` : h < 48 ? `${h.toFixed(1)} h` : `${Math.round(h / 24)} days`);
const pct = (x: number) => `${Math.round(x * 100)}%`;

export default function SeanceClient({ initialMint }: { initialMint: string }) {
  const [mint, setMint] = useState(initialMint);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function run(m: string) {
    setBusy(true); setErr(null); setRes(null);
    try {
      const r = await fetch(`/api/seance?mint=${encodeURIComponent(m.trim())}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
      setRes(j);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function summonMint(m: string) {
    setMint(m);
    window.history.replaceState(null, '', `/seance?mint=${encodeURIComponent(m)}`);
    run(m);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function summon(e: FormEvent) {
    e.preventDefault();
    if (mint.trim()) summonMint(mint.trim());
  }

  // Arriving from a shared /grave/<mint> link: summon straight away.
  useEffect(() => {
    // Fetching on mount from the URL is the point of a shared link.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (initialMint) run(initialMint);
  }, [initialMint]);

  return (
    <main className="min-h-dvh bg-[#06080a] text-zinc-200">
      <SiteNav active="seance" />
      <div className="mx-auto max-w-6xl px-4 pb-[max(3rem,env(safe-area-inset-bottom))] sm:px-6">
        {/* Heading and form side by side on wide screens */}
        <header className="grid gap-5 border-b border-zinc-900 pb-8 pt-4 sm:pt-8 lg:grid-cols-12 lg:items-end lg:gap-10 lg:pb-10">
          <div className="lg:col-span-5">
            <p className="eyebrow rise">Séance</p>
            <h1 className="rise mt-3 font-display text-3xl font-semibold leading-tight text-zinc-50 sm:text-[2.5rem] lg:text-[2.2rem] xl:text-[2.5rem]" style={{ animationDelay: '60ms' }}>
              Ask the dead about a token.
            </h1>
            <p className="rise mt-3 text-sm leading-relaxed text-zinc-400 sm:text-base" style={{ animationDelay: '120ms' }}>
              Paste a Solana token address. We find the 25 tokens in our graveyard that looked most like it and show what happened to them.
            </p>
          </div>
          <form onSubmit={summon} className="rise lg:col-span-7" style={{ animationDelay: '180ms' }}>
            <label htmlFor="mint" className="mb-2 block text-xs text-zinc-500">Token address (mint)</label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="mint"
                value={mint}
                onChange={(e) => setMint(e.target.value)}
                placeholder="e.g. 7d5V3qjW…pump"
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                enterKeyHint="go"
                className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-900/80 px-4 py-3.5 font-mono text-base outline-none transition placeholder:text-zinc-600 focus:border-emerald-400/70 focus:ring-4 focus:ring-emerald-400/10 sm:text-sm"
              />
              <button disabled={busy || !mint.trim()} className="btn btn-primary px-7 py-3.5 text-base sm:text-sm">
                {busy ? 'Summoning…' : <>Summon <ArrowIcon /></>}
              </button>
            </div>
            <p className="mt-2 text-xs text-zinc-500">Copy it from pump.fun, your wallet, or any chart site: the long string of letters and numbers.</p>
          </form>
        </header>

        {err && (
          <p className="mt-6 flex items-start gap-2 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-200">
            <AlertIcon className="mt-0.5 shrink-0" /> {err}
          </p>
        )}
        {busy && <Loading />}
        {res && <ResultView res={res} />}
        {!res && !busy && <Start onPick={summonMint} />}
      </div>
    </main>
  );
}

function Loading() {
  return (
    <div className="mt-8 grid animate-pulse gap-6 lg:grid-cols-12" aria-busy="true" aria-label="Summoning">
      <div className="card p-6 lg:col-span-5">
        <div className="flex items-center gap-3"><div className="h-10 w-10 rounded-full bg-zinc-800" /><div className="h-6 w-32 rounded bg-zinc-800" /></div>
        <div className="mt-6 flex items-center gap-5"><div className="h-28 w-28 rounded-full border-8 border-zinc-800" /><div className="h-5 flex-1 rounded bg-zinc-900" /></div>
        <p className="mt-6 font-serif text-lg italic text-zinc-500">Calling on the dead…</p>
      </div>
      <div className="card h-80 lg:col-span-7" />
    </div>
  );
}

// The token's live chart, embedded from GeckoTerminal (Coingecko's onchain site, a TradingView chart).
// The embed carries its own "Powered by GeckoTerminal" credit, as the attribution guide asks.
// It loads in the visitor's browser, so it costs none of our API calls.
function PriceChart({ s }: { s: Result['subject'] }) {
  const resolution = s.age_hours < 6 ? '1m' : s.age_hours < 72 ? '15m' : '1h';
  const embed = `https://www.geckoterminal.com/solana/pools/${s.pool}?embed=1&info=0&swaps=0&light_chart=0&grayscale=0&resolution=${resolution}`;
  const more = s.coingecko_id
    ? { href: `https://www.coingecko.com/en/coins/${s.coingecko_id}`, label: 'Full details on Coingecko' }
    : { href: `https://www.geckoterminal.com/solana/pools/${s.pool}`, label: 'Full details on GeckoTerminal' };
  return (
    <Reveal className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-900 px-5 py-4 sm:px-6">
        <div>
          <h2 className="font-serif text-xl text-zinc-100">Price chart</h2>
          <p className="mt-0.5 text-xs text-zinc-500">${s.symbol} on {dexName(s.dex)} · live</p>
        </div>
        <a className="btn btn-secondary px-3.5 py-2 text-xs" href={more.href} target="_blank" rel="noreferrer">
          {more.label} <ExternalIcon />
        </a>
      </div>
      <iframe
        src={embed}
        title={`${s.symbol} price chart from GeckoTerminal`}
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
        className="block h-[320px] w-full bg-[#0b0e10] sm:h-[400px]"
      />
    </Reveal>
  );
}

function ResultView({ res }: { res: Result }) {
  const v = verdict(res.ghost_score);
  const s = res.subject;
  const [showAll, setShowAll] = useState(false);
  const listed = showAll ? res.neighbours : res.neighbours.slice(0, 8);
  const fates = useMemo(() => {
    const counts = new Map<Cause | 'alive', number>();
    for (const n of res.neighbours) {
      const key = n.dead && n.cause ? n.cause : 'alive';
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, [res.neighbours]);
  // Dead first, grouped by cause, so the strip reads as a proportion.
  const strip = useMemo(
    () => [...res.neighbours].sort((a, b) => Number(b.dead) - Number(a.dead) || (a.cause ?? '').localeCompare(b.cause ?? '')),
    [res.neighbours],
  );
  const origin = typeof window === 'undefined' ? 'https://solana-necropolis.vercel.app' : window.location.origin;
  const shareUrl = `${origin}/grave/${s.mint}`;
  const shareText = res.ghost_score == null
    ? `I held a séance for $${s.symbol} on Necropolis.`
    : `$${s.symbol} has a ${pct(res.ghost_score)} ghost score: ${res.sample.dead} of its ${res.sample.k} closest lookalikes died within 6 hours. Ask the dead before you ape.`;

  return (
    <section className="mt-8 grid gap-6 lg:grid-cols-12 lg:items-start">
      {/* Left: the verdict, sharing and respects. Sticks while the evidence scrolls. */}
      <div className="space-y-4 lg:sticky lg:top-6 lg:col-span-5">
        <Reveal className="card p-5 sm:p-6">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {s.image && <img src={s.image} alt="" className="h-11 w-11 shrink-0 rounded-full ring-1 ring-zinc-800" />}
            <div className="min-w-0">
              <div className="truncate font-display text-2xl font-semibold text-zinc-50">{s.symbol}</div>
              <div className="truncate text-xs text-zinc-500">{s.name} · {dexName(s.dex)} · {age(s.age_hours)} old</div>
            </div>
          </div>
          <div className="mt-5 flex items-center gap-5">
            {res.ghost_score != null && <Dial value={res.ghost_score} className="h-28 w-28 sm:h-32 sm:w-32" />}
            <div>
              <p className={`font-serif text-2xl leading-snug ${v.tone}`}>{v.text}</p>
              {res.ghost_score != null && (
                <p className="mt-2 text-sm text-zinc-400">
                  <span className="font-mono text-zinc-200">{res.sample.dead}</span> of its <span className="font-mono text-zinc-200">{res.sample.k}</span> closest lookalikes died within 6 hours.
                </p>
              )}
            </div>
          </div>

          <dl className="mt-5 grid grid-cols-2 gap-2 text-sm">
            {[
              ['Value', usd(s.fdv_usd)],
              ['Liquidity', usd(s.reserve_usd)],
              ['Buys / sells 24h', `${s.buys_h24.toLocaleString()} / ${s.sells_h24.toLocaleString()}`],
              ['Holders', s.holders != null ? s.holders.toLocaleString() : 'n/a'],
            ].map(([k, val]) => (
              <div key={k} className="rounded-lg bg-zinc-900/70 px-3 py-2.5">
                <dt className="text-[11px] text-zinc-500">{k}</dt>
                <dd className="mt-0.5 font-mono text-zinc-100">{val}</dd>
              </div>
            ))}
          </dl>

          {res.flags.length > 0 && (
            <ul className="mt-4 space-y-2">
              {res.flags.map((f) => (
                <li key={f} className="flex items-start gap-2 rounded-lg border border-amber-400/15 bg-amber-400/5 px-3 py-2 text-sm text-amber-100/90">
                  <AlertIcon className="mt-0.5 shrink-0 text-amber-300" /> {f}
                </li>
              ))}
            </ul>
          )}
          {res.basis === 'now_vs_launch' && (
            <p className="mt-4 text-xs leading-relaxed text-zinc-500">
              This token is {age(s.age_hours)} old, so we compare its trading today with other tokens&apos; first hour. The score is sharpest for tokens under an hour old.
            </p>
          )}
          <CoingeckoCredit className="mt-4" />
        </Reveal>

        <Reveal className="card p-5 sm:p-6" delay={80}>
          <h2 className="font-serif text-xl text-zinc-100">Warn a friend</h2>
          <p className="mt-1 text-sm text-zinc-400">The link opens this séance, and on X it unfolds into a card people can act on.</p>
          <div className="mt-4"><ShareBar url={shareUrl} text={shareText} title={`Séance: ${s.symbol}`} /></div>
        </Reveal>

        <Reveal delay={140}>
          <PayRespects key={s.mint} mint={s.mint} symbol={s.symbol} />
        </Reveal>
      </div>

      {/* Right: the evidence */}
      <div className="space-y-4 lg:col-span-7">
        <PriceChart s={s} />

        <Reveal className="card p-5 sm:p-6">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-serif text-xl text-zinc-100">How its lookalikes ended</h2>
            <span className="font-mono text-xs text-zinc-500">of {res.sample.corpus.toLocaleString()} watched</span>
          </div>
          <div className="mt-4 flex h-14 items-end gap-[3px]" role="img" aria-label={`${res.sample.dead} of ${res.sample.k} dead`}>
            {strip.map((n, i) => (
              <span
                key={n.pool}
                title={`${n.symbol}: ${n.dead && n.cause ? CAUSE_LABEL[n.cause] : 'alive at 6h'}`}
                className="fill-in flex-1 rounded-sm"
                style={{ height: n.dead ? '100%' : '45%', background: n.dead && n.cause ? CAUSE_COLOR[n.cause] : ALIVE, opacity: n.dead ? 1 : 0.55, animationDelay: `${i * 25}ms` }}
              />
            ))}
          </div>
          <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs">
            {[...CAUSES, 'alive' as const].filter((c) => fates.get(c)).map((c) => (
              <li key={c} className="flex items-center gap-1.5 text-zinc-400">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ background: c === 'alive' ? ALIVE : CAUSE_COLOR[c] }} />
                {c === 'alive' ? 'Alive at 6h' : CAUSE_LABEL[c]}
                <span className="font-mono text-zinc-200">{fates.get(c)}</span>
              </li>
            ))}
          </ul>
        </Reveal>

        <Reveal className="card overflow-hidden" delay={60}>
          <div className="flex items-baseline justify-between border-b border-zinc-900 px-5 py-4 sm:px-6">
            <h2 className="font-serif text-xl text-zinc-100">Its closest relatives</h2>
            <span className="hidden text-xs text-zinc-500 sm:inline">value at birth → peak</span>
          </div>
          <ul className="divide-y divide-zinc-900">
            {listed.map((n) => (
              <li key={n.pool}>
                <a
                  href={`https://www.geckoterminal.com/solana/pools/${n.pool}`}
                  target="_blank"
                  rel="noreferrer"
                  className="group grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-0.5 px-5 py-3 transition hover:bg-zinc-900/60 sm:grid-cols-[auto_1fr_auto_8.5rem] sm:px-6"
                >
                  <span className="row-span-2 h-8 w-1.5 rounded-full sm:row-span-1" style={{ background: n.dead && n.cause ? CAUSE_COLOR[n.cause] : ALIVE }} />
                  <span className="min-w-0 truncate">
                    <span className="font-medium text-zinc-100 group-hover:underline">{n.symbol}</span>
                    <span className="ml-2 text-xs text-zinc-500">{dexName(n.dex)}</span>
                  </span>
                  <span className={`text-right text-xs sm:order-last ${n.dead ? 'text-red-300' : 'text-emerald-300'}`}>
                    {n.dead && n.cause ? `${CAUSE_LABEL[n.cause]}, <${n.died_by}` : n.died_by ? `died <${n.died_by}` : 'alive at 6h'}
                  </span>
                  <span className="col-span-2 font-mono text-xs text-zinc-500 sm:col-span-1 sm:text-right sm:text-zinc-400">
                    {usd(n.birth_fdv)} → {usd(n.peak_fdv)}
                  </span>
                </a>
              </li>
            ))}
          </ul>
          {res.neighbours.length > 8 && (
            <div className="border-t border-zinc-900 px-5 py-3 sm:px-6">
              <button type="button" className="btn btn-ghost -mx-3 text-sm" onClick={() => setShowAll((x) => !x)} aria-expanded={showAll}>
                {showAll ? 'Show fewer' : `Show all ${res.neighbours.length}`}
              </button>
            </div>
          )}
        </Reveal>

        <p className="px-1 text-xs leading-relaxed text-zinc-500">
          This is what happened to similar tokens, not a prediction or financial advice. Matched on value, launchpad and how the first trades went.
          <a href={CG_API_URL} className="underline hover:text-zinc-300" target="_blank" rel="noreferrer">{CG_CREDIT}</a>.
        </p>
      </div>
    </section>
  );
}

// Before any séance: recent tokens to try, and how well the score has held up.
function Start({ onPick }: { onPick: (mint: string) => void }) {
  const [recent, setRecent] = useState<Necropolis['living'] | null>(null);
  const [bt, setBt] = useState<Backtest | null>(null);
  const [now, setNow] = useState(0);
  useEffect(() => {
    fetchGraveyard().then((d: Necropolis) => {
      setNow(Date.now());
      setRecent([...d.living].sort((a, b) => Date.parse(b.born) - Date.parse(a.born)).slice(0, 6));
    }).catch(() => setRecent([]));
    fetch('/backtest.json').then((r) => r.json()).then(setBt).catch(() => {});
  }, []);
  const hoursAgo = (iso: string) => age((now - Date.parse(iso)) / 3600e3);

  return (
    <section className="mt-8 grid gap-6 lg:grid-cols-12">
      <Reveal className="card overflow-hidden lg:col-span-7">
        <div className="border-b border-zinc-900 px-5 py-4 sm:px-6">
          <h2 className="font-serif text-xl text-zinc-100">Try one that was just born</h2>
          <p className="mt-1 text-sm text-zinc-500">The newest tokens in our data. Pick one to hold its séance.</p>
        </div>
        <ul className="divide-y divide-zinc-900">
          {(recent ?? Array.from({ length: 6 }, () => null)).map((t, i) => (
            <li key={t?.token ?? i}>
              {t ? (
                <button
                  type="button"
                  onClick={() => onPick(t.token)}
                  className="group grid w-full grid-cols-[1fr_auto_auto] items-center gap-3 px-5 py-3.5 text-left transition hover:bg-zinc-900/60 focus-visible:bg-zinc-900/60 focus-visible:outline-none sm:px-6"
                >
                  <span className="min-w-0 truncate">
                    <span className="font-medium text-zinc-100">{t.symbol}</span>
                    <span className="ml-2 text-xs text-zinc-500">{dexName(t.dex)}</span>
                  </span>
                  <span className="font-mono text-xs text-zinc-500">{hoursAgo(t.born)} ago</span>
                  <ArrowIcon className="text-zinc-600 transition group-hover:translate-x-0.5 group-hover:text-emerald-300" />
                </button>
              ) : (
                <div className="flex animate-pulse items-center gap-3 px-5 py-4 sm:px-6"><div className="h-4 w-24 rounded bg-zinc-800" /><div className="ml-auto h-3 w-12 rounded bg-zinc-900" /></div>
              )}
            </li>
          ))}
        </ul>
        <CoingeckoCredit className="border-t border-zinc-900 px-5 py-3 sm:px-6" />
      </Reveal>

      <div className="space-y-6 lg:col-span-5">
        {bt && (
          <Reveal className="card p-5 sm:p-6" delay={80}>
            <h2 className="font-serif text-xl text-zinc-100">Does the score work?</h2>
            <p className="mt-1 text-sm text-zinc-400">
              We replayed it on {bt.tokens_scored.toLocaleString()} past launches, scoring each one with only what was known at its birth. How many were still alive 6 hours later:
            </p>
            <div className="mt-5 space-y-3">
              {[
                ['Lowest-scored tenth', bt.seance_plus.deciles.safest_survived, ALIVE],
                ['All launches', bt.seance_plus.deciles.overall_survived, '#a1a1aa'],
                ['Highest-scored tenth', bt.seance_plus.deciles.riskiest_survived, '#f87171'],
              ].map(([label, val, color]) => (
                <div key={label as string}>
                  <div className="flex justify-between text-xs"><span className="text-zinc-400">{label}</span><span className="font-mono text-zinc-100">{pct(val as number)} alive</span></div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-zinc-900">
                    <div className="h-full rounded-full" style={{ width: `${Math.max(2, (val as number) * 100 / 0.35)}%`, background: color as string }} />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs text-zinc-500">Most new tokens die fast, so even a low score is not a green light.</p>
          </Reveal>
        )}
        <Reveal className="card p-5 sm:p-6" delay={140}>
          <h2 className="font-serif text-xl text-zinc-100">What you get</h2>
          <ul className="mt-3 space-y-2.5 text-sm text-zinc-400">
            <li><span className="text-zinc-200">A ghost score:</span> the share of its 25 closest lookalikes that died within 6 hours.</li>
            <li><span className="text-zinc-200">Warning signs:</span> creator holdings, mint authority, thin liquidity, more sellers than buyers.</li>
            <li><span className="text-zinc-200">The evidence:</span> every lookalike, how it died, and a link to its chart.</li>
          </ul>
        </Reveal>
      </div>
    </section>
  );
}
