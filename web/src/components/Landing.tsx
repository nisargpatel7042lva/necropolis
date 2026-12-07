'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { CAUSE_ART, CAUSE_BLURB, CAUSE_COLOR, CAUSE_LABEL, type Cause, type Necropolis } from '@/lib/types';

const CAUSES: Cause[] = ['rug', 'pump_and_dump', 'stillborn', 'slow_bleed', 'vanished'];

function Dial({ value, size = 132 }: { value: number; size?: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / 1400);
      setShown(value * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  const r = size / 2 - 8;
  const c = 2 * Math.PI * r;
  const color = value >= 0.7 ? '#f87171' : value >= 0.4 ? '#fbbf24' : '#6ee7b7';
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#27272a" strokeWidth={8} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={8} strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c * (1 - shown)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      <text x="50%" y="48%" textAnchor="middle" className="fill-zinc-50 font-mono" fontSize={size / 4.2}>{Math.round(shown * 100)}%</text>
      <text x="50%" y="66%" textAnchor="middle" className="fill-zinc-500" fontSize={10} letterSpacing={2}>GHOST SCORE</text>
    </svg>
  );
}

export default function Landing() {
  const router = useRouter();
  const [data, setData] = useState<Necropolis | null>(null);
  const [mint, setMint] = useState('');
  const [demo, setDemo] = useState(0.72);

  useEffect(() => {
    fetch('/necropolis.json').then((r) => r.json()).then(setData).catch(() => {});
  }, []);

  const counts = useMemo(() => {
    const out = {} as Record<Cause, number>;
    CAUSES.forEach((c) => { out[c] = data?.cause_counts?.[c] ?? data?.corpses.filter((x) => x.cause === c).length ?? 0; });
    return out;
  }, [data]);

  // Share of checked tokens already dead at the first (1 hour) check, per launchpad.
  const rates = useMemo(() => {
    if (!data) return [];
    return Object.entries(data.launchpads)
      .map(([dex, p]) => ({ dex, checked: p.at['1h']?.checked ?? 0, dead: p.at['1h']?.dead ?? 0 }))
      .filter((r) => r.checked >= 15)
      .map((r) => ({ ...r, rate: r.dead / r.checked }))
      .sort((a, b) => b.rate - a.rate)
      .slice(0, 7);
  }, [data]);

  const example = data?.living.find((l) => l.dex === 'pump-fun')?.token ?? data?.living[0]?.token;

  function summon(e: FormEvent) {
    e.preventDefault();
    if (mint.trim()) router.push(`/seance?mint=${encodeURIComponent(mint.trim())}`);
  }

  return (
    <main className="bg-[#06080a] text-zinc-200">
      {/* Hero */}
      <section className="relative isolate flex min-h-[100dvh] items-center overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/art/hero.webp" alt="" className="absolute inset-0 -z-20 h-full w-full object-cover object-center" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#06080a] via-[#06080a]/80 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 -z-10 h-40 bg-gradient-to-t from-[#06080a] to-transparent" />

        <nav className="absolute inset-x-0 top-0 flex items-center justify-between p-4 sm:p-6">
          <span className="font-serif text-2xl font-semibold tracking-wide text-zinc-100">Necropolis</span>
          <div className="flex items-center gap-3 text-sm text-zinc-400 sm:gap-5">
            <a href="#how" className="hidden hover:text-zinc-100 sm:inline">How it works</a>
            <Link href="/city" className="hover:text-zinc-100">Graveyard</Link>
            <Link href="/seance" className="rounded-md border border-emerald-400/40 bg-emerald-400/10 px-3 py-1.5 text-emerald-200 hover:bg-emerald-400/20">Séance</Link>
          </div>
        </nav>

        <div className="mx-auto w-full max-w-6xl px-5 py-24 sm:px-6 sm:py-28">
          <div className="max-w-xl">
            <p className="rise font-mono text-xs uppercase tracking-[0.3em] text-emerald-300/80">A graveyard for Solana tokens</p>
            <h1 className="rise mt-4 font-serif text-5xl font-semibold leading-[0.95] text-zinc-50 sm:text-7xl" style={{ animationDelay: '0.1s' }}>
              Before you ape,<br />ask the dead.
            </h1>
            <p className="rise mt-6 text-base leading-relaxed text-zinc-300 sm:text-lg" style={{ animationDelay: '0.2s' }}>
              Thousands of tokens launch on Solana every day, and most are dead within hours. We watch every one from the moment it is born,
              bury the ones that die, and tell you whether the token you are about to buy looks like them.
            </p>

            <form onSubmit={summon} className="rise mt-8 flex max-w-lg flex-col gap-2 sm:flex-row" style={{ animationDelay: '0.3s' }}>
              <input
                value={mint}
                onChange={(e) => setMint(e.target.value)}
                placeholder="Paste a Solana token address"
                spellCheck={false}
                className="flex-1 rounded-md border border-zinc-600 bg-black/60 px-4 py-3 font-mono text-sm outline-none backdrop-blur placeholder:text-zinc-500 focus:border-emerald-400/70"
              />
              <button className="rounded-md bg-emerald-400 px-5 py-3 text-sm font-semibold text-black hover:bg-emerald-300">Ask the dead</button>
            </form>
            <div className="rise mt-3 flex flex-wrap items-center gap-4 text-sm" style={{ animationDelay: '0.4s' }}>
              {example && <Link href={`/seance?mint=${example}`} className="text-zinc-400 underline decoration-zinc-600 underline-offset-4 hover:text-zinc-100">Try a token that launched recently</Link>}
              <Link href="/city" className="text-emerald-300 hover:text-emerald-200">Walk the graveyard in 3D →</Link>
            </div>

            {data && (
              <dl className="rise mt-12 grid max-w-lg grid-cols-3 gap-4 border-t border-zinc-800 pt-6" style={{ animationDelay: '0.5s' }}>
                <div><dt className="text-xs text-zinc-500">Tokens watched</dt><dd className="font-mono text-2xl text-zinc-100">{data.totals.births.toLocaleString()}</dd></div>
                <div><dt className="text-xs text-zinc-500">Already buried</dt><dd className="font-mono text-2xl text-red-300">{data.totals.corpses.toLocaleString()}</dd></div>
                <div><dt className="text-xs text-zinc-500">Still alive</dt><dd className="font-mono text-2xl text-emerald-300">{data.totals.living.toLocaleString()}</dd></div>
              </dl>
            )}
          </div>
        </div>
        <a href="#how" className="drift absolute bottom-6 left-1/2 -translate-x-1/2 text-xs text-zinc-500 hover:text-zinc-300">scroll ↓</a>
      </section>

      {/* How it works */}
      <section id="how" className="mx-auto max-w-6xl px-6 py-24">
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-zinc-500">How it works</p>
        <h2 className="mt-3 font-serif text-4xl font-semibold text-zinc-50 sm:text-5xl">Three steps, all on live data.</h2>
        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {[
            { n: '01', t: 'We watch every birth', b: 'Every minute we pull the newest Solana pools from the CoinGecko API: pump.fun, PumpSwap, Meteora, Raydium and more. Each new token gets a birth certificate: its value, liquidity and who holds it.' },
            { n: '02', t: 'We check back, and bury the dead', b: 'We look at every token again after 1 hour, 6 hours, a day, 3 days and a week. If its money is gone or nobody trades it anymore, it gets a stone in the graveyard, with how it died.' },
            { n: '03', t: 'You ask the dead', b: 'Paste any token. We find the 25 buried and living tokens that looked most like it at birth and show what happened to them. The share that died is its ghost score.' },
          ].map((s) => (
            <div key={s.n} className="group rounded-2xl border border-zinc-800 bg-gradient-to-b from-zinc-900/60 to-transparent p-6 transition hover:border-emerald-400/40">
              <div className="font-mono text-sm text-emerald-300/80">{s.n}</div>
              <h3 className="mt-3 font-serif text-2xl font-semibold text-zinc-100">{s.t}</h3>
              <p className="mt-3 text-sm leading-relaxed text-zinc-400">{s.b}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Causes of death */}
      <section className="mx-auto max-w-6xl px-6 py-16">
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-zinc-500">The causes of death</p>
        <h2 className="mt-3 font-serif text-4xl font-semibold text-zinc-50 sm:text-5xl">Five ways a token dies.</h2>
        <p className="mt-3 max-w-2xl text-zinc-400">Every buried token gets one, worked out from what the CoinGecko data showed at each check. Each card says how we decide it.</p>
        <div className="mt-10 grid grid-cols-2 gap-4 md:grid-cols-5">
          {CAUSES.map((c) => (
            <Link key={c} href="/city" className="group relative block aspect-[3/4] overflow-hidden rounded-2xl border border-zinc-800">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={CAUSE_ART[c]} alt={CAUSE_LABEL[c]} className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-110" />
              <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-4">
                <div className="flex items-baseline justify-between">
                  <h3 className="font-serif text-2xl font-semibold text-zinc-50">{CAUSE_LABEL[c]}</h3>
                  {data && <span className="font-mono text-sm" style={{ color: CAUSE_COLOR[c] }}>{counts[c]}</span>}
                </div>
                <p className="mt-1 max-h-32 overflow-hidden text-xs leading-relaxed text-zinc-300 transition-all duration-500 sm:max-h-0 sm:group-hover:max-h-32">{CAUSE_BLURB[c]}</p>
              </div>
              <div className="absolute inset-x-0 top-0 h-1" style={{ background: CAUSE_COLOR[c] }} />
            </Link>
          ))}
        </div>
      </section>

      {/* Séance preview */}
      <section className="mx-auto max-w-6xl px-6 py-24">
        <div className="grid items-center gap-12 md:grid-cols-2">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.3em] text-zinc-500">The séance</p>
            <h2 className="mt-3 font-serif text-4xl font-semibold text-zinc-50 sm:text-5xl">A gut check in five seconds.</h2>
            <p className="mt-4 text-zinc-400">
              You get a ghost score, the warning signs we found (creator still holds a lot, mint authority not revoked, thin liquidity, more sellers than buyers),
              and the closest relatives of the token, each one linked to its chart.
            </p>
            <p className="mt-4 text-sm text-zinc-500">It tells you what happened to similar tokens. It is not a prediction, and not financial advice.</p>
            <div className="mt-6 flex gap-2">
              {[0.18, 0.52, 0.86].map((v) => (
                <button key={v} onClick={() => setDemo(v)} className={`rounded-md border px-3 py-1.5 text-xs ${demo === v ? 'border-emerald-400/60 text-emerald-200' : 'border-zinc-700 text-zinc-400 hover:text-zinc-200'}`}>
                  {v < 0.4 ? 'Healthy-looking' : v < 0.7 ? 'Mixed' : 'Looks doomed'}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-[0_0_80px_-20px_rgba(110,231,183,0.25)]">
            <div className="flex items-center gap-5">
              <Dial key={demo} value={demo} />
              <div>
                <div className="font-serif text-3xl font-semibold text-zinc-50">$EXAMPLE</div>
                <div className="text-xs text-zinc-500">pump-fun · 2.4 h old</div>
                <p className={`mt-2 font-serif text-lg ${demo >= 0.7 ? 'text-red-300' : demo >= 0.4 ? 'text-amber-300' : 'text-emerald-300'}`}>
                  {demo >= 0.7 ? 'The graveyard knows this one.' : demo >= 0.4 ? 'Many tokens like this are buried here.' : 'Most tokens like this are still alive.'}
                </p>
              </div>
            </div>
            <p className="mt-4 text-sm text-zinc-400">Of the 25 tokens most like this one, {Math.round(demo * 25)} are dead.</p>
            <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-zinc-800">
              {Array.from({ length: 25 }, (_, i) => (
                <span key={i} className="flex-1 border-r border-zinc-950 transition-colors duration-500"
                  style={{ background: i < Math.round(demo * 25) ? CAUSE_COLOR[CAUSES[i % 4]] : '#9ef0c9' }} />
              ))}
            </div>
            <ul className="mt-4 space-y-1 text-sm text-amber-200/90">
              {demo >= 0.4 && <li>⚠ Its creator holds 18% of the supply.</li>}
              {demo >= 0.7 && <li>⚠ Only $900 of liquidity: selling may move the price a lot.</li>}
              {demo < 0.4 && <li className="text-emerald-300/80">✓ No warning signs found.</li>}
            </ul>
            <Link href={example ? `/seance?mint=${example}` : '/seance'} className="mt-6 inline-block rounded-md bg-emerald-400 px-4 py-2 text-sm font-semibold text-black hover:bg-emerald-300">
              Run a real séance →
            </Link>
          </div>
        </div>
      </section>

      {/* Launchpad death rates */}
      {rates.length > 0 && (
        <section className="mx-auto max-w-6xl px-6 py-16">
          <p className="font-mono text-xs uppercase tracking-[0.3em] text-zinc-500">From our data</p>
          <h2 className="mt-3 font-serif text-4xl font-semibold text-zinc-50 sm:text-5xl">Dead within the first hour.</h2>
          <p className="mt-3 max-w-2xl text-zinc-400">Share of tokens already dead at their 1-hour check, by launchpad. Each bar shows dead / checked.</p>
          <div className="mt-10 space-y-3">
            {rates.map((r) => (
              <div key={r.dex} className="group grid grid-cols-[6.5rem_1fr_3rem] items-center gap-3 sm:grid-cols-[9rem_1fr_4rem] sm:gap-4" title={`${r.dead} of ${r.checked} checked tokens were dead after 1 hour`}>
                <span className="truncate font-mono text-sm text-zinc-300">{r.dex}</span>
                <div className="h-7 overflow-hidden rounded bg-zinc-900">
                  <div className="flex h-full items-center rounded bg-gradient-to-r from-red-500/80 to-red-400/60 px-2 text-[11px] text-black/80 transition-all duration-700 group-hover:from-red-400 group-hover:to-red-300"
                    style={{ width: `${Math.max(3, r.rate * 100)}%` }}>
                    <span className="whitespace-nowrap transition sm:opacity-0 sm:group-hover:opacity-100">{r.dead}/{r.checked}</span>
                  </div>
                </div>
                <span className="text-right font-mono text-sm text-zinc-200">{Math.round(r.rate * 100)}%</span>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-zinc-500">Our data is still growing: these numbers move as more 6-hour, 24-hour and 7-day checks come in.</p>
        </section>
      )}

      {/* Solana */}
      <section className="mx-auto max-w-6xl px-6 py-24">
        <div className="grid gap-5 md:grid-cols-2">
          <div className="rounded-2xl border border-zinc-800 p-8">
            <p className="font-mono text-xs uppercase tracking-[0.3em] text-zinc-500">On Solana</p>
            <h3 className="mt-3 font-serif text-4xl font-semibold text-zinc-50">Press F to pay respects.</h3>
            <p className="mt-3 text-sm leading-relaxed text-zinc-400">
              Every grave has a spot on Solana. Leave an F and it is written onchain for the cost of a network fee, so anyone can count a token&apos;s mourners
              without trusting us. Every grave is also a Solana Blink: share it on X and people can hold the séance or pay respects right from the post.
            </p>
            <Link href="/city" className="mt-5 inline-block text-sm text-emerald-300 hover:text-emerald-200">Find a grave to honour →</Link>
          </div>
          <div className="rounded-2xl border border-zinc-800 p-8">
            <p className="font-mono text-xs uppercase tracking-[0.3em] text-zinc-500">Who it is for</p>
            <ul className="mt-4 space-y-4 text-sm text-zinc-300">
              <li><span className="font-serif text-xl text-zinc-100">Traders</span><br /><span className="text-zinc-400">Check a token before you buy it, in five seconds.</span></li>
              <li><span className="font-serif text-xl text-zinc-100">Communities</span><br /><span className="text-zinc-400">Drop a grave link in the chat when someone shills a rug.</span></li>
              <li><span className="font-serif text-xl text-zinc-100">Researchers</span><br /><span className="text-zinc-400">See how fast tokens die, on which launchpad, and how.</span></li>
            </ul>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="relative overflow-hidden border-t border-zinc-900">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/art/hero.webp" alt="" className="absolute inset-0 h-full w-full object-cover opacity-25" />
        <div className="relative mx-auto max-w-6xl px-6 py-24 text-center">
          <h2 className="font-serif text-4xl font-semibold text-zinc-50 sm:text-5xl">The dead are waiting.</h2>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link href="/city" className="rounded-md bg-emerald-400 px-5 py-3 text-sm font-semibold text-black hover:bg-emerald-300">Enter the graveyard</Link>
            <Link href="/seance" className="rounded-md border border-zinc-600 bg-black/50 px-5 py-3 text-sm text-zinc-200 hover:border-zinc-400">Hold a séance</Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-zinc-900 px-6 py-8 text-center text-xs text-zinc-500">
        Data from <a className="underline hover:text-zinc-300" href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">CoinGecko API</a>
        {' '}· Respects recorded on Solana · Not financial advice.
      </footer>
    </main>
  );
}
