import 'server-only';
import { ImageResponse } from 'next/og';

const SIZE = { width: 800, height: 800 };

// A tombstone card: symbol, ghost score and verdict. Used as the blink image.
export function graveCard(opts: { symbol?: string; pct?: number | null; line?: string; dead?: number; k?: number }) {
  const { symbol, pct, line, dead, k } = opts;
  const tone = pct == null ? '#a1a1aa' : pct >= 70 ? '#f87171' : pct >= 40 ? '#fbbf24' : '#6ee7b7';
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', background: 'radial-gradient(circle at 50% 30%, #1c2422 0%, #07090a 70%)', color: '#e4e4e7', fontFamily: 'serif' }}>
        <div style={{ position: 'absolute', top: 40, left: 0, right: 0, display: 'flex', justifyContent: 'center', fontSize: 30, letterSpacing: 8, color: '#71717a' }}>NECROPOLIS</div>
        <div style={{ width: 460, height: 560, display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 70, background: 'linear-gradient(180deg, #3f3f46 0%, #27272a 100%)', borderTopLeftRadius: 230, borderTopRightRadius: 230, border: '4px solid #52525b', borderBottom: 'none' }}>
          <div style={{ fontSize: 28, letterSpacing: 6, color: '#a1a1aa' }}>{symbol ? 'HERE MAY LIE' : 'SÉANCE'}</div>
          <div style={{ fontSize: symbol && symbol.length > 8 ? 60 : 86, marginTop: 16, color: '#fafafa', maxWidth: 400, textAlign: 'center', display: 'flex', justifyContent: 'center' }}>{symbol ?? '?'}</div>
          {pct != null && <div style={{ fontSize: 120, marginTop: 10, color: tone, fontFamily: 'monospace', display: 'flex' }}>{`${pct}%`}</div>}
          {pct != null && <div style={{ fontSize: 26, letterSpacing: 6, color: '#a1a1aa' }}>GHOST SCORE</div>}
          {k ? <div style={{ fontSize: 26, marginTop: 24, color: '#d4d4d8', maxWidth: 380, textAlign: 'center', display: 'flex' }}>{`${dead} of its ${k} closest relatives are dead`}</div> : null}
          {line && <div style={{ fontSize: 28, marginTop: 24, color: '#d4d4d8', maxWidth: 380, textAlign: 'center', display: 'flex' }}>{line}</div>}
        </div>
        <div style={{ width: '100%', height: 70, background: '#0d0f0e', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, color: '#52525b', fontFamily: 'monospace' }}>Data from CoinGecko API</div>
      </div>
    ),
    { ...SIZE, headers: { 'Cache-Control': 'public, max-age=300' } },
  );
}
