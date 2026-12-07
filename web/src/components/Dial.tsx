'use client';

import { useEffect, useState } from 'react';

// The ghost score as a ring that fills up. Sized by CSS so it can shrink on phones.
export default function Dial({ value, className = 'h-28 w-28 sm:h-32 sm:w-32' }: { value: number; className?: string }) {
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
  const size = 132;
  const r = size / 2 - 8;
  const c = 2 * Math.PI * r;
  const color = value >= 0.7 ? '#f87171' : value >= 0.4 ? '#fbbf24' : '#6ee7b7';
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className={`shrink-0 ${className}`} role="img" aria-label={`Ghost score ${Math.round(value * 100)}%`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#27272a" strokeWidth={8} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={8} strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c * (1 - shown)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      <text x="50%" y="48%" textAnchor="middle" className="fill-zinc-50 font-mono" fontSize={size / 4.2}>{Math.round(shown * 100)}%</text>
      <text x="50%" y="66%" textAnchor="middle" className="fill-zinc-500" fontSize={10} letterSpacing={2}>GHOST SCORE</text>
    </svg>
  );
}
