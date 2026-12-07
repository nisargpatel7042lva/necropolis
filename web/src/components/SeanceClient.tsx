'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { usd } from '@/lib/epitaph';
import PayRespects from './PayRespects';
import { CAUSE_COLOR, CAUSE_LABEL, type Cause } from '@/lib/types';

interface Neighbour {
  symbol: string; name: string; dex: string; pool: string; born: string;
  birth_fdv: number | null; peak_fdv: number; dead: boolean; cause: Cause | null; died_by: string | null;
}
interface Result {
  subject: {
    mint: string; name: string; symbol: string; image: string | null; dex: string; pool: string;
    age_hours: number; fdv_usd: number | null; reserve_usd: number | null; vol_h24: number | null;
    buys_h24: number; sells_h24: number; holders: number | null;
  };
  ghost_score: number | null;
  basis: 'launch' | 'now_vs_launch';
  sample: { k: number; dead: number; corpus: number };
  neighbours: Neighbour[];
  flags: string[];
  corpus_updated: string;
}

function verdict(g: number | null) {
  if (g == null) return { text: 'Not enough ghosts yet to judge.', tone: 'text-zinc-300' };
  if (g >= 0.7) return { text: 'The graveyard knows this one.', tone: 'text-red-300' };
  if (g >= 0.4) return { text: 'Many tokens like this are buried here.', tone: 'text-amber-300' };
  return { text: 'Most tokens like this are still alive.', tone: 'text-emerald-300' };
}

const age = (h: number) => (h < 1 ? `${Math.round(h * 60)} min` : h < 48 ? `${h.toFixed(1)} h` : `${Math.round(h / 24)} days`);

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

  function summon(e: FormEvent) {
    e.preventDefault();
    const m = mint.trim();
    window.history.replaceState(null, '', `/seance?mint=${encodeURIComponent(m)}`);
    run(m);
  }

  // Arriving from a shared /grave/<mint> link: summon straight away.
  useEffect(() => {
    // Fetching on mount from the URL is the point of a shared link.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (initialMint) run(initialMint);
  }, [initialMint]);


  const v = verdict(res?.ghost_score ?? null);

  return (
    <main className="min-h-dvh bg-[#07090a] px-4 py-6 text-zinc-200 sm:px-5 sm:py-8">
      <div className="mx-auto max-w-2xl">
        <div className="flex gap-4 font-mono text-xs text-zinc-500"><Link href="/" className="hover:text-zinc-300">← Necropolis</Link><Link href="/city" className="hover:text-zinc-300">The graveyard</Link></div>
        <h1 className="mt-4 font-serif text-5xl font-semibold text-zinc-50">Séance</h1>
        <p className="mt-2 text-zinc-400">
          Paste a Solana token address. We find the tokens in our graveyard that looked most like it, and tell you what happened to them.
        </p>

        <form onSubmit={summon} className="mt-6 flex gap-2">
          <input
            value={mint}
            onChange={(e) => setMint(e.target.value)}
            placeholder="Token mint address"
            spellCheck={false}
            className="flex-1 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 font-mono text-sm outline-none focus:border-emerald-400/60"
          />
          <button disabled={busy || !mint.trim()} className="rounded-md bg-emerald-500/90 px-4 py-2 text-sm font-medium text-black disabled:opacity-40">
            {busy ? 'Summoning…' : 'Summon'}
          </button>
        </form>

        {err && <p className="mt-4 rounded-md bg-red-500/10 p-3 text-sm text-red-300">{err}</p>}

        {res && (
          <section className="mt-8 space-y-6">
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-5">
              <div className="flex items-center gap-3">
                {res.subject.image && <img src={res.subject.image} alt="" className="h-10 w-10 rounded-full" />}
                <div>
                  <div className="font-serif text-2xl text-zinc-100">{res.subject.symbol}</div>
                  <div className="text-xs text-zinc-500">{res.subject.name} · {res.subject.dex} · {age(res.subject.age_hours)} old</div>
                </div>
                {res.ghost_score != null && (
                  <div className="ml-auto text-right">
                    <div className="font-mono text-4xl text-zinc-100">{Math.round(res.ghost_score * 100)}%</div>
                    <div className="text-[11px] uppercase tracking-widest text-zinc-500">ghost score</div>
                  </div>
                )}
              </div>
              <p className={`mt-4 font-serif text-lg ${v.tone}`}>{v.text}</p>
              {res.ghost_score != null && (
                <p className="mt-1 text-sm text-zinc-400">
                  Of the {res.sample.k} tokens in our graveyard most like this one, {res.sample.dead} were dead within 6 hours of launch.
                  We compared against {res.sample.corpus.toLocaleString()} Solana tokens whose fate we have watched,
                  matching on value, launchpad and how the first trades went.
                  {res.basis === 'now_vs_launch' && (
                    <span className="mt-1 block text-zinc-500">
                      This token is {res.subject.age_hours < 48 ? `${Math.round(res.subject.age_hours)} hours` : `${Math.round(res.subject.age_hours / 24)} days`} old,
                      so we compare its trading today with other tokens&apos; first hour. The score is sharpest for tokens under an hour old.
                    </span>
                  )}
                </p>
              )}
              <div className="mt-4 grid grid-cols-3 gap-2 font-mono text-xs">
                <div className="rounded bg-zinc-900 p-2"><div className="text-zinc-500">Value (FDV)</div>{usd(res.subject.fdv_usd)}</div>
                <div className="rounded bg-zinc-900 p-2"><div className="text-zinc-500">Liquidity</div>{usd(res.subject.reserve_usd)}</div>
                <div className="rounded bg-zinc-900 p-2"><div className="text-zinc-500">24h buys / sells</div>{res.subject.buys_h24} / {res.subject.sells_h24}</div>
              </div>
              {res.flags.length > 0 && (
                <ul className="mt-4 space-y-1 text-sm text-amber-200/90">
                  {res.flags.map((f) => <li key={f}>⚠ {f}</li>)}
                </ul>
              )}
            </div>

            <div>
              <h2 className="font-serif text-xl text-zinc-100">Its closest relatives</h2>
              <ul className="mt-3 divide-y divide-zinc-800 rounded-xl border border-zinc-800">
                {res.neighbours.map((n) => (
                  <li key={n.pool} className="flex flex-wrap items-center gap-x-3 gap-y-1 p-3 text-sm">
                    <span className="inline-block h-4 w-2.5 rounded-sm" style={{ background: n.dead && n.cause ? CAUSE_COLOR[n.cause] : '#9ef0c9' }} />
                    <a href={`https://www.geckoterminal.com/solana/pools/${n.pool}`} target="_blank" rel="noreferrer" className="font-medium text-zinc-100 hover:underline">{n.symbol}</a>
                    <span className="text-xs text-zinc-500">{n.dex}</span>
                    <span className="order-last w-full pl-5 font-mono text-xs text-zinc-500 sm:order-none sm:ml-auto sm:w-auto sm:pl-0 sm:text-zinc-400">{usd(n.birth_fdv)} → peak {usd(n.peak_fdv)}</span>
                    <span className={`ml-auto text-right text-xs sm:ml-0 sm:w-28 ${n.dead ? 'text-red-300' : 'text-emerald-300'}`}>
                      {n.dead && n.cause ? `${CAUSE_LABEL[n.cause]} <${n.died_by}` : n.died_by ? `alive at 6h, died <${n.died_by}` : 'alive at 6h'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <PayRespects key={res.subject.mint} mint={res.subject.mint} symbol={res.subject.symbol} />
            <p className="text-xs text-zinc-500">
              This is what happened to similar tokens, not a prediction or financial advice.{' '}
              Data from <a href="https://www.coingecko.com/en/api" className="underline" target="_blank" rel="noreferrer">CoinGecko API</a>.
            </p>
          </section>
        )}
      </div>
    </main>
  );
}
