import type { Survival } from '@/lib/types';

const AGES = ['born', '1h', '6h', '24h', '72h', '7d'] as const;

export interface CurveLine { label: string; color: string; data: Survival; dashed?: boolean }

// Share of launches still alive at each age, one line per group. Ages are evenly spaced
// (not to scale) because the interesting part, the first six hours, would vanish on a
// time axis. Points with too few tokens behind them are left off.
export default function SurvivalCurve({ lines, className = '' }: { lines: CurveLine[]; className?: string }) {
  const W = 600, H = 230, L = 44, R = 16, T = 14, B = 30;
  const x = (i: number) => L + (i * (W - L - R)) / (AGES.length - 1);
  const y = (p: number) => T + (1 - p) * (H - T - B);
  const series = lines.map((ln) => ({
    ...ln,
    pts: [{ i: 0, p: 1 }, ...AGES.slice(1).map((a, k) => ({ i: k + 1, p: ln.data[a as Exclude<typeof a, 'born'>]?.alive ?? null }))]
      .filter((pt): pt is { i: number; p: number } => pt.p != null),
  }));
  const summary = series.map((s) => `${s.label}: ${s.pts.slice(1).map((pt) => `${Math.round(pt.p * 100)}% alive at ${AGES[pt.i]}`).join(', ')}`).join('. ');

  return (
    <figure className={className}>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={summary}>
        {[0, 0.25, 0.5, 0.75, 1].map((p) => (
          <g key={p}>
            <line x1={L} x2={W - R} y1={y(p)} y2={y(p)} stroke="#27272a" strokeDasharray={p === 0 ? undefined : '2 4'} />
            <text x={L - 8} y={y(p) + 4} textAnchor="end" fontSize="11" fill="#71717a">{p * 100}%</text>
          </g>
        ))}
        {AGES.map((a, i) => (
          <text key={a} x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="#71717a">{a}</text>
        ))}
        {series.map((s) => (
          <g key={s.label}>
            <polyline
              points={s.pts.map((pt) => `${x(pt.i)},${y(pt.p)}`).join(' ')}
              fill="none" stroke={s.color} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round"
              strokeDasharray={s.dashed ? '5 5' : undefined}
            />
            {s.pts.slice(1).map((pt) => (
              <circle key={pt.i} cx={x(pt.i)} cy={y(pt.p)} r={3.5} fill="#06080a" stroke={s.color} strokeWidth={2} />
            ))}
          </g>
        ))}
        {/* Label each point of the first line: the numbers people quote */}
        {series[0]?.pts.slice(1).map((pt) => (
          <text key={pt.i} x={x(pt.i)} y={y(pt.p) - 10} textAnchor="middle" fontSize="12" fontWeight="600" fill="#e4e4e7">
            {pt.p < 0.1 ? (pt.p * 100).toFixed(1) : Math.round(pt.p * 100)}%
          </text>
        ))}
      </svg>
      <figcaption className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-400">
        {series.map((s) => (
          <span key={s.label} className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 rounded" style={{ background: s.color }} /> {s.label}
          </span>
        ))}
        <span className="text-zinc-600">Ages not to scale</span>
      </figcaption>
    </figure>
  );
}
