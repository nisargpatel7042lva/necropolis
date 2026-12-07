'use client';

import { useEffect, useState } from 'react';
import { CheckIcon, LinkIcon, ShareIcon, TelegramLogo, XLogo } from './Icons';

function useCopy() {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(t);
  }, [copied]);
  async function copy(text: string) {
    try { await navigator.clipboard.writeText(text); setCopied(true); } catch { /* clipboard blocked: the link is still on screen */ }
  }
  return { copied, copy };
}

function useCanShare() {
  const [can, setCan] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- feature detection must wait for the browser
  useEffect(() => setCan(typeof navigator !== 'undefined' && typeof navigator.share === 'function'), []);
  return can;
}

// Share a link four ways: the phone's own share sheet, X, Telegram, or a copied link.
export default function ShareBar({ url, text, title = 'Necropolis' }: { url: string; text: string; title?: string }) {
  const canShare = useCanShare();
  const { copied, copy } = useCopy();
  const x = `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
  const tg = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
  return (
    <div className="flex flex-wrap gap-2">
      {canShare && (
        <button type="button" className="btn btn-primary" onClick={() => navigator.share({ title, text, url }).catch(() => {})}>
          <ShareIcon /> Share
        </button>
      )}
      <a className={`btn ${canShare ? 'btn-secondary' : 'btn-primary'}`} href={x} target="_blank" rel="noreferrer">
        <XLogo /> Post on X
      </a>
      <a className="btn btn-secondary" href={tg} target="_blank" rel="noreferrer">
        <TelegramLogo /> Telegram
      </a>
      <button type="button" className="btn btn-secondary" onClick={() => copy(url)} aria-live="polite">
        {copied ? <><CheckIcon className="text-emerald-300" /> Copied</> : <><LinkIcon /> Copy link</>}
      </button>
    </div>
  );
}

// One icon button for the top bar: the share sheet where there is one, else copy the page link.
export function ShareButton() {
  const canShare = useCanShare();
  const { copied, copy } = useCopy();
  function share() {
    const url = window.location.href;
    if (canShare) navigator.share({ title: document.title, url }).catch(() => {});
    else copy(url);
  }
  return (
    <button type="button" onClick={share} className="btn btn-ghost px-2 sm:px-3" aria-label={canShare ? 'Share this page' : 'Copy link to this page'} title={canShare ? 'Share' : 'Copy link'}>
      {copied ? <CheckIcon className="text-emerald-300" /> : <ShareIcon />}
      <span className="hidden sm:inline">{copied ? 'Copied' : 'Share'}</span>
    </button>
  );
}
