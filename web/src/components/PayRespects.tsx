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

function WalletChoice({ wallet, onAccount }: { wallet: UiWallet; onAccount: (a: UiWalletAccount, w: UiWallet) => void }) {
  const [connecting, connect] = useConnect(wallet);
  const [error, setError] = useState<string | null>(null);
  return (
    <button
      disabled={connecting}
      onClick={async () => {
        setError(null);
        try {
          const accounts = await connect();
          if (accounts[0]) onAccount(accounts[0], wallet);
        } catch (e) {
          setError((e as Error).message);
        }
      }}
      title={error ?? undefined}
      className="flex items-center gap-2 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-sm hover:border-zinc-500 disabled:opacity-50"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {wallet.icon && <img src={wallet.icon} alt="" className="h-4 w-4" />}
      {connecting ? 'Connecting…' : wallet.name}
      {error && <span className="text-red-400">!</span>}
    </button>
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
        className="rounded-md bg-emerald-500/90 px-4 py-2 text-sm font-medium text-black disabled:opacity-60"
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
  const { mobile, here, origin } = useClientInfo();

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
    <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-5">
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
        ) : wallets.length ? (
          <>
            <span className="text-sm text-zinc-400">Connect:</span>
            {wallets.map((w) => <WalletChoice key={w.name} wallet={w} onAccount={(account, wallet) => setPicked({ account, wallet })} />)}
          </>
        ) : mobile ? (
          // Phone browsers have no wallet extension: reopen this page inside the wallet app's browser.
          <div className="flex flex-col gap-2">
            <span className="text-sm text-zinc-400">On your phone? Open this page in your wallet app to pay respects:</span>
            <div className="flex gap-2">
              <a className="rounded-md bg-[#ab9ff2] px-3 py-2 text-sm font-medium text-black" href={`https://phantom.app/ul/browse/${encodeURIComponent(here)}?ref=${encodeURIComponent(origin)}`}>Open in Phantom</a>
              <a className="rounded-md bg-[#fc7227] px-3 py-2 text-sm font-medium text-black" href={`https://solflare.com/ul/v1/browse/${encodeURIComponent(here)}?ref=${encodeURIComponent(origin)}`}>Open in Solflare</a>
            </div>
          </div>
        ) : (
          <span className="text-sm text-zinc-400">
            No Solana wallet found in this browser. Install <a className="underline" href="https://phantom.com" target="_blank" rel="noreferrer">Phantom</a> or <a className="underline" href="https://solflare.com" target="_blank" rel="noreferrer">Solflare</a> to pay respects.
          </span>
        )}
        <button onClick={copyBlink} className="ml-auto text-xs text-zinc-500 hover:text-zinc-300" title="Solana Action URL for any blink client">
          {copied ? 'Copied' : mobile ? 'Share this grave' : 'Copy Blink URL'}
        </button>
      </div>

      {paid && (
        <p className="mt-3 text-sm text-emerald-300">
          {paid.message}{' '}
          <a className="underline" href={explorer(paid.sig)} target="_blank" rel="noreferrer">See it onchain</a>
        </p>
      )}
    </div>
  );
}
