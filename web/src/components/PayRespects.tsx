'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { useConnect, useDisconnect, useWallets, type UiWallet, type UiWalletAccount } from '@wallet-standard/react';
import { useSignTransaction } from '@solana/react';
import { getBase64Decoder, getBase64Encoder } from '@solana/kit';

// Pays respects through our own Solana Actions API, so the site works as its
// own blink client: POST the action, have the wallet sign it, send it to our
// cluster from the server and wait for confirmation, then call the action's
// callback. The wallet only signs, so its network setting can't misroute it.

const CLUSTER = process.env.NEXT_PUBLIC_SOLANA_CLUSTER === 'mainnet-beta' ? 'mainnet-beta' : 'devnet';
const CHAIN = CLUSTER === 'mainnet-beta' ? 'solana:mainnet' : 'solana:devnet';
const explorer = (sig: string) => `https://explorer.solana.com/tx/${sig}${CLUSTER === 'devnet' ? '?cluster=devnet' : ''}`;

// Read after mount: whether this is a phone, and the page URL for wallet deep links.
const noop = () => () => {};
function useClientInfo() {
  const mobile = useSyncExternalStore(noop, () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent), () => false);
  const here = useSyncExternalStore(noop, () => window.location.href, () => '');
  const origin = useSyncExternalStore(noop, () => window.location.origin, () => '');
  return { mobile, here, origin };
}

const canPay = (w: UiWallet) =>
  w.features.includes('standard:connect') && w.features.includes('solana:signTransaction');

// Android Chrome: register the Solana Mobile Wallet Adapter, so "Connect wallet"
// opens whichever wallet app is on the phone. It registers nothing on desktop
// or iOS (where MWA does not run), so those keep the wallets the browser has.
const MWA_NAME = 'Mobile Wallet Adapter';
let mwaRegistered = false;
function useMobileWalletAdapter() {
  useEffect(() => {
    if (mwaRegistered) return;
    mwaRegistered = true;
    import('@solana-mobile/wallet-standard-mobile').then((m) => m.registerMwa({
      appIdentity: { name: 'Necropolis', uri: window.location.origin, icon: '/necropolis-icon.png' },
      authorizationCache: m.createDefaultAuthorizationCache(),
      chains: [CHAIN],
      chainSelector: m.createDefaultChainSelector(),
      onWalletNotFound: m.createDefaultWalletNotFoundHandler(),
    })).catch(() => { mwaRegistered = false; });
  }, []);
}

type OnAccount = (a: UiWalletAccount, w: UiWallet) => void;

// One wallet in the picker. Each needs its own component: useConnect is per wallet.
function WalletRow({ wallet, onAccount }: { wallet: UiWallet; onAccount: OnAccount }) {
  const [connecting, connect] = useConnect(wallet);
  const [error, setError] = useState<string | null>(null);
  const mwa = wallet.name === MWA_NAME;
  return (
    <li>
      <button
        disabled={connecting}
        onClick={async () => {
          setError(null);
          try {
            const accounts = await connect();
            if (accounts[0]) onAccount(accounts[0], wallet);
          } catch (e) {
            const msg = (e as Error).message ?? String(e);
            setError(/reject|cancel|denied/i.test(msg) ? 'Cancelled in the wallet.' : msg);
          }
        }}
        className="flex w-full items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/70 px-4 py-3.5 text-left hover:border-emerald-400/50 disabled:opacity-60"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {wallet.icon ? <img src={wallet.icon} alt="" className="h-8 w-8 rounded-lg" /> : <span className="h-8 w-8 rounded-lg bg-zinc-800" />}
        <span className="min-w-0">
          <span className="block text-sm font-medium text-zinc-100">{mwa ? 'Wallet app on this phone' : wallet.name}</span>
          <span className="block text-xs text-zinc-500">{connecting ? 'Waiting for your wallet…' : mwa ? 'Phantom, Solflare, Seed Vault and more' : 'Detected in this browser'}</span>
        </span>
        <span className="ml-auto text-zinc-600">›</span>
      </button>
      {error && <p className="mt-1 px-1 text-xs text-red-300">{error}</p>}
    </li>
  );
}

function WalletPicker({ wallets, mobile, here, origin, onAccount, onClose }: {
  wallets: UiWallet[]; mobile: boolean; here: string; origin: string; onAccount: OnAccount; onClose: () => void;
}) {
  // The phone's own wallet first; then the rest by name.
  const sorted = [...wallets].sort((a, b) => (a.name === MWA_NAME ? -1 : b.name === MWA_NAME ? 1 : a.name.localeCompare(b.name)));
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 grid items-end bg-black/60 backdrop-blur-sm sm:place-items-center" onClick={onClose} role="dialog" aria-modal="true" aria-label="Connect a wallet">
      <div className="rise w-full rounded-t-3xl border border-zinc-700 bg-zinc-950 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:max-w-sm sm:rounded-3xl" style={{ animationDuration: '0.25s' }} onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-zinc-700 sm:hidden" />
        <div className="flex items-center justify-between">
          <h3 className="font-serif text-2xl font-semibold text-zinc-50">Connect a wallet</h3>
          <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full text-zinc-400 hover:bg-white/10" aria-label="Close">✕</button>
        </div>
        {sorted.length > 0 ? (
          <ul className="mt-4 space-y-2">
            {sorted.map((w) => <WalletRow key={w.name} wallet={w} onAccount={(a, wl) => { onAccount(a, wl); onClose(); }} />)}
          </ul>
        ) : mobile ? (
          // iPhone, or a browser without wallet support: reopen the page inside a wallet app.
          <div className="mt-4 space-y-2">
            <p className="text-sm text-zinc-400">No wallet in this browser. Open this page in your wallet app instead:</p>
            {[
              ['Phantom', `https://phantom.app/ul/browse/${encodeURIComponent(here)}?ref=${encodeURIComponent(origin)}`],
              ['Solflare', `https://solflare.com/ul/v1/browse/${encodeURIComponent(here)}?ref=${encodeURIComponent(origin)}`],
            ].map(([name, href]) => (
              <a key={name} href={href} className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/70 px-4 py-3.5 hover:border-emerald-400/50">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-400/10 font-serif text-lg text-emerald-200">{name[0]}</span>
                <span className="text-sm font-medium text-zinc-100">Open in {name}</span>
                <span className="ml-auto text-zinc-600">›</span>
              </a>
            ))}
          </div>
        ) : (
          <p className="mt-4 text-sm leading-relaxed text-zinc-400">
            No Solana wallet found in this browser. Install <a className="text-emerald-300 underline" href="https://phantom.com" target="_blank" rel="noreferrer">Phantom</a> or{' '}
            <a className="text-emerald-300 underline" href="https://solflare.com" target="_blank" rel="noreferrer">Solflare</a>, then reload this page.
          </p>
        )}
        <p className="mt-4 text-center text-[11px] text-zinc-500">We only ask your wallet to sign. Nothing moves without your approval.</p>
      </div>
    </div>
  );
}

// When the phone's wallet adapter is the only choice, skip the picker: one tap opens the wallet.
function DirectConnect({ wallet, onAccount }: { wallet: UiWallet; onAccount: OnAccount }) {
  const [connecting, connect] = useConnect(wallet);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-1">
      <button
        disabled={connecting}
        onClick={async () => {
          setError(null);
          try { const a = await connect(); if (a[0]) onAccount(a[0], wallet); } catch (e) {
            const msg = (e as Error).message ?? String(e);
            setError(/reject|cancel|denied/i.test(msg) ? 'Cancelled in the wallet.' : msg);
          }
        }}
        className="rounded-xl bg-emerald-400 px-5 py-3 text-sm font-semibold text-black hover:bg-emerald-300 disabled:opacity-60"
      >
        {connecting ? 'Opening your wallet…' : 'Connect wallet'}
      </button>
      {error && <span className="text-xs text-red-300">{error}</span>}
    </div>
  );
}

function Disconnect({ wallet, onDone }: { wallet: UiWallet; onDone: () => void }) {
  const [, disconnect] = useDisconnect(wallet);
  return (
    <button className="text-xs text-zinc-500 hover:text-zinc-300" onClick={async () => { try { await disconnect(); } finally { onDone(); } }}>
      Disconnect
    </button>
  );
}

type Stage = 'idle' | 'building' | 'signing' | 'confirming' | 'done' | 'error';

function PayButton({ account, mint, symbol, onPaid }: {
  account: UiWalletAccount; mint: string; symbol: string; onPaid: (sig: string, message: string) => void;
}) {
  const sign = useSignTransaction(account, CHAIN);
  const [stage, setStage] = useState<Stage>('idle');
  const [error, setError] = useState<string | null>(null);

  async function pay() {
    setError(null);
    try {
      setStage('building');
      const r = await fetch(`/api/actions/grave/${mint}/respects?symbol=${encodeURIComponent(symbol)}`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ account: account.address }),
      });
      const action = await r.json();
      if (!r.ok || !action.transaction) throw new Error(action.message ?? `HTTP ${r.status}`);

      setStage('signing');
      const { signedTransaction } = await sign({ transaction: new Uint8Array(getBase64Encoder().encode(action.transaction)) });

      setStage('confirming');
      const sent = await fetch('/api/send', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ transaction: getBase64Decoder().decode(signedTransaction) }),
      });
      const result = await sent.json();
      if (!sent.ok || !result.signature) throw new Error(result.error ?? `HTTP ${sent.status}`);
      const sig: string = result.signature;

      const next = await fetch(action.links.next.href, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ account: account.address, signature: sig }),
      }).then((x) => x.json()).catch(() => null);
      setStage('done');
      onPaid(sig, next?.title ?? 'F. Respects paid.');
    } catch (e) {
      setStage('error');
      const msg = (e as Error).message ?? String(e);
      setError(/reject|cancel|denied/i.test(msg) ? 'You cancelled in your wallet.' : msg);
    }
  }

  const label: Record<Stage, string> = {
    idle: 'Pay respects (F)', building: 'Preparing…', signing: 'Approve in your wallet…',
    confirming: 'Writing it onchain…', done: 'F. Paid', error: 'Try again',
  };
  return (
    <div className="flex flex-col items-start gap-1">
      <button
        onClick={pay}
        disabled={stage === 'building' || stage === 'signing' || stage === 'confirming' || stage === 'done'}
        className="rounded-xl bg-emerald-400 px-5 py-3 text-sm font-semibold text-black hover:bg-emerald-300 disabled:opacity-60"
      >
        {label[stage]}
      </button>
      {error && <span className="text-xs text-red-300">{error}</span>}
    </div>
  );
}

export default function PayRespects({ mint, symbol }: { mint: string; symbol: string }) {
  const wallets = useWallets().filter(canPay);
  const [picked, setPicked] = useState<{ account: UiWalletAccount; wallet: UiWallet } | null>(null);
  const [count, setCount] = useState<number | null>(null);
  const [paid, setPaid] = useState<{ sig: string; message: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [picking, setPicking] = useState(false);
  const { mobile, here, origin } = useClientInfo();
  useMobileWalletAdapter();

  const refresh = useCallback(async () => {
    const r = await fetch(`/api/respects?mint=${mint}`).then((x) => x.json()).catch(() => null);
    if (r && typeof r.count === 'number') setCount(r.count);
    return r?.count as number | undefined;
  }, [mint]);

  useEffect(() => {
    let live = true;
    fetch(`/api/respects?mint=${mint}`)
      .then((x) => x.json())
      .then((r) => { if (live && typeof r?.count === 'number') setCount(r.count); })
      .catch(() => {});
    return () => { live = false; };
  }, [mint]);

  async function onPaid(sig: string, message: string) {
    setPaid({ sig, message });
    const before = count ?? 0;
    // The count is read from the chain; give the transaction a few seconds to confirm.
    for (let i = 0; i < 10; i++) {
      const n = await refresh();
      if (n != null && n > before) break;
      await new Promise((r) => setTimeout(r, 2000));
    }
  }

  async function copyBlink() {
    const blink = `solana-action:${window.location.origin}/api/actions/grave/${mint}`;
    // Phones: use the native share sheet so the grave can go straight to X or Telegram.
    if (mobile && navigator.share) {
      await navigator.share({ title: `${symbol} · Necropolis`, text: `The séance for ${symbol}`, url: `${window.location.origin}/grave/${mint}` }).catch(() => {});
      return;
    }
    await navigator.clipboard.writeText(blink);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 sm:p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-serif text-xl text-zinc-100">Pay respects</h2>
        <span className="font-mono text-xs text-zinc-400">
          {count == null ? '…' : `${count} F${count === 1 ? '' : "'s"} onchain`}
        </span>
      </div>
      <p className="mt-1 text-sm text-zinc-400">
        Leave an F for {symbol} on Solana. It costs only the network fee, and anyone can count the respects on the chain.
        {CLUSTER === 'devnet' && ' This runs on Solana devnet, so your wallet needs a little devnet SOL for the fee (free at faucet.solana.com).'}
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {picked ? (
          <>
            <PayButton account={picked.account} mint={mint} symbol={symbol} onPaid={onPaid} />
            <span className="ml-2 font-mono text-xs text-zinc-500">{picked.account.address.slice(0, 4)}…{picked.account.address.slice(-4)}</span>
            {picked.wallet.features.includes('standard:disconnect')
              ? <Disconnect wallet={picked.wallet} onDone={() => setPicked(null)} />
              : <button className="text-xs text-zinc-500 hover:text-zinc-300" onClick={() => setPicked(null)}>Disconnect</button>}
          </>
        ) : wallets.length === 1 && wallets[0].name === MWA_NAME ? (
          <DirectConnect wallet={wallets[0]} onAccount={(account, wallet) => setPicked({ account, wallet })} />
        ) : (
          <button onClick={() => setPicking(true)} className="rounded-xl bg-emerald-400 px-5 py-3 text-sm font-semibold text-black hover:bg-emerald-300">
            Connect wallet
          </button>
        )}
        <button onClick={copyBlink} className="ml-auto px-1 py-2 text-xs text-zinc-500 hover:text-zinc-300" title="Solana Action URL for any blink client">
          {copied ? 'Copied' : mobile ? 'Share this grave' : 'Copy Blink URL'}
        </button>
      </div>

      {picking && (
        <WalletPicker wallets={wallets} mobile={mobile} here={here} origin={origin}
          onAccount={(account, wallet) => setPicked({ account, wallet })} onClose={() => setPicking(false)} />
      )}

      {paid && (
        <p className="mt-3 text-sm text-emerald-300">
          {paid.message}{' '}
          <a className="underline" href={explorer(paid.sig)} target="_blank" rel="noreferrer">See it onchain</a>
        </p>
      )}
    </div>
  );
}
