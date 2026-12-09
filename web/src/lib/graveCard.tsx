import 'server-only';
import { ImageResponse } from 'next/og';
import { BONE, Mark, NIGHT, SOUL } from '@/components/Mark';
import { shareArt } from './shareArt';

const SIZE = { width: 800, height: 800 };

// Text cut into the stone: a light edge below, a dark edge above.
const CARVE = '0 1px 0 rgba(255,255,255,0.10), 0 -1px 1px rgba(0,0,0,0.85)';

// The blink image: the token's name carved into a headstone in a misty graveyard,
// with its ghost score. Background art generated with Figma AI.
export async function graveCard(opts: { symbol?: string; pct?: number | null; line?: string; dead?: number; k?: number }) {
  const { symbol, pct, line, dead, k } = opts;
  const { fonts, art } = await shareArt();
  const bg = await art('grave-card.jpg');
  const tone = pct == null ? '#a1a1aa' : pct >= 70 ? '#f87171' : pct >= 40 ? '#fbbf24' : SOUL;
  const verdict = pct == null ? null : pct >= 70 ? 'Lookalikes mostly dead' : pct >= 40 ? 'Mixed fates' : 'Lookalikes mostly alive';
  const n = symbol?.length ?? 0;
  const symbolSize = n <= 6 ? 58 : n <= 9 ? 46 : n <= 13 ? 34 : 26;
  const R = 46;
  const C = 2 * Math.PI * R;

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', position: 'relative', background: NIGHT, fontFamily: 'Cinzel' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={bg} width={800} height={800} alt="" style={{ position: 'absolute', top: 0, left: 0, width: 800, height: 800 }} />
        <div style={{ position: 'absolute', top: 0, left: 0, width: 800, height: 800, display: 'flex', background: 'linear-gradient(180deg, rgba(6,8,10,0.85) 0%, rgba(6,8,10,0) 16%, rgba(6,8,10,0) 80%, rgba(6,8,10,0.92) 100%)' }} />

        <div style={{ position: 'absolute', top: 32, left: 38, right: 38, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Mark width={22} />
            <div style={{ fontSize: 21, fontWeight: 600, letterSpacing: 1.3, color: BONE }}>Necropolis</div>
          </div>
          <div style={{ fontFamily: 'Geist Mono', fontSize: 12, letterSpacing: 3.6, color: '#a8a49a' }}>A SÉANCE</div>
        </div>

        <div style={{ position: 'absolute', top: 205, left: 253, width: 296, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
          <div style={{ fontSize: 15, fontWeight: 600, letterSpacing: 6, color: '#b9b3a3', textShadow: CARVE }}>{symbol ? 'HERE MAY LIE' : 'SÉANCE'}</div>
          <div style={{ marginTop: 10, maxWidth: 296, fontSize: symbol ? symbolSize : 34, fontWeight: 700, lineHeight: 1.05, color: '#e9e3d2', textShadow: CARVE, display: 'flex', justifyContent: 'center' }}>{symbol ?? '?'}</div>
          <div style={{ marginTop: 12, width: 130, height: 2, display: 'flex', background: 'linear-gradient(90deg, rgba(233,227,210,0), rgba(233,227,210,0.45), rgba(233,227,210,0))' }} />
          {verdict && (
            <div style={{ marginTop: 12, padding: '4px 12px', borderRadius: 999, background: tone, color: NIGHT, fontFamily: 'Geist Mono', fontSize: 13 }}>{verdict}</div>
          )}
          {pct != null && (
            <div style={{ marginTop: 14, width: 112, height: 112, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', borderRadius: 999, boxShadow: `0 0 24px ${tone}55` }}>
              <svg width="112" height="112" viewBox="0 0 112 112" style={{ position: 'absolute', top: 0, left: 0 }}>
                <circle cx="56" cy="56" r={R} fill="rgba(6,8,10,0.55)" stroke="rgba(233,227,210,0.18)" strokeWidth="8" />
                <circle cx="56" cy="56" r={R} fill="none" stroke={tone} strokeWidth="8" strokeLinecap="round" strokeDasharray={`${C}`} strokeDashoffset={`${C * (1 - pct / 100)}`} transform="rotate(-90 56 56)" />
              </svg>
              <div style={{ fontFamily: 'Geist Mono', fontSize: 26, color: '#faf6ea' }}>{`${pct}%`}</div>
            </div>
          )}
          {pct != null && <div style={{ marginTop: 10, fontFamily: 'Geist Mono', fontSize: 11, letterSpacing: 3, color: '#b9b3a3', textShadow: CARVE }}>GHOST SCORE</div>}
          {k ? (
            <div style={{ marginTop: 6, maxWidth: 240, fontSize: 14, fontWeight: 600, lineHeight: 1.35, color: '#d6d0bf', textShadow: CARVE, display: 'flex', justifyContent: 'center' }}>{`${dead} of its ${k} closest lookalikes died within 6 hours`}</div>
          ) : null}
          {line && (
            <div style={{ marginTop: 18, maxWidth: 250, fontSize: 19, fontWeight: 600, lineHeight: 1.35, color: '#d6d0bf', textShadow: CARVE, display: 'flex', justifyContent: 'center' }}>{line}</div>
          )}
        </div>

        <div style={{ position: 'absolute', bottom: 32, left: 38, right: 38, display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontFamily: 'Geist Mono' }}>
          <div style={{ padding: '12px 20px', borderRadius: 11, background: SOUL, color: NIGHT, fontSize: 17, boxShadow: '0 0 24px rgba(110,231,183,0.35)' }}>{symbol ? 'Press F to pay respects' : 'Hold a séance'}</div>
          <div style={{ fontSize: 12, color: '#a8a49a' }}>Powered by Coingecko API</div>
        </div>
      </div>
    ),
    { ...SIZE, fonts, headers: { 'Cache-Control': 'public, max-age=300' } },
  );
}
