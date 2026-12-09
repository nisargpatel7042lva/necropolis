import { ImageResponse } from 'next/og';
import { BONE, Mark, NIGHT, SOUL } from '@/components/Mark';
import { shareArt } from '@/lib/shareArt';

// The preview card that appears when someone pastes a Necropolis link.
export const alt = 'Necropolis, the Solana token graveyard. Before you ape, ask the dead.';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function Image() {
  const { fonts, art } = await shareArt();
  const bg = await art('og-bg.jpg');
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', position: 'relative', background: NIGHT, fontFamily: 'Cinzel' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={bg} width={1200} height={630} alt="" style={{ position: 'absolute', top: 0, left: 0, width: 1200, height: 630 }} />
        <div style={{ position: 'absolute', top: 0, left: 0, width: 1200, height: 630, display: 'flex', background: 'linear-gradient(90deg, #06080a 0%, rgba(6,8,10,0.92) 42%, rgba(6,8,10,0.25) 100%)' }} />
        <div style={{ position: 'absolute', top: 0, left: 0, width: 1200, height: 630, padding: '64px 72px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <Mark width={40} />
            <div style={{ fontSize: 34, fontWeight: 600, letterSpacing: 2, color: BONE }}>Necropolis</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', maxWidth: 680 }}>
            <div style={{ fontFamily: 'Geist Mono', fontSize: 16, letterSpacing: 5.6, color: SOUL }}>THE SOLANA TOKEN GRAVEYARD</div>
            <div style={{ marginTop: 22, display: 'flex', flexDirection: 'column', fontSize: 72, fontWeight: 600, lineHeight: 1.05, color: '#faf6ea' }}>
              <div>Before you ape,</div>
              <div>ask the dead.</div>
            </div>
            <div style={{ marginTop: 22, fontFamily: 'Geist Mono', fontSize: 21, lineHeight: 1.45, color: '#c9c6bd' }}>Every token that died on Solana, buried by how it died. Paste a new one and see how its lookalikes ended.</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 20, fontFamily: 'Geist Mono', fontSize: 17 }}>
            <div style={{ padding: '12px 20px', borderRadius: 12, background: SOUL, color: NIGHT }}>Hold a séance</div>
            <div style={{ color: '#a8a49a' }}>Powered by Coingecko API</div>
          </div>
        </div>
      </div>
    ),
    { ...size, fonts },
  );
}
