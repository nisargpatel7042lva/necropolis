'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { usd } from '@/lib/epitaph';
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

  const blink = res ? `https://dial.to/?action=solana-action:${encodeURIComponent(`${typeof window === 'undefined' ? '' : window.location.origin}/api/actions/grave/${res.subject.mint}`)}&cluster=devnet` : null;

  const v = verdict(res?.ghost_score ?? null);

  return (
    <main className="min-h-dvh bg-[#07090a] px-5 py-8 text-zinc-200">
      <div className="mx-auto max-w-2xl">
        <Link href="/" className="font-mono text-xs text-zinc-500 hover:text-zinc-300">← back to the city</Link>
        <h1 className="mt-4 font-serif text-4xl text-zinc-100">Séance</h1>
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
                  Of the {res.sample.k} tokens in our graveyard most like this one, {res.sample.dead} are dead.
                  We compared against {res.sample.corpus.toLocaleString()} Solana tokens whose fate we have watched.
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
                  <li key={n.pool} className="flex items-center gap-3 p-3 text-sm">
                    <span className="inline-block h-4 w-2.5 rounded-sm" style={{ background: n.dead && n.cause ? CAUSE_COLOR[n.cause] : '#9ef0c9' }} />
                    <a href={`https://www.geckoterminal.com/solana/pools/${n.pool}`} target="_blank" rel="noreferrer" className="font-medium text-zinc-100 hover:underline">{n.symbol}</a>
                    <span className="text-xs text-zinc-500">{n.dex}</span>
                    <span className="ml-auto font-mono text-xs text-zinc-400">{usd(n.birth_fdv)} → peak {usd(n.peak_fdv)}</span>
                    <span className={`w-28 text-right text-xs ${n.dead ? 'text-red-300' : 'text-emerald-300'}`}>
                      {n.dead && n.cause ? `${CAUSE_LABEL[n.cause]} <${n.died_by}` : 'alive'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            {blink && (
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-4 text-sm">
                <span className="text-zinc-300">Pay respects onchain, or share this séance as a Solana Blink.</span>
                <a href={blink} target="_blank" rel="noreferrer" className="ml-auto rounded-md border border-emerald-400/40 bg-emerald-400/10 px-3 py-1.5 text-emerald-200 hover:bg-emerald-400/20">Open the Blink</a>
              </div>
            )}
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
