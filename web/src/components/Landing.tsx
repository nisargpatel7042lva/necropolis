'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import Dial from './Dial';
import Reveal from './Reveal';
import { AlertIcon, ArrowIcon, CheckIcon } from './Icons';
import SiteNav from './SiteNav';
import SurvivalCurve, { type CurveLine } from './SurvivalCurve';
import { CAUSE_ART, CAUSE_BLURB, CAUSE_COLOR, CAUSE_LABEL, dexName, type Cause, type Necropolis } from '@/lib/types';
import { fetchGraveyard } from '@/lib/dataUrl';
import CoingeckoCredit, { CG_API_URL, CG_CREDIT } from './CoingeckoCredit';

const CAUSES: Cause[] = ['rug', 'pump_and_dump', 'stillborn', 'slow_bleed', 'vanished'];

interface Backtest {
  tokens_scored: number;
  base_rate: number;
  models: { seance: { auc: number }; seance_plus: { auc: number } };
  seance_plus: { deciles: { safest_survived: number; riskiest_survived: number; overall_survived: number } };
}
const pc = (x: number) => `${Math.round(x * 100)}%`;

export default function Landing() {
  const router = useRouter();
  const [data, setData] = useState<Necropolis | null>(null);
  const [mint, setMint] = useState('');
  const [demo, setDemo] = useState(0.72);
  const [bt, setBt] = useState<Backtest | null>(null);

  useEffect(() => {
    fetchGraveyard().then(setData).catch(() => {});
    fetch('/backtest.json').then((r) => r.json()).then(setBt).catch(() => {});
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

  // How long launches last: all of them, plus the three busiest launchpads.
  const curves = useMemo(() => {
    const sv = data?.survival;
    if (!data || !sv?.all) return [];
    const colors = ['#9ef0c9', '#7dd3fc', '#f0abfc'];
    const busiest = Object.entries(data.launchpads).sort((a, b) => b[1].births - a[1].births).map(([dex]) => dex)
      .filter((dex) => sv[dex]?.['6h']?.alive != null).slice(0, 3);
    return [
      { label: 'All Solana launches', color: '#e4e4e7', data: sv.all },
      ...busiest.map((dex, i) => ({ label: dexName(dex), color: colors[i], data: sv[dex], dashed: true })),
    ] as CurveLine[];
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
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#06080a] via-[#06080a]/85 to-[#06080a]/30 sm:bg-gradient-to-r sm:from-[#06080a] sm:via-[#06080a]/80 sm:to-transparent" />
        <div className="absolute inset-x-0 bottom-0 -z-10 h-40 bg-gradient-to-t from-[#06080a] to-transparent" />

        <SiteNav overlay />

        <div className="mx-auto w-full max-w-6xl px-5 pb-12 pt-28 sm:px-6 sm:py-28">
          <div className="max-w-xl">
            <p className="rise font-mono text-xs uppercase tracking-[0.3em] text-emerald-300/80">A graveyard for Solana tokens</p>
            <h1 className="rise mt-4 font-serif text-5xl font-semibold leading-[0.95] text-zinc-50 sm:text-7xl" style={{ animationDelay: '0.1s' }}>
              Before you ape,<br />ask the dead.
            </h1>
            <p className="rise mt-6 text-base leading-relaxed text-zinc-300 sm:text-lg" style={{ animationDelay: '0.2s' }}>
              Most Solana tokens are dead within hours. We watch every launch, bury the ones that die, and tell you if the token you are about to buy looks like them.
            </p>

            <form onSubmit={summon} className="rise mt-8 flex max-w-lg flex-col gap-2 sm:flex-row" style={{ animationDelay: '0.3s' }}>
              <input
                value={mint}
                onChange={(e) => setMint(e.target.value)}
                placeholder="Paste a Solana token address"
                spellCheck={false}
                className="min-w-0 flex-1 rounded-xl border border-zinc-600 bg-black/60 px-4 py-3.5 font-mono text-base outline-none sm:text-sm backdrop-blur placeholder:text-zinc-500 focus:border-emerald-400/70"
              />
              <button className="btn btn-primary px-6 py-3.5 text-base sm:text-sm">Ask the dead <ArrowIcon /></button>
            </form>
            <div className="rise mt-4 flex flex-wrap items-center gap-x-5 gap-y-3 text-sm" style={{ animationDelay: '0.4s' }}>
              {example && <Link href={`/seance?mint=${example}`} className="text-zinc-400 underline decoration-zinc-600 underline-offset-4 hover:text-zinc-100">Try a token that launched recently</Link>}
              <Link href="/city" className="inline-flex items-center gap-1.5 text-emerald-300 hover:text-emerald-200">Walk the graveyard in 3D <ArrowIcon /></Link>
            </div>

            {data && (
              <dl className="rise mt-10 grid max-w-lg grid-cols-3 gap-3 border-t border-zinc-800 pt-6 sm:mt-12 sm:gap-4" style={{ animationDelay: '0.5s' }}>
                <div><dt className="text-xs text-zinc-500">Tokens watched</dt><dd className="font-mono text-xl text-zinc-100 sm:text-2xl">{data.totals.births.toLocaleString()}</dd></div>
                <div><dt className="text-xs text-zinc-500">Already buried</dt><dd className="font-mono text-xl text-red-300 sm:text-2xl">{data.totals.corpses.toLocaleString()}</dd></div>
                <div><dt className="text-xs text-zinc-500">Still alive</dt><dd className="font-mono text-xl text-emerald-300 sm:text-2xl">{data.totals.living.toLocaleString()}</dd></div>
              </dl>
            )}
            {bt && (
              <a href="#proof" className="rise mt-4 flex max-w-lg items-start gap-2.5 rounded-xl border border-emerald-400/20 bg-emerald-400/5 px-3.5 py-2.5 text-sm text-zinc-300 transition hover:border-emerald-400/40 hover:bg-emerald-400/10" style={{ animationDelay: '0.55s' }}>
                <CheckIcon className="mt-0.5 shrink-0 text-emerald-300" />
                <span>
                  Backtested on {bt.tokens_scored.toLocaleString()} launches: {pc(bt.seance_plus.deciles.riskiest_survived)} of the ones it scored riskiest survived 6 hours, against {pc(bt.seance_plus.deciles.safest_survived)} of the safest.{' '}
                  <span className="whitespace-nowrap text-emerald-300">See the proof ↓</span>
                </span>
              </a>
            )}
            {data && <CoingeckoCredit className="rise mt-3" />}
          </div>
        </div>
        <a href="#how" className="drift absolute bottom-6 left-1/2 hidden -translate-x-1/2 sm:block text-xs text-zinc-500 hover:text-zinc-300">scroll ↓</a>
      </section>

      {/* How it works */}
      <section id="how" className="mx-auto max-w-6xl scroll-mt-4 px-5 py-16 sm:px-6 sm:py-24">
        <Reveal>
          <p className="eyebrow">How it works</p>
          <h2 className="mt-3 font-serif text-4xl font-semibold text-zinc-50 sm:text-5xl">Three steps, all on live data.</h2>
        </Reveal>
        <div className="mt-8 grid gap-4 sm:mt-12 sm:gap-5 md:grid-cols-3">
          {[
            { n: '01', t: 'We watch every birth', b: 'Every minute we pull the newest Solana pools from the Coingecko API: pump.fun, PumpSwap, Meteora, Raydium and more. Each new token gets a birth certificate: its value, liquidity and who holds it.' },
            { n: '02', t: 'We check back, and bury the dead', b: 'We look at every token again after 1 hour, 6 hours, a day, 3 days and a week. If its money is gone or nobody trades it anymore, it gets a stone in the graveyard, with how it died.' },
            { n: '03', t: 'You ask the dead', b: 'Paste any token. We find the 25 buried and living tokens that looked most like it at birth and show what happened to them. The share that died is its ghost score.' },
          ].map((s, i) => (
            <Reveal key={s.n} delay={i * 90} className="group rounded-2xl border border-zinc-800 bg-gradient-to-b from-zinc-900/60 to-transparent p-6 transition-colors hover:border-emerald-400/40">
              <div className="font-mono text-sm text-emerald-300/80">{s.n}</div>
              <h3 className="mt-3 font-serif text-2xl font-semibold text-zinc-100">{s.t}</h3>
              <p className="mt-3 text-sm leading-relaxed text-zinc-400">{s.b}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Causes of death */}
      <section className="mx-auto max-w-6xl px-5 py-12 sm:px-6 sm:py-16">
        <Reveal>
          <p className="eyebrow">The causes of death</p>
          <h2 className="mt-3 font-serif text-4xl font-semibold text-zinc-50 sm:text-5xl">Five ways a token dies.</h2>
          <p className="mt-3 max-w-2xl text-zinc-400">Every buried token gets one, worked out from what the Coingecko data showed at each check. Each card says how we decide it.</p>
        </Reveal>
        {/* One list for every screen: a row with a thumbnail on phones, a tall card from md up. */}
        <ul className="mt-8 grid gap-3 md:mt-10 md:grid-cols-5 md:gap-4">
          {CAUSES.map((c, i) => (
            <Reveal as="li" key={c} delay={i * 70}>
              <Link href="/city" className="group relative flex gap-4 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 p-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300 md:block md:aspect-[3/4] md:p-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={CAUSE_ART[c]} alt="" className="h-20 w-20 shrink-0 rounded-xl object-cover md:absolute md:inset-0 md:h-full md:w-full md:rounded-none md:transition md:duration-700 md:group-hover:scale-110" />
                <div className="absolute inset-0 hidden bg-gradient-to-t from-black via-black/40 to-transparent md:block" />
                <div className="absolute inset-y-0 left-0 w-[3px] md:inset-x-0 md:bottom-auto md:h-1 md:w-auto" style={{ background: CAUSE_COLOR[c] }} />
                <div className="min-w-0 md:absolute md:inset-x-0 md:bottom-0 md:p-4">
                  <div className="flex items-baseline gap-2 md:justify-between">
                    <h3 className="font-serif text-xl font-semibold leading-tight text-zinc-50 md:text-2xl">{CAUSE_LABEL[c]}</h3>
                    {data && <span className="font-mono text-xs md:text-sm" style={{ color: CAUSE_COLOR[c] }}>{counts[c].toLocaleString()}</span>}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-400 md:max-h-0 md:overflow-hidden md:text-zinc-300 md:transition-all md:duration-500 md:group-hover:max-h-32 md:group-focus-visible:max-h-32">{CAUSE_BLURB[c]}</p>
                </div>
              </Link>
            </Reveal>
          ))}
        </ul>
        {data && <CoingeckoCredit className="mt-4" prefix="Counts from our crawl of every Solana launch. " />}
      </section>

      {/* Séance preview */}
      <section className="mx-auto max-w-6xl px-5 py-16 sm:px-6 sm:py-24">
        <div className="grid items-center gap-8 md:grid-cols-2 md:gap-12">
          <Reveal>
            <p className="eyebrow">The séance</p>
            <h2 className="mt-3 font-serif text-4xl font-semibold text-zinc-50 sm:text-5xl">A gut check in five seconds.</h2>
            <p className="mt-4 text-zinc-400">
              You get a ghost score, the warning signs we found (creator still holds a lot, mint authority not revoked, thin liquidity, more sellers than buyers),
              and the closest relatives of the token, each one linked to its chart.
            </p>
            <p className="mt-4 text-sm text-zinc-500">It tells you what happened to similar tokens. It is not a prediction, and not financial advice.</p>
            <div className="mt-6 flex flex-wrap gap-2">
              {[0.18, 0.52, 0.86].map((v) => (
                <button key={v} onClick={() => setDemo(v)} aria-pressed={demo === v} className={`btn px-3.5 py-2 ${demo === v ? 'border border-emerald-400/60 bg-emerald-400/10 text-emerald-100' : 'btn-secondary text-zinc-400'}`}>
                  {v < 0.4 ? 'Healthy-looking' : v < 0.7 ? 'Mixed' : 'Looks doomed'}
                </button>
              ))}
            </div>
          </Reveal>

          <Reveal delay={120} className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 shadow-[0_0_80px_-20px_rgba(110,231,183,0.25)] sm:p-6">
            <div className="flex items-center gap-4 sm:gap-5">
              <Dial key={demo} value={demo} className="h-24 w-24 sm:h-32 sm:w-32" />
              <div>
                <div className="font-serif text-2xl font-semibold text-zinc-50 sm:text-3xl">$EXAMPLE</div>
                <div className="text-xs text-zinc-500">pump-fun · 2.4 h old</div>
                <p className={`mt-2 font-serif text-base leading-snug sm:text-lg ${demo >= 0.7 ? 'text-red-300' : demo >= 0.4 ? 'text-amber-300' : 'text-emerald-300'}`}>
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
              {demo >= 0.4 && <li className="flex items-start gap-2"><AlertIcon className="mt-0.5 shrink-0 text-amber-300" /> Its creator holds 18% of the supply.</li>}
              {demo >= 0.7 && <li className="flex items-start gap-2"><AlertIcon className="mt-0.5 shrink-0 text-amber-300" /> Only $900 of liquidity: selling may move the price a lot.</li>}
              {demo < 0.4 && <li className="flex items-start gap-2 text-emerald-300/80"><CheckIcon className="mt-0.5 shrink-0" /> No warning signs found.</li>}
            </ul>
            <Link href={example ? `/seance?mint=${example}` : '/seance'} className="btn btn-primary mt-6 w-full sm:w-auto">
              Run a real séance <ArrowIcon />
            </Link>
          </Reveal>
        </div>
      </section>

      {/* Proof: the backtest */}
      {bt && (
        <section id="proof" className="mx-auto max-w-6xl scroll-mt-4 px-5 py-12 sm:px-6 sm:py-16">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            <Reveal className="lg:col-span-5">
              <p className="eyebrow">Does the score work?</p>
              <h2 className="mt-3 font-serif text-4xl font-semibold text-zinc-50 sm:text-5xl">Tested on the past, not on promises.</h2>
              <p className="mt-4 text-zinc-400">
                We replayed the séance on {bt.tokens_scored.toLocaleString()} launches, scoring each one with only what was known the minute it was born, then checked who was alive 6 hours later.
              </p>
              <p className="mt-3 text-sm text-zinc-500">
                It is a filter, not an oracle: {pc(bt.base_rate)} of launches die anyway, so even a low score is not a green light.{' '}
                <a href="https://github.com/nisargpatel7042lva/necropolis/blob/main/docs/backtest.md" target="_blank" rel="noreferrer" className="text-zinc-300 underline decoration-zinc-600 underline-offset-2 hover:text-white">Method and caveats</a>
              </p>
            </Reveal>
            <Reveal className="card p-5 sm:p-6 lg:col-span-7" delay={80}>
              <h3 className="text-sm text-zinc-400">Still alive 6 hours later</h3>
              <div className="mt-4 space-y-4">
                {([
                  ['Scored safest (lowest tenth)', bt.seance_plus.deciles.safest_survived, '#9ef0c9'],
                  ['Every launch', bt.seance_plus.deciles.overall_survived, '#a1a1aa'],
                  ['Scored riskiest (highest tenth)', bt.seance_plus.deciles.riskiest_survived, '#f87171'],
                ] as const).map(([label, val, color]) => (
                  <div key={label}>
                    <div className="flex justify-between text-sm"><span className="text-zinc-300">{label}</span><span className="font-mono text-zinc-100">{pc(val)}</span></div>
                    <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-zinc-900">
                      <div className="h-full rounded-full" style={{ width: `${Math.max(2, (val * 100) / 0.35)}%`, background: color }} />
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-5 border-t border-zinc-900 pt-4 text-sm text-zinc-400">
                Ranking power (AUC): <span className="font-mono text-zinc-100">{bt.models.seance_plus.auc.toFixed(2)}</span>, against <span className="font-mono text-zinc-300">{bt.models.seance.auc.toFixed(2)}</span> from launch value and launchpad alone. 0.5 is a coin flip.
              </p>
            </Reveal>
          </div>
        </section>
      )}

      {/* Launchpad death rates */}
      {rates.length > 0 && (
        <section className="mx-auto max-w-6xl px-5 py-12 sm:px-6 sm:py-16">
          <Reveal>
            <p className="eyebrow">From our data</p>
            <h2 className="mt-3 font-serif text-4xl font-semibold text-zinc-50 sm:text-5xl">Dead within the first hour.</h2>
            <p className="mt-3 max-w-2xl text-zinc-400">Share of tokens already dead at their 1-hour check, by launchpad. Each bar shows dead / checked.</p>
          </Reveal>
          <div className="mt-10 space-y-3">
            {rates.map((r, i) => (
              <Reveal key={r.dex} delay={i * 50} className="group grid grid-cols-[6.5rem_1fr_3rem] items-center gap-3 sm:grid-cols-[9rem_1fr_4rem] sm:gap-4" title={`${r.dead} of ${r.checked} checked tokens were dead after 1 hour`}>
                <span className="truncate text-sm text-zinc-300">{dexName(r.dex)}</span>
                <div className="h-7 overflow-hidden rounded bg-zinc-900">
                  <div className="flex h-full items-center rounded bg-gradient-to-r from-red-500/80 to-red-400/60 px-2 text-[11px] text-black/80 transition-all duration-700 group-hover:from-red-400 group-hover:to-red-300"
                    style={{ width: `${Math.max(3, r.rate * 100)}%` }}>
                    <span className="whitespace-nowrap transition sm:opacity-0 sm:group-hover:opacity-100">{r.dead}/{r.checked}</span>
                  </div>
                </div>
                <span className="text-right font-mono text-sm text-zinc-200">{Math.round(r.rate * 100)}%</span>
              </Reveal>
            ))}
          </div>
          <CoingeckoCredit className="mt-4" prefix="Our data is still growing: these numbers move as more 6-hour, 24-hour and 7-day checks come in. " />
        </section>
      )}

      {/* Survival curve */}
      {curves.length > 0 && (
        <section className="mx-auto max-w-6xl px-5 py-12 sm:px-6 sm:py-16">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            <Reveal className="lg:col-span-4">
              <p className="eyebrow">How long they last</p>
              <h2 className="mt-3 font-serif text-4xl font-semibold text-zinc-50 sm:text-5xl">The six-hour cliff.</h2>
              <p className="mt-3 text-zinc-400">
                Share of launches still trading at each age.
                {curves[0].data['1h'].alive != null && curves[0].data['6h'].alive != null && (
                  <> Over half make it through the first hour ({Math.round(curves[0].data['1h'].alive * 100)}%). By six hours only {(curves[0].data['6h'].alive * 100).toFixed(0)}% are left, and the few that pass six hours mostly keep going.</>
                )}
              </p>
              <p className="mt-3 text-sm text-zinc-500">That is why the séance asks about the first six hours: it is where the dying happens.</p>
            </Reveal>
            <Reveal className="card p-5 sm:p-6 lg:col-span-8" delay={80}>
              <SurvivalCurve lines={curves} />
              <CoingeckoCredit className="mt-3" prefix="Counted from every launch we checked at that age. Points with fewer than 30 tokens are left out. " />
            </Reveal>
          </div>
        </section>
      )}

      {/* Solana */}
      <section className="mx-auto max-w-6xl px-5 py-16 sm:px-6 sm:py-24">
        <div className="grid gap-4 sm:gap-5 md:grid-cols-2">
          <Reveal className="rounded-2xl border border-zinc-800 p-6 sm:p-8">
            <p className="eyebrow">On Solana</p>
            <h3 className="mt-3 font-serif text-3xl font-semibold text-zinc-50 sm:text-4xl">Press F to pay respects.</h3>
            <p className="mt-3 text-sm leading-relaxed text-zinc-400">
              Every grave has a spot on Solana. Leave an F and it is written onchain for the cost of a network fee, so anyone can count a token&apos;s mourners
              without trusting us. Every grave is also a Solana Blink: share it on X and people can hold the séance or pay respects right from the post.
            </p>
            <Link href="/city" className="mt-5 inline-flex items-center gap-1.5 text-sm text-emerald-300 hover:text-emerald-200">Find a grave to honour <ArrowIcon /></Link>
          </Reveal>
          <Reveal delay={100} className="rounded-2xl border border-zinc-800 p-6 sm:p-8">
            <p className="eyebrow">Who it is for</p>
            <ul className="mt-4 space-y-4 text-sm text-zinc-300">
              <li><span className="font-serif text-xl text-zinc-100">Traders</span><br /><span className="text-zinc-400">Check a token before you buy it, in five seconds.</span></li>
              <li><span className="font-serif text-xl text-zinc-100">Communities</span><br /><span className="text-zinc-400">Drop a grave link in the chat when someone shills a rug.</span></li>
              <li><span className="font-serif text-xl text-zinc-100">Researchers</span><br /><span className="text-zinc-400">See how fast tokens die, on which launchpad, and how.</span></li>
            </ul>
          </Reveal>
        </div>
      </section>

      {/* Final CTA */}
      <section className="relative overflow-hidden border-t border-zinc-900">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/art/hero.webp" alt="" className="absolute inset-0 h-full w-full object-cover opacity-25" />
        <div className="relative mx-auto max-w-6xl px-5 py-16 text-center sm:px-6 sm:py-24">
          <Reveal>
            <h2 className="font-serif text-4xl font-semibold text-zinc-50 sm:text-5xl">The dead are waiting.</h2>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Link href="/city" className="btn btn-primary">Enter the graveyard</Link>
              <Link href="/seance" className="btn btn-secondary">Hold a séance</Link>
            </div>
          </Reveal>
        </div>
      </section>

      <footer className="border-t border-zinc-900 px-6 pb-[max(2rem,env(safe-area-inset-bottom))] pt-8 text-center text-xs leading-relaxed text-zinc-500">
        <a className="underline hover:text-zinc-300" href={CG_API_URL} target="_blank" rel="noreferrer">{CG_CREDIT}</a>
        {' '}· Respects recorded on Solana · Not financial advice.
      </footer>
    </main>
  );
}
